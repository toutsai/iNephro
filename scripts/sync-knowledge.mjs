#!/usr/bin/env node
// scripts/sync-knowledge.mjs — knowledge/ 資料夾 → OpenAI vector store 同步管線
//
// 設計（詳見 docs/claude/plans/2026-12-11-knowledge-repo-sync.md）：
// - 只在 Vercel production build（VERCEL_ENV=production）或手動 FORCE_SYNC=1 時執行。
// - 無狀態 diff：同步上傳的檔案帶 attributes { path, sha256, managed_by: 'repo-sync' }，
//   每次同步列出遠端檔案與本地 sha256 比對，不需 manifest。
// - 舊檔（手動上傳、attributes 空）一律不動；唯一例外：knowledge/ 出現同檔名檔案時，
//   新檔上傳成功後刪除同名舊檔（避免重複檢索）。
// - 醫療紅線：本腳本只搬運檔案，絕不改動任何檔案內容。
// - 同步失敗不擋 build：錯誤印警告摘要後 exit 0（--list 與 FORCE_SYNC 模式例外，exit 1）。
//
// 用法：
//   npm run sync-knowledge -- --list   只盤點遠端知識庫現況，不做任何變更
//   FORCE_SYNC=1 npm run sync-knowledge   本地強制同步（需 OPENAI_API_KEY、VECTOR_STORE_ID）

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const SUPPORTED_EXTENSIONS = ['.pdf', '.docx', '.doc', '.txt', '.md', '.pptx'];
export const MAX_FILE_BYTES = 20 * 1024 * 1024; // 20MB
export const MANAGED_BY = 'repo-sync';

// knowledge/ 內不屬於衛教內容、永不同步的檔案（比對前 lowercase）
const EXCLUDED_NAMES = new Set(['readme.md', '.gitkeep']);

// 繁中檔名在 macOS（NFD）與 Linux/Windows（NFC）間編碼不同，所有檔名/path 比對前先正規化
const nfc = (s) => (typeof s === 'string' ? s.normalize('NFC') : s);

const KNOWLEDGE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'knowledge');

// ---------------------------------------------------------------------------
// 純函式區（export 供 src/test/syncKnowledge.test.js 測試）
// ---------------------------------------------------------------------------

/**
 * 本地檔案是否納入同步。回傳 { ok, reason }。
 * @param {string} name 檔名（basename）
 * @param {number} size 位元組數
 */
export function classifyLocalEntry(name, size) {
  if (EXCLUDED_NAMES.has(name.toLowerCase()) || name.startsWith('.')) {
    return { ok: false, reason: 'excluded' };
  }
  const ext = path.extname(name).toLowerCase();
  if (!SUPPORTED_EXTENSIONS.includes(ext)) {
    return { ok: false, reason: `不支援的副檔名 ${ext || '(無)'}` };
  }
  if (size > MAX_FILE_BYTES) {
    return { ok: false, reason: `超過 20MB（${(size / 1024 / 1024).toFixed(1)}MB）` };
  }
  return { ok: true };
}

/**
 * 計算同步計畫（純函式，不碰網路/檔案系統）。
 * @param {Array<{path: string, name: string, sha256: string}>} localFiles
 *   本地 knowledge/ 檔案（path 為相對路徑、name 為檔名）
 * @param {Array<{fileId: string, filename: string, attributes: object|null, status: string}>} remoteFiles
 *   vector store 現況（status 為 ingestion 狀態；只有 'completed' 視為有效版本）
 * @param {string[]} skippedPaths 本地存在但被跳過（不支援格式/超限）的相對路徑：
 *   其對應的遠端 managed 版本保留、不下架
 * @returns {{
 *   uploads: Array<{path, name, sha256, reason: 'new'|'changed',
 *                   deleteAfterUpload: Array<{fileId, filename, kind}>}>,
 *   deletes: Array<{fileId, filename, reason}>,
 *   unchanged: string[],
 *   untouchedLegacy: Array<{fileId, filename}>,
 *   warnings: string[],
 * }}
 */
export function computeSyncPlan(localFiles, remoteFiles, skippedPaths = []) {
  const isEmptyAttrs = (a) => !a || Object.keys(a).length === 0;
  const skipped = new Set(skippedPaths.map(nfc));

  const managed = [];
  const emptyLegacy = []; // attributes 空 → 唯一可因同檔名被取代的舊檔
  const otherRemote = []; // attributes 非空但非本管線 → 永不碰
  for (const r of remoteFiles) {
    if (r.attributes && r.attributes.managed_by === MANAGED_BY) managed.push(r);
    else if (isEmptyAttrs(r.attributes)) emptyLegacy.push(r);
    else otherRemote.push(r);
  }

  const uploads = [];
  const deletes = [];
  const unchanged = [];
  const warnings = [];
  const consumedLegacyIds = new Set();
  const matchedManagedIds = new Set();
  const managedPath = (r) => nfc(r.attributes.path);
  const isValid = (r) => r.status === 'completed'; // failed/cancelled/timeout 殘檔不算有效版本

  for (const local of localFiles) {
    const localPath = nfc(local.path);
    const localName = nfc(local.name);
    // 同 basename 多檔時，已被前一個 upload 認領的 legacy 不重複認領
    const sameName = emptyLegacy.filter(
      (r) => nfc(r.filename) === localName && !consumedLegacyIds.has(r.fileId),
    );

    const candidates = managed.filter((r) => managedPath(r) === localPath);
    const validCandidates = candidates.filter(isValid);
    const invalidCandidates = candidates.filter((r) => !isValid(r));

    // ingestion 失敗的殘檔不是有效版本：直接清除（之後重新上傳）
    for (const bad of invalidCandidates) {
      matchedManagedIds.add(bad.fileId);
      deletes.push({ fileId: bad.fileId, filename: bad.filename, reason: 'ingest-failed' });
    }
    // 有失敗殘檔表示前次同步異常 → 本輪保守：不動同名 legacy（它可能仍是唯一可檢索版本）
    const canClaimLegacy = invalidCandidates.length === 0;
    const legacyDeletes = canClaimLegacy
      ? sameName.map((r) => ({ fileId: r.fileId, filename: r.filename, kind: 'legacy' }))
      : [];
    if (canClaimLegacy) sameName.forEach((r) => consumedLegacyIds.add(r.fileId));

    const current = validCandidates.find((r) => r.attributes.sha256 === local.sha256);

    if (validCandidates.length === 0) {
      // 無有效版本 → 上傳
      uploads.push({ ...local, reason: 'new', deleteAfterUpload: legacyDeletes });
      continue;
    }

    if (current) {
      // 內容未變：保留現版，其餘同 path 的有效 managed 視為殘留、清除
      matchedManagedIds.add(current.fileId);
      unchanged.push(local.path);
      for (const stale of validCandidates) {
        if (stale.fileId !== current.fileId) {
          matchedManagedIds.add(stale.fileId);
          deletes.push({ fileId: stale.fileId, filename: stale.filename, reason: 'stale-duplicate' });
        }
      }
      // 同檔名 legacy 若仍在（上次刪除失敗的殘留），一併清除以免重複檢索
      for (const d of legacyDeletes) {
        deletes.push({ fileId: d.fileId, filename: d.filename, reason: 'legacy-superseded' });
      }
      continue;
    }

    // 內容已變：上傳新版，成功後刪舊版 managed（＋同檔名 legacy）
    const managedDeletes = validCandidates.map((r) => {
      matchedManagedIds.add(r.fileId);
      return { fileId: r.fileId, filename: r.filename, kind: 'managed' };
    });
    uploads.push({
      ...local,
      reason: 'changed',
      deleteAfterUpload: [...managedDeletes, ...legacyDeletes],
    });
  }

  // 本地已刪的 managed 檔 → 下架；本地其實存在、只是這輪被跳過者 → 保留並警告
  for (const r of managed) {
    if (matchedManagedIds.has(r.fileId)) continue;
    if (skipped.has(managedPath(r))) {
      warnings.push(`本地檔 ${r.attributes.path} 被跳過（不支援格式/超過 20MB），遠端版本保留不下架`);
      continue;
    }
    deletes.push({ fileId: r.fileId, filename: r.filename, reason: 'removed-local' });
  }

  const untouchedLegacy = [
    ...emptyLegacy.filter((r) => !consumedLegacyIds.has(r.fileId)),
    ...otherRemote,
  ].map((r) => ({ fileId: r.fileId, filename: r.filename }));

  return { uploads, deletes, unchanged, untouchedLegacy, warnings };
}

// ---------------------------------------------------------------------------
// I/O 區
// ---------------------------------------------------------------------------

function listLocalFiles(dir, warnings) {
  const files = [];
  const skippedPaths = []; // 存在但被跳過的檔案：其遠端 managed 版本不得被當成「本地已刪」下架
  if (!fs.existsSync(dir)) return { files, skippedPaths };
  const walk = (current, rel) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const relPath = nfc(rel ? `${rel}/${entry.name}` : entry.name);
      if (entry.isDirectory()) {
        if (!entry.name.startsWith('.')) walk(path.join(current, entry.name), relPath);
        continue;
      }
      const absPath = path.join(current, entry.name);
      const size = fs.statSync(absPath).size;
      const verdict = classifyLocalEntry(entry.name, size);
      if (!verdict.ok) {
        skippedPaths.push(relPath);
        if (verdict.reason !== 'excluded') {
          warnings.push(`跳過 ${relPath}：${verdict.reason}`);
        }
        continue;
      }
      const sha256 = crypto.createHash('sha256').update(fs.readFileSync(absPath)).digest('hex');
      files.push({ path: relPath, name: nfc(entry.name), sha256, size, absPath });
    }
  };
  walk(dir, '');
  files.sort((a, b) => a.path.localeCompare(b.path));
  return { files, skippedPaths };
}

async function listRemoteFiles(client, vsId, warnings = []) {
  const out = [];
  // SDK 自動分頁（內部處理 has_more/after）
  for await (const vsFile of client.vectorStores.files.list(vsId, { limit: 100 })) {
    // vector store file 物件沒有檔名，需另查 files.retrieve
    let fileObj;
    try {
      fileObj = await client.files.retrieve(vsFile.id);
    } catch (err) {
      if (err?.status === 404) {
        // 剛刪除的檔案可能短暫殘留在 vector store 清單（eventual consistency）：略過即可
        warnings.push(`遠端清單含 file 本體已刪除的殘留項 ${vsFile.id}，本輪略過`);
        continue;
      }
      throw err;
    }
    out.push({
      fileId: vsFile.id,
      filename: fileObj.filename,
      bytes: fileObj.bytes,
      attributes: vsFile.attributes || null,
      status: vsFile.status,
    });
  }
  return out;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForIngestion(client, vsId, fileId) {
  const deadline = Date.now() + 5 * 60 * 1000;
  for (;;) {
    const f = await client.vectorStores.files.retrieve(fileId, { vector_store_id: vsId });
    if (f.status !== 'in_progress') return f.status;
    if (Date.now() > deadline) return 'timeout';
    await sleep(2000);
  }
}

/** 兩步刪除：先移出 vector store，再刪 file 本體（避免孤兒檔佔空間）。 */
async function deleteRemoteFile(client, vsId, fileId, warnings) {
  await client.vectorStores.files.delete(fileId, { vector_store_id: vsId });
  try {
    await client.files.delete(fileId);
  } catch (err) {
    warnings.push(`已移出 vector store 但 files.delete(${fileId}) 失敗：${err.message}`);
  }
}

/** 回滾一個剛建立、尚未確認 ingestion 的檔案；失敗不丟例外、但一定印警告。 */
async function rollbackUpload(client, vsId, fileId, warnings) {
  try {
    await client.vectorStores.files.delete(fileId, { vector_store_id: vsId });
  } catch (err) {
    if (err?.status !== 404) {
      warnings.push(`回滾：將 ${fileId} 移出 vector store 失敗（殘檔下次同步會清除）：${err.message}`);
    }
  }
  try {
    await client.files.delete(fileId);
  } catch (err) {
    if (err?.status !== 404) {
      warnings.push(`回滾：files.delete(${fileId}) 失敗（可能留下孤兒檔）：${err.message}`);
    }
  }
}

async function runList(client, vsId) {
  const warnings = [];
  const remote = await listRemoteFiles(client, vsId, warnings);
  for (const w of warnings) console.warn(`  警告：${w}`);
  const managed = remote.filter((r) => r.attributes?.managed_by === MANAGED_BY);
  const legacy = remote.filter((r) => r.attributes?.managed_by !== MANAGED_BY);

  console.log(`vector store ${vsId} 現況（共 ${remote.length} 檔）`);
  console.log(`\n=== repo-sync 管理（${managed.length} 檔）===`);
  for (const r of managed) {
    console.log(`  ${r.attributes.path}  (${r.filename}, ${r.bytes} bytes, sha256=${String(r.attributes.sha256).slice(0, 12)}…, ${r.status})`);
  }
  console.log(`\n=== 手動上傳 legacy（${legacy.length} 檔，本管線不動）===`);
  for (const r of legacy) {
    console.log(`  ${r.filename}  (${r.bytes} bytes, ${r.status})`);
  }
}

async function runSync(client, vsId, warnings) {
  const { files: localFiles, skippedPaths } = listLocalFiles(KNOWLEDGE_DIR, warnings);
  const remoteFiles = await listRemoteFiles(client, vsId, warnings);
  const plan = computeSyncPlan(localFiles, remoteFiles, skippedPaths);
  warnings.push(...plan.warnings);

  console.log(
    `[sync-knowledge] 本地 ${localFiles.length} 檔、遠端 ${remoteFiles.length} 檔 → ` +
    `上傳 ${plan.uploads.length}、刪除 ${plan.deletes.length}、未變 ${plan.unchanged.length}、legacy 原封 ${plan.untouchedLegacy.length}`
  );

  const { toFile } = await import('openai');
  let uploadedNew = 0;
  let replaced = 0;
  let deleted = 0;

  for (const upload of plan.uploads) {
    let createdFileId = null;
    let ingested = false;
    try {
      console.log(`[sync-knowledge] 上傳 ${upload.path}（${upload.reason === 'new' ? '新增' : '內容更新'}）...`);
      const fileObj = await client.files.create({
        file: await toFile(fs.createReadStream(upload.absPath), upload.name),
        purpose: 'assistants',
      });
      createdFileId = fileObj.id;
      await client.vectorStores.files.create(vsId, {
        file_id: fileObj.id,
        attributes: { path: upload.path, sha256: upload.sha256, managed_by: MANAGED_BY },
      });
      const status = await waitForIngestion(client, vsId, fileObj.id);
      if (status !== 'completed') {
        warnings.push(`${upload.path} 上傳後 ingestion 狀態為 ${status}，回滾新檔、保留舊版`);
        await rollbackUpload(client, vsId, fileObj.id, warnings);
        continue;
      }
      ingested = true;
      upload.reason === 'new' ? uploadedNew++ : replaced++;
      // 新版就緒後才刪舊版 / 同檔名 legacy
      for (const old of upload.deleteAfterUpload) {
        try {
          await deleteRemoteFile(client, vsId, old.fileId, warnings);
          deleted++;
        } catch (err) {
          warnings.push(`刪除舊檔 ${old.filename}（${old.fileId}）失敗：${err.message}`);
        }
      }
    } catch (err) {
      warnings.push(`上傳 ${upload.path} 失敗：${err.message}`);
      if (createdFileId && !ingested) {
        // 中途（含等 ingestion 時的例外）失敗：嘗試回滾剛建立的檔案，避免殘檔
        await rollbackUpload(client, vsId, createdFileId, warnings);
      }
    }
  }

  for (const del of plan.deletes) {
    try {
      console.log(`[sync-knowledge] 刪除 ${del.filename}（${del.reason}）...`);
      await deleteRemoteFile(client, vsId, del.fileId, warnings);
      deleted++;
    } catch (err) {
      warnings.push(`刪除 ${del.filename}（${del.fileId}）失敗：${err.message}`);
    }
  }

  console.log(
    `[sync-knowledge] 完成：新增 ${uploadedNew}、取代 ${replaced}、刪除 ${deleted}、` +
    `未變 ${plan.unchanged.length}、legacy 原封 ${plan.untouchedLegacy.length}、警告 ${warnings.length}`
  );
}

// ---------------------------------------------------------------------------
// 進入點
// ---------------------------------------------------------------------------

export async function main(argv = process.argv.slice(2)) {
  const isList = argv.includes('--list');
  const isForce = process.env.FORCE_SYNC === '1';
  const isProduction = process.env.VERCEL_ENV === 'production';
  // --list / FORCE_SYNC（本地手動測試）錯誤 exit 1；production build 永遠 exit 0 不擋 build
  const strict = (isList || isForce) && !isProduction;

  if (!isList && !isForce && process.env.VERCEL_ENV !== 'production') {
    console.log('[sync-knowledge] skip（非 production，僅 VERCEL_ENV=production 或 FORCE_SYNC=1 時同步）');
    return;
  }

  const apiKey = process.env.OPENAI_API_KEY;
  const vsId = process.env.VECTOR_STORE_ID;
  if (!apiKey || !vsId) {
    console.warn('[sync-knowledge] 警告：缺少 OPENAI_API_KEY 或 VECTOR_STORE_ID，跳過同步');
    if (strict) process.exitCode = 1;
    return;
  }

  const warnings = [];
  try {
    const { default: OpenAI } = await import('openai');
    const client = new OpenAI({ apiKey });
    if (isList) {
      await runList(client, vsId);
    } else {
      await runSync(client, vsId, warnings);
    }
  } catch (err) {
    warnings.push(`同步中斷：${err.message}`);
  }

  if (warnings.length > 0) {
    console.warn('[sync-knowledge] 警告摘要：');
    for (const w of warnings) console.warn(`  - ${w}`);
    if (strict) {
      process.exitCode = 1;
    } else {
      console.warn('[sync-knowledge] 同步未完全成功，不擋 build，網站沿用現有知識庫');
    }
  }
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  await main();
}

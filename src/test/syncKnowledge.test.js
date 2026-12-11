// src/test/syncKnowledge.test.js — knowledge/ → vector store 同步計畫（純函式）測試
// 覆蓋 docs/claude/plans/2026-12-11-knowledge-repo-sync.md 的 6 種情境：
// 新增 / 修改 / 刪除 / 同名取代舊檔 / 不支援格式 / 舊檔不動
import { describe, it, expect } from 'vitest';
import {
  computeSyncPlan,
  classifyLocalEntry,
  MAX_FILE_BYTES,
} from '../../scripts/sync-knowledge.mjs';

const local = (path, sha256) => ({ path, name: path.split('/').pop(), sha256 });
const managed = (fileId, path, sha256) => ({
  fileId,
  filename: path.split('/').pop(),
  attributes: { path, sha256, managed_by: 'repo-sync' },
});
const legacy = (fileId, filename, attributes = null) => ({ fileId, filename, attributes });

describe('computeSyncPlan', () => {
  it('情境 1：新檔（local 有、remote 無）→ upload，無待刪舊檔', () => {
    const plan = computeSyncPlan([local('腹膜透析.pdf', 'aaa')], []);
    expect(plan.uploads).toHaveLength(1);
    expect(plan.uploads[0]).toMatchObject({ path: '腹膜透析.pdf', reason: 'new', deleteAfterUpload: [] });
    expect(plan.deletes).toHaveLength(0);
    expect(plan.unchanged).toHaveLength(0);
  });

  it('情境 2：sha256 變 → 上傳新版並於成功後刪舊 managed', () => {
    const plan = computeSyncPlan(
      [local('飲食原則.md', 'new-sha')],
      [managed('file_old', '飲食原則.md', 'old-sha')],
    );
    expect(plan.uploads).toHaveLength(1);
    expect(plan.uploads[0].reason).toBe('changed');
    expect(plan.uploads[0].deleteAfterUpload).toEqual([
      { fileId: 'file_old', filename: '飲食原則.md', kind: 'managed' },
    ]);
    expect(plan.deletes).toHaveLength(0);
  });

  it('情境 3：local 刪檔 → 刪除遠端 managed', () => {
    const plan = computeSyncPlan([], [managed('file_gone', '已下架.txt', 'sha')]);
    expect(plan.uploads).toHaveLength(0);
    expect(plan.deletes).toEqual([
      { fileId: 'file_gone', filename: '已下架.txt', reason: 'removed-local' },
    ]);
  });

  it('情境 4：同檔名 legacy（attributes 空）→ 新檔上傳成功後刪除同名舊檔', () => {
    const plan = computeSyncPlan(
      [local('限鉀衛教.pdf', 'sha-1')],
      [legacy('file_legacy', '限鉀衛教.pdf'), legacy('file_legacy2', '限鉀衛教.pdf', {})],
    );
    expect(plan.uploads).toHaveLength(1);
    expect(plan.uploads[0].reason).toBe('new');
    expect(plan.uploads[0].deleteAfterUpload).toEqual([
      { fileId: 'file_legacy', filename: '限鉀衛教.pdf', kind: 'legacy' },
      { fileId: 'file_legacy2', filename: '限鉀衛教.pdf', kind: 'legacy' },
    ]);
    expect(plan.deletes).toHaveLength(0);
  });

  it('情境 5：不支援格式 / 過大檔案 → 本地列檔階段即跳過', () => {
    expect(classifyLocalEntry('病歷.xlsx', 100).ok).toBe(false);
    expect(classifyLocalEntry('影片.mp4', 100).ok).toBe(false);
    expect(classifyLocalEntry('太大.pdf', MAX_FILE_BYTES + 1).ok).toBe(false);
    expect(classifyLocalEntry('README.md', 100).ok).toBe(false); // 使用說明不入庫
    expect(classifyLocalEntry('.gitkeep', 0).ok).toBe(false);
    expect(classifyLocalEntry('正常.pdf', 100).ok).toBe(true);
    expect(classifyLocalEntry('正常.md', 100).ok).toBe(true);
  });

  it('情境 6：其餘 legacy（不同名、或 attributes 非空的非管理檔）一律不動', () => {
    const plan = computeSyncPlan(
      [local('新知識.txt', 'sha-x')],
      [
        legacy('file_a', '手動上傳的舊衛教.pdf'), // 不同名、attributes 空
        legacy('file_b', '新知識.txt', { source: 'manual' }), // 同名但 attributes 非空 → 不可碰
        managed('file_c', '沒變的檔.md', 'same-sha'),
      ],
    );
    // 舊檔不進任何刪除清單
    const allDeleteIds = [
      ...plan.deletes.map((d) => d.fileId),
      ...plan.uploads.flatMap((u) => u.deleteAfterUpload.map((d) => d.fileId)),
    ];
    expect(allDeleteIds).not.toContain('file_a');
    expect(allDeleteIds).not.toContain('file_b');
    expect(plan.untouchedLegacy.map((r) => r.fileId).sort()).toEqual(['file_a', 'file_b']);
    // file_c 是 managed 但 local 無對應 path → 會被刪（removed-local），與 legacy 無關
    expect(plan.deletes).toEqual([
      { fileId: 'file_c', filename: '沒變的檔.md', reason: 'removed-local' },
    ]);
  });

  it('內容未變 → unchanged，不上傳不刪除', () => {
    const plan = computeSyncPlan(
      [local('穩定.md', 'sha-same')],
      [managed('file_s', '穩定.md', 'sha-same')],
    );
    expect(plan.uploads).toHaveLength(0);
    expect(plan.deletes).toHaveLength(0);
    expect(plan.unchanged).toEqual(['穩定.md']);
  });
});

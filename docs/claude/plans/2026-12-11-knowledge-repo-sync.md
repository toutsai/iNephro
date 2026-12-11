# 計畫：知識庫 repo 同步管線（knowledge/ → vector store）

**日期**: 2026-12-11 ｜ **等級**: L（醫療資料流）｜ **狀態**: 待使用者確認

## 目標
使用者把衛教檔案丟進 repo 的 `knowledge/` 資料夾、push，部署時自動同步到
production vector store（`vs_69515da2e7708191bce1e96e76ddc22b`）。從此更新
知識庫不碰 OpenAI 後台，且每版知識庫在 git 有完整稽核紀錄（誰、何時、改了什麼）。

## 運作設計
- **觸發點**：Vercel **production** 部署的 build 階段（`npm run build` 前置步驟）。
  選這裡而不是 GitHub Action，因為 OPENAI_API_KEY 已在 Vercel，**零新密鑰設定**。
- **無狀態 diff**（已實測 API 支援）：每個同步上傳的檔案在 vector store 帶
  `attributes: { path, sha256, managed_by: 'repo-sync' }`。同步時列出遠端檔案
  比對本地 sha256：新檔→上傳；內容變→上傳新版後刪舊版；repo 刪檔→刪遠端。
  不需要在 repo 維護 manifest、不需要 CI 回寫 commit。
- **舊檔策略**：手動上傳的 39 個檔（attributes 空）一律不動；唯一例外是
  `knowledge/` 出現**同檔名**檔案時，上傳新檔後刪除同名舊檔（避免重複檢索）。
- **安全護欄**：
  - 只在 `VERCEL_ENV === 'production'`（或手動 `FORCE_SYNC=1`）時執行；
    本地與 preview 部署直接跳過，preview 永遠不會動到 production 知識庫。
  - 同步失敗（網路/額度）**不擋 build**：印警告後繼續部署，網站照常用現有
    知識庫——知識庫更新失敗不應讓整個網站掛掉。
  - 單檔上限 20MB、僅處理支援的副檔名（pdf/docx/doc/txt/md/pptx），其餘列警告跳過；
    被跳過的檔案若遠端已有同步版本，保留不下架（不視為「本地已刪」）。

## 改動清單
| # | 檔案 | 內容 |
|---|------|------|
| 1 | `scripts/sync-knowledge.mjs`（新） | 同步主程式（openai SDK；讀 OPENAI_API_KEY、VECTOR_STORE_ID）。diff 邏輯抽成純函式 `computeSyncPlan(localFiles, remoteFiles)` 以便測試 |
| 2 | `package.json` | `"build": "node scripts/sync-knowledge.mjs && vite build"`＋獨立 `"sync-knowledge"` script（本地手動跑用） |
| 3 | `knowledge/README.md`（新） | 給使用者的操作說明：支援格式、丟檔→push→自動同步、如何確認同步結果 |
| 4 | `src/test/syncKnowledge.test.js`（新） | 測 computeSyncPlan：新增/修改/刪除/同名取代舊檔/不支援格式/舊檔不動，6 種情境 |
| 5 | `CLAUDE.md` | 檔案表加 knowledge/ 與 sync 腳本；待辦勾銷 |

## 驗收條件
1. `npx vite build && npx vitest run` 全綠（本地 build 時 sync 因非 production 自動跳過）。
2. 用真 key 手動跑 `FORCE_SYNC=1 node scripts/sync-knowledge.mjs`：放一個測試檔
   → 上傳成功且 attributes 正確；改內容再跑 → 舊版被取代；刪檔再跑 → 遠端移除；
   全程不影響 39 個舊檔。測試檔驗完即刪（遠端+本地）。
3. fresh-context agent 覆核（L 級收尾）。
4. merge 部署後，Vercel build log 可見同步訊息（或 production 問答不受影響）。

## 風險
- Vercel build 環境需能讀到 OPENAI_API_KEY/VECTOR_STORE_ID（Vercel env 預設
  build 可讀，但若使用者設成 runtime-only 需調整）→ 部署後看 build log 確認。
- build 時間增加：無變更時僅一次 list 呼叫（<2 秒）；有變更時依檔案數增加。
- `.doc` 舊格式：現有知識庫就有 .doc 且可檢索，列入支援清單；若 API 拒收會
  列警告跳過，不擋其他檔案。
- 初始搬遷：若使用者仍有原始 39 檔，放進 knowledge/ 後第一次同步會以同名取代
  全部舊檔，之後知識庫完全由 repo 管理（建議）；若已遺失原始檔，舊檔持續服務，
  新知識逐步經 repo 加入（混合狀態，可接受）。

## 部署路徑
遠端 session 規則：push `claude/...` 分支 → draft PR → 使用者 merge →
Vercel 自動部署（production build 觸發首次同步）。

## 複驗後遺留待辦（低嚴重度，覆核判定不擋 merge，2026-12-11）
- [ ] `in_progress` 殘檔視同 invalid 會在罕見併發 build 時刪到前一 build 正在 ingestion 的檔（損害有限、下輪自癒）→ 改為跳過＋警告
- [ ] 404 孤兒 entry 只略過不清理，每輪重複警告 → 對其呼叫 vectorStores.files.delete
- [ ] README 補一句：殘檔異常後的那一輪，新版與同名舊檔會並存一輪（保守策略取捨）

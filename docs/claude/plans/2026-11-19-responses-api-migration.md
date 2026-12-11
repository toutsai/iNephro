# 遷移計畫：api/chat.js 從 Assistants API → Responses API

**日期**: 2026-11-19 ｜ **等級**: L（碰 api/ 與醫療資料流）｜ **狀態**: 已實作（2026-12-11）

## 實作結果（2026-12-11）
- P1 ✅ vector store 仍在：`vs_69515da2e7708191bce1e96e76ddc22b`（39 檔，4.3MB）。
- P2 ✅ `gpt-4o-mini` 仍可用，model 改為 env `OPENAI_MODEL`。
- 煙霧測試 ✅：真 API 問 2 題——香蕉題 6.6s 完成、格式正確但 annotations=0
  （confidence='medium'）；腹膜透析題 annotations=5、去重後 4、檔名來自真實知識庫
  （confidence='high' 路徑成立）。紅旗/快取/速率限制由 62 個單元測試覆蓋。
- 已知觀察：部分回答模型不輸出 file_citation → UI 顯示 medium 而非 high，先觀察。
- 後續（使用者已選定）：knowledge/ repo 資料夾 → vector store 同步管線，另案實作。
**根因**: OpenAI 於 2026-08-26 關閉 Assistants API，`/api/chat` 每次快取未命中都 503。

## 目標
1. `/api/chat` 恢復正常回答，改用 Responses API + `file_search` 掛原知識庫 vector store。
2. **原樣保留**：醫療安全「不降級」原則（API 失敗只回安全訊息）、紅旗偵測、速率限制、Redis 快取、回應欄位形狀 `{reply, confidence, sources, fromCache}`（前端 `useChat.js:101` 零改動）。

## 非目標
- 不做串流、不換前端、不改快取結構、不改醫療文案。

## 前置確認（需要 OpenAI API key，用安全表單取得）
- P1. `GET /v1/vector_stores`：原知識庫 vector store 是否還在（repo 裡沒有留 id，
  Explore 已確認；assistant 物件可能已不可讀）。
  - 還在 → 取 id，設為 Vercel 環境變數 `VECTOR_STORE_ID`。
  - 不在 → **需要使用者提供原始知識庫檔案重建**（repo 只有建議清單，無實檔）。
- P2. 確認 `gpt-4o-mini` 於 2026-11 仍可用（8 月有一波模型棄用；官方文件現行
  範例模型已是 `gpt-6.2-astra`）。model 改為環境變數 `OPENAI_MODEL`（預設先
  填可用的便宜模型）；原模型不可用時列替代選項請使用者選。

## 官方文件確認的介面事實（2026-11-19 抓取 developers.openai.com）
- 請求：`client.responses.create({ model, instructions, input, tools:[{type:'file_search', vector_store_ids:['vs_...'], max_num_results }] })`，單次呼叫、無 polling。（instructions 欄位在回應物件中存在；官方另推 prompt objects `pmpt_`，但其 2026-11-30 也棄用，**不採用**，instructions 直接內嵌。）
- 回應：`output[]` 含 `file_search_call` 與 `message` 兩種 item；文字在 `message.content[].text`（type=output_text）；引用在同層 `annotations[]`，元素 `{type:'file_citation', file_id, filename, index}`，**官方範例有重複引用，需去重**。
- API 無 timeout 參數 → 維持 AbortController 實作 18 秒 deadline。
- 文件未保證 Assistants 關閉後 vector store 存續、也未說舊 assistant 可否 API 讀取 → P1 必須用 key 實測。

## 改動清單
| # | 檔案 | 改法 |
|---|------|------|
| 1 | `api/chat.js` | `callAssistantAPI`(191-262) 整段換成 `callResponsesAPI`：單次 `POST /v1/responses`（model、instructions、input、tools:[{type:'file_search', vector_store_ids:[...]}]），無 polling；18 秒 deadline 改用 AbortController。輸出映射回 `{reply, confidence('high'若有引用/'medium'), sources}`。`getAssistantId` 改讀 `VECTOR_STORE_ID` |
| 2 | `api/_shared/instructions.js`（新檔）| 系統指示全文，從 `ASSISTANT_SETUP_GUIDE.md:37-62` 範本重建（線上正式版已隨 assistant 消失）。**醫療語意紅線：全文需使用者逐字核可後才上線** |
| 3 | `src/utils/parseMessage.js` | 確認引用標記清除規則涵蓋 Responses API 的 citation 格式（現有規則清【…source…】與[…source…]，必要時擴充）；`///` 建議問題格式由 instructions 延續，不變 |
| 4 | `src/test/apiSecurity.test.js` | mock 從 `beta.threads.*` 改為 `responses.create`；刪 getAssistantId/polling 測試；煙霧測試與逾時測試改寫，紅旗/速率限制/CORS 測試不動 |
| 5 | `.env.example`、`CLAUDE.md`、各 SETUP 文件 | `ASSISTANT_ID` 標記廢棄、新增 `VECTOR_STORE_ID`；文件加「已於 2026-11 遷移」註記 |

## 驗收條件
1. `npx vite build && npx vitest run` 全綠。
2. 煙霧測試腳本（`scripts/smoke-responses.mjs`，用真 key 直接以 openai SDK 重現
   `callResponsesAPI` 的呼叫，不經 Edge handler）：每次執行問 1 題（CLI 參數傳入，
   無參數用預設香蕉題），回覆非空、印出引用數量（有引用時 confidence 將為 'high'）
   與耗時；紅旗攔截在 handler 層，由單元測試覆蓋，本腳本不測。
3. fresh-context agent 依本表覆核 diff（L 級收尾規定）。
4. 部署後 production `/api/chat` 回 200 且 reply 來自知識庫。

## 風險
- **vector store 已被清除** → 阻斷，需使用者提供知識庫原始檔重建（P1 檢查點）。
- **instructions 範本與原線上版不一致** → 回答風格/格式可能略變；以使用者核可的
  版本為準（反正舊版已不可取回）。
- **Vercel 環境變數**：`VECTOR_STORE_ID` 需使用者在 Vercel 後台新增（我無權限）。
- 快取裡殘留的舊格式答案與新答案並存 24 小時～30 天 → 可接受，或部署後清快取。

## 部署路徑
遠端 session 規則：push `claude/...` 分支 → PR → 使用者 merge → Vercel 自動部署
→ 使用者在 Vercel 設 `VECTOR_STORE_ID` → 驗證 production。

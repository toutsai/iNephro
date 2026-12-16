# iNephro 腎臟科衛教網站

## 專案概述
- **用途**: 腎臟科病人衛教 AI 諮詢網站（台灣繁體中文）
- **技術棧**: React 19 + Vite 7 + Three.js（3D 醫師）+ OpenAI Responses API（file_search 知識庫）
- **部署**: Vercel Edge Functions + Upstash Redis 快取
- **目標用戶**: 台灣腎臟病患者（多為年長者）→ 無障礙與大字體優先於視覺炫技
- **紅線**: 不得改動醫療語意。衛教內容只能改呈現方式；醫療內容的增刪改一律先問使用者。

## 規則路由（按需讀取，不要一次全讀）
| 情境 | 讀這個檔 |
|------|----------|
| 開始任何任務前（必讀，~1 頁） | `docs/claude/00-DIAGNOSIS.md` 三大失效模式 |
| 要派 subagent、選 model、驗證成果 | `docs/claude/10-DISPATCH.md` |
| 不確定該不該升級／算不算完成／該不該問使用者 | `docs/claude/20-JUDGMENT.md` |
| 撰寫派工 prompt（搜尋/實作/重構/研究/審查） | `docs/claude/30-TEMPLATES.md` |
| 要修改 docs/claude/ 或本檔 | `docs/claude/40-MAINTENANCE.md` |
| 新 session 開場想了解環境背景 | `docs/claude/50-LETTER.md` |
| 踩坑之後 | 把教訓寫進 `docs/claude/LESSONS.md`（格式見 40） |

## 任務分級（取代舊的「每需求派 2-3 agent 分析」）
先判級再動手。判級順序：先驗 L，再驗 S，都不是就是 M（不會有無級可判的情況）：
- **L 級**（任一成立）：跨架構、碰醫療內容/安全機制/資料流、或使用者明說
  「重構/大改」→ 派 2 個分析 agent（技術可行性、UX+無障礙），計畫寫成檔案放
  `docs/claude/plans/`（不要放根目錄），**等使用者確認後才實作**。
- **S 級**（全部成立）：≤2 個檔案、不碰 api/、不碰醫療內容、改法明顯 →
  直接做。不派分析 agent、不寫 plan 檔。例：改按鈕文字、調 CSS 間距、修 typo。
- **M 級**：其餘一切（例：3 個以上檔案的機械修改、碰 api/、需要先搞懂現有
  機制）→ 先派 1 個 Explore agent 摸清現況，在對話中列出改動計畫
  （檔案+改法，不必寫 plan 檔），然後實作。

## 驗證與交付（所有等級通用）
1. commit 前必跑：`npx vite build && npx vitest run`，任一失敗不准 commit。
2. M/L 級變更在**整個任務收尾、最後一次 push 前**派 fresh-context agent 依
   驗收條件覆核一次（見 10-DISPATCH「驗證不自驗」）；中途的單元 commit 只需
   第 1 條的機器驗。
3. 隨做隨 commit：每完成一個獨立單元就 commit+push，不要攢到最後。

## 分支與部署（本節與其他任何檔案——含 docs/claude/*——衝突時，以本節為準；harness 的 session 級指令又優先於本節）
- **遠端/網頁 session**（harness 有指定 `claude/...` 分支）：只 push 該分支，
  開 draft PR。**不得 push master**。
- **本機 CLI session**（harness 未指定分支）：使用者已授權合併到 master 並
  `git push origin master` 觸發 Vercel 部署，不需每次詢問。

## Session 結束前（必做）
1. 更新下方「目前狀態」（格式與精簡規則見 `docs/claude/40-MAINTENANCE.md`）。
2. 踩過的坑寫入 `docs/claude/LESSONS.md`。
3. 確認所有變更已 commit + push。

## 重要檔案（行數會變，勿信舊數字；>400 行的檔案用 Grep 定位後分段 Read）
| 檔案 | 用途 |
|------|------|
| `src/App.jsx` | 主元件組合器（版面：導覽｜內容｜醫師；`view` 切換四個頁面）|
| `src/App.css` | 全部樣式（**大檔**，檔頭有分節目錄；token 亮／暗兩套都要定義）|
| `src/Doctor3D.jsx` | 3D 醫師（目光跟隨 + morph targets，**大檔**）|
| `src/components/` | NavRail（導覽＋手機標題列／分頁）, DoctorDock（唯一的 3D 醫師＋字幕＋控制）, AskBar, ChatArea, HomeStart, TopicsPage, TopicCards, LessonView（逐段講解頁）, NutritionPage, NutritionResult, EGFRCalculator, SettingsPanel, Icon, ErrorBoundary |
| `src/hooks/` | useChat（對話+快取；`requestAnswer` 只取回答）, useSpeech（TTS+語音輸入；`speak(text,{onEnd})`）, useLesson（逐段講解狀態機）, useNutrition, useMediaQuery |
| `src/utils/` | parseMessage, nutritionHelpers, egfrCalculator, fontSize（三段字級）, caption（字幕取句）, messageVariant |
| `src/test/` | Vitest 測試（apiSecurity, egfrCalculator, nutrition, parseMessage, useChat, useLesson, useSpeech, useNutrition, uiHelpers）|
| `api/chat.js` | AI 端點（Responses API + file_search 知識庫 + Redis 快取 + 速率限制；失敗不降級，**大檔**）|
| `api/_shared/security.js` | API 共用安全 helpers（P0 醫療安全 guardrails）|
| `api/_shared/instructions.js` | AI 系統指示**正本**（醫療語意紅線：改動前必問使用者）|
| `api/nutrition.js` | 營養查詢（2180 食物 + NKF 鉀分級）|
| `api/warmup.js` / `api/tts-google.js` / `api/tts-taiwanese.js` | 快取預熱 cron / Google TTS / 台語 TTS |
| `vercel.json` | 部署設定（CSP + 快取標頭 + cron）|
| `knowledge/` | 衛教知識庫**正本**（丟檔→push→merge 後 production build 自動同步到 vector store；見其 README）|
| `scripts/sync-knowledge.mjs` | 知識庫同步腳本（無狀態 diff、legacy 舊檔不動僅同名取代；`--list` 盤點）|
| `public/doctor.glb` | 3D 醫師模型（ReadyPlayerMe）|

根目錄除 `README.md` 與本檔外的其餘 .md（SETUP、GUIDE、PLAN、OPTIMIZATION、
IMPROVEMENTS 類）皆為歷史設定文件，只在處理對應主題（TTS/Redis/Assistants
設定）時才讀。

## 技術地雷（改相關程式前必讀）
- 3D 模型是 ReadyPlayerMe GLB，骨骼用 quaternion 旋轉，**不可用 euler 覆蓋手臂**（會破壞姿勢）。
- 只安全動畫：Head、Spine2、morph targets（mouthOpen、mouthSmile）。
- CSS 用 CSS Variables 管理亮/暗色主題；行動/平板斷點 1024px。可互動元件的邊框用 `--control-border`（對比 ≥3:1），`--line` 只能當裝飾線。
- 全站只有一個 `<Doctor3D>`（在 `DoctorDock`）；**不要再加彈窗／全頁遮罩或第二個 3D 實例**。朗讀的計時器與回呼靠 `useSpeech` 的「朗讀世代編號」失效，新增朗讀入口一律走 `speak()`／`stopSpeaking()`。
- Vercel Edge Function 不穩定支援 `for await` streaming。
- Chrome speechSynthesis 長文本可能不觸發 onend，需輪詢檢查。
- OpenAI Assistants API 已於 2026-08-26 被官方關閉；chat 於 2026-12 遷移至 Responses API
  （單次呼叫、無 polling，18 秒 deadline 用 AbortController）。模型由環境變數
  `OPENAI_MODEL` 控制（預設 gpt-4o-mini）、知識庫由 `VECTOR_STORE_ID` 指定，皆設在
  Vercel 後台。根目錄 ASSISTANT_* 等文件描述的是舊架構，已標過時。

## 目前狀態
**最後更新**: 2026-12-12

### 近期已完成（詳細歷史見 git log 與 docs/claude/archive/）
- [x] **UI 改版**（2026-12-12 已合併 PR #54 並部署）：
  導覽｜內容｜醫師三欄（手機醫師在上方）、精選主題改為頁內逐段講解（取代全螢幕
  presenter 彈窗）、飲食查詢與 eGFR 改內嵌頁、字級三段、對比合格的亮／暗 token。
  詳見 docs/claude/plans/2026-12-11-ui-redesign.md（含我代為決定的 N1–N20）。
- [x] **Responses API 遷移**（Assistants API 於 2026-08-26 被 OpenAI 關閉導致全站 503；
  詳見 docs/claude/plans/2026-11-19-responses-api-migration.md。vector store 仍在：
  `vs_69515da2e7708191bce1e96e76ddc22b`，39 個檔案）
- [x] Claude 工作制度建立：`docs/claude/`
- [x] P0 醫療安全 guardrails、Presenter mode、台語 TTS、WebGL/polling 修復（7 月前）

### 已知問題 / 待辦
- [ ] **衛教知識庫重寫（PR #56，草稿）**：依最新指引寫了 18 份病人衛教文件（`knowledge/iNephro衛教_*.md`），
  每份有證據對照表與獨立查核紀錄（`docs/knowledge-evidence/`）。**合併＝上線**：須先由醫師依
  `docs/knowledge-evidence/醫師審閱清單.md` 決定各事項。計畫：`docs/claude/plans/2026-12-12-knowledge-content.md`
- [ ] **39 個舊知識庫檔下架**：盤點與對應表見 `docs/knowledge-evidence/舊檔整併對照.md`。
  條件：新文件上線並實測、醫師確認對應表、使用者當下明確同意；以 API 移除 attributes 為空的舊檔。
  （舊檔含其他醫院單張與院內工作手冊，文字只在 session 暫存區，**不得**放進公開 repo）
- [x] ~~部署待辦~~：`VECTOR_STORE_ID` 已設定，production 於 2026-12-11 驗證恢復
  （含紅旗攔截實測）
- [x] ~~知識庫 repo 同步管線~~：已實作（`knowledge/` → production build 同步；混合模式：
  39 個 legacy 舊檔不動、僅同檔名取代；真 API 實測通過 2026-12-11。待 merge 部署後
  看 Vercel build log 確認 `sync-knowledge` 訊息）
- [ ] 部分回答無 file_citation（confidence 顯示 medium 而非 high）— 觀察中，必要時改判準
- [ ] **UI 改版待實測**：真實語音（桌機、手機 Google TTS、iOS）與真機 3D 效能需在 Vercel 預覽上確認
- [ ] UI 改版待使用者決定：飲食查詢是否顯示 API 的 `detail` 說明、eGFR 未滿 18 歲的處理、是否加「自動朗讀／語速」設定
- [ ] 飲食查詢在 Vercel 單次部署網址（`i-nephro-xxxx-…vercel.app`，需登入）會回 500：
  `api/nutrition.js` 回頭向同網址抓 `nutrition-data.json` 時沒有登入身分。正式網址正常。
  要修需改 `api/`（改成不回頭抓自己），待使用者同意
- [ ] 3D 模型表情有限、前端串流、讚/踩回饋、URL 路由（舊待辦）

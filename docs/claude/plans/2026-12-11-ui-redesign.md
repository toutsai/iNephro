# 改版計畫：版面重整、醫師固定右側／上方、移除講解彈窗

**日期**: 2026-12-11 ｜ **等級**: L（跨架構：版面、元件拆分、朗讀流程）｜ **狀態**: 已實作，待使用者在預覽部署上實測 3D 與語音
**設計稿**: Claude Design 畫布「iNephro 衛教平台改版評估」（桌機首頁／桌機講解中／手機首頁／手機講解中 四張畫板）
**確認方式**: 使用者於 2026-12-11 看過設計稿後指示「就照這個設計，先寫計畫再實作」。
本計畫中與設計稿不同、或設計稿沒畫到而由我決定的地方，集中列在「決策與偏離」一節，供事後覆核。

## 背景：現況問題（改版前實測）
1. 點精選主題會開 `presenter-modal-layer`（`src/App.jsx`、`src/App.css`），全頁遮罩＋模糊，把對話與 AI 回答蓋住；手機上整頁被蓋。
2. `Doctor3D` 同時掛三個（手機迷你面板、右欄、彈窗），多個 WebGL context，手機耗能高。
3. 同一批主題出現在側欄、頂部橫條、手機分頁三處；側欄把主題、工具、字體、深色模式、清除對話混成同一種清單。
4. 首頁只有一則歡迎訊息，沒有明顯起點。
5. 年長使用者可讀性：標籤 11–12px；`#60a5fa` 配白字對比約 2.5:1；圖示全用 emoji。
6. 手機底部 5 分頁中「精選」「熱搜」其實是展開面板，行為不一致。

## 目標
1. 3D 醫師固定在右側卡片（桌機）或頂部橫條（手機），**任何情況都不再開彈窗或遮罩蓋住內容**。
2. 全站只掛一個 `Doctor3D`。
3. 導覽收斂為四個目的地：問醫師／衛教主題／飲食查詢／腎功能計算；設定（字體大小、深色模式、清除對話）獨立一區。
4. 首頁提供明確起點：大輸入框、精選主題卡、大家常問。
5. 內文 17px 起、標籤 ≥14px、點擊目標 ≥44px、文字對比 ≥4.5:1；emoji 介面圖示改為 inline SVG。
6. 亮／暗兩主題都完整支援；1024px 斷點上下都處理。

## 非目標（這次不做）
- 不改 `api/`、不改快取結構、不改 `api/_shared/instructions.js`。
- **不改任何醫療文字**：`PRESENTER_TOPICS` 的步驟文字、`TOPIC_DATA` 的 prompt、`KEYWORD_POOL`、`useChat` 的安全／錯誤訊息一律原文沿用。
- 不做前端串流、URL 路由、讚／踩回饋、3D 模型表情（皆為既有待辦，另案）。
- 不引入外部字型或新的 npm 依賴（CSP 不需改）。
- 不加「講解語言（國語／台語）」切換：設計稿有畫，但前端目前沒有接台語 TTS，另案處理，不做假按鈕。

## 架構
### 畫面狀態（`src/App.jsx`）
- `view`: `'ask' | 'topics' | 'nutrition' | 'egfr'`（取代 `activeCategory` + `mobileTab` + 兩個彈窗旗標）。
- 講解狀態抽成 `useLesson`：`lessonKey`、`step`（0–3）、`playing`、`done`。
- 設定：`fontLevel`（`standard`/`large`/`xlarge`）、`darkMode`。

### 版面（CSS grid，單一 DOM、靠 media query 換位）
- 桌機（>1024px）：`導覽 264px ｜ 內容 1fr ｜ 醫師卡片 340px`，整頁 100% 高、內容區自己捲動。
- 手機／平板（≤1024px）：`標題列 → 醫師橫條 →（講解控制列）→ 內容 → 輸入列 → 底部 4 分頁`。
- `DoctorDock` 只渲染一次；桌機是右欄卡片，手機是頂部橫條，由 CSS 決定位置與尺寸。

### 元件
| 檔案 | 動作 | 內容 |
|------|------|------|
| `src/components/Icon.jsx` | 新增 | inline SVG 線條圖示（對話、書、碗、計算機、麥克風、送出、暫停、播放、上一段、下一段、返回、重新整理、設定、停止、重播、關閉）|
| `src/components/NavRail.jsx` | 新增（取代 `Sidebar.jsx`）| 桌機左側導覽 + 設定；手機標題列與底部分頁也在此檔 |
| `src/components/SettingsPanel.jsx` | 新增 | 字體大小三段、深色模式、清除對話；桌機放導覽列左下，手機由標題列按鈕展開（非遮罩式下拉面板）|
| `src/components/DoctorDock.jsx` | 新增 | 狀態膠囊（`role="status"`）、唯一的 `Doctor3D`、字幕區（不設 `aria-live`，避免與朗讀重疊）、控制鈕 |
| `src/components/HomeStart.jsx` | 新增 | h1、輸入框、精選主題卡、大家常問（換一組）|
| `src/components/TopicsPage.jsx` | 新增 | 精選主題卡 + `KEYWORD_POOL` 全部關鍵字 |
| `src/components/LessonView.jsx` | 新增 | 標題區、「重點整理」步驟卡、完整文字說明（可展開）、接著問、輸入列 |
| `src/components/AskBar.jsx` | 新增（自 `ChatArea` 抽出）| 語音鈕＋輸入＋送出，首頁、對話、講解頁共用 |
| `src/components/ChatArea.jsx` | 改 | 只負責對話串；保留 safety／unavailable 變體、思考動畫、KTV 逐字、建議追問、圖片 |
| `src/components/NutritionPage.jsx` | 新增 | 內嵌的飲食查詢頁（搜尋 + `NutritionResult`），取代彈窗與手機面板 |
| `src/components/EGFRCalculator.jsx` | 小改 | 內嵌顯示（不再包在遮罩彈窗內）|
| `src/components/Sidebar.jsx`、`NutritionModal.jsx` | 刪除 | 由上列元件取代（刪除前確認無引用）|
| `src/Doctor3D.jsx` | 改 | 移除 `presenterMode` 與關鍵字浮動氣泡；camera 依 `isMobile` 重建；補替代文字 |
| `src/hooks/useLesson.js` | 新增 | 逐段朗讀狀態機 |
| `src/hooks/useMediaQuery.js` | 新增 | `(max-width: 1024px)` 判斷 |
| `src/utils/messageVariant.js`、`src/constants/navigation.js` | 新增 | 訊息變體判斷（自 `ChatArea` 抽出）、四個導覽目的地 |
| `src/hooks/useSpeech.js` | 改 | `speak(text, { onEnd })`；以「朗讀世代編號」讓舊的計時器／回呼失效（順手修掉 60 秒 `setTimeout` 會切斷後續朗讀的既有問題）|
| `src/hooks/useChat.js` | 改 | 抽出 `requestAnswer(prompt)`（快取→API→回傳 `{reply, confidence}`，不動訊息、不朗讀）；`callAI` 行為不變，改為呼叫它 |
| `src/utils/fontSize.js`、`src/utils/caption.js` | 新增 | 字體級距換算（含舊值遷移）、依朗讀進度取目前句子當字幕 |
| `src/App.css` | 重寫 | 新 token（亮／暗）、版面、各元件樣式；保留 `prefers-reduced-motion`、`forced-colors` 區塊 |
| `src/index.css` | 精簡 | 移除 Vite 範本殘留（深色底、置中 body、按鈕預設）|

### 講解流程（點精選主題）
1. `view='topics'`、`lessonKey=key`、`step=0`、`playing=true`。
2. 醫師逐段朗讀該主題既有的 4 段重點（`標題。內文`），自然唸完自動進下一段；正在講的步驟卡有外框與「講解中」徽章，字幕區顯示同一段文字。
3. 控制：上一段／暫停／繼續講解／下一段；點步驟卡可直接跳到該段。暫停 = 停止朗讀並停在該段，繼續 = 從該段開頭重唸（`speechSynthesis.pause()` 在 Android Chrome 不可靠，不採用）。
4. 同時以原本的 prompt 靜音取得 AI 知識庫回答，放在「完整文字說明」可展開區塊（含 safety／unavailable 標籤），可按「請醫師唸完整說明」朗讀；該回答的建議追問顯示為「接著問」。
5. 若朗讀在 1.2 秒內就結束（裝置不支援或被瀏覽器擋下），視為朗讀失敗：不自動前進，停在該段顯示「已暫停」，避免步驟一閃而過。
6. 離開講解頁、送出新問題或切換分頁時停止朗讀。

### 一般問答
- 送出問題或點「大家常問」→ `view='ask'`，對話串行為與現在相同（思考中 → 回答 → 自動朗讀 → 建議追問）。點關鍵字時在對話串補一則使用者訊息顯示該關鍵字（送給 AI 的 prompt 不變）。
- 醫師卡片字幕：朗讀中顯示目前那一句；控制鈕為「停止朗讀」，閒置且有上一則回答時為「重聽上一則回答」。點醫師本身仍可停止朗讀。

### 視覺 token
亮色：底 `#F3F6F5`、卡片 `#FFFFFF`、文字 `#12303A`、次要文字 `#4A626B`、線 `#D5DEDD`（純裝飾）／控制項邊框 `#6F8786`（原設計稿的 `#8FA3A2` 對比只有 2.65:1，不合格，已換）、主色 `#0B6B74`、主色淡底 `#E1F0EF`、提示黃 `#F2B33D`、免責條 `#FFF4DA`、醫師卡底 `#DDEAE8`。
深色：見「分析結論」。舊 token 名稱（`--bg-card`、`--text-primary`、`--accent`…）已全部移除（元件內已無引用；唯一保留的 inline style 是 eGFR 分期色）。
字體：系統字體堆疊（PingFang TC／Microsoft JhengHei／Noto Sans TC）。字體大小改三段：標準 17px／大 20px／特大 23px，設在 `html` 的 font-size，樣式以 rem 為主；舊的 `inephro_fontsize`（12–22px）就近換算，**不會比使用者原設定小**。

## 決策與偏離（設計稿 → 實作）
- **D1 朗讀內容順序變更**：現況點精選主題是直接朗讀 AI 回答；改版後先朗讀既有的 4 段重點，AI 回答改為展開後閱讀／按鈕朗讀。文字皆為既有內容，未增刪醫療語意。
- **D2 不做語言切換鈕**（見非目標）。
- **D3 首頁不放「小工具」卡**：飲食查詢與 eGFR 從導覽進入，避免同一功能出現兩處。
- **D4 「衛教主題」頁列出全部關鍵字**（設計稿只畫了首頁的 6 個隨機關鍵字），資料即現有 `KEYWORD_POOL`。
- **D5 手機設定入口**：標題列按鈕展開下拉面板（字體、深色、清除對話）；現況手機版沒有深色與清除對話入口。
- 其餘由分析 agent 提出、需決定的項目見下節。

## 分析結論（兩個分析 agent 的回報摘要）
### 技術可行性（agent A）
- 舊 `App.css` 有大量死碼與 `!important`（presenter-panel、doctor-floating、nutrition-floating-btn…），整檔重寫比逐段修安全。
- `useChat.test.js` 要求 `callAI` 內 `speak` 只帶一個參數 → `onEnd` 只給 `useLesson` 用，`callAI` 不傳。
- `useSpeech` 既有問題：60 秒 `setTimeout` 不會清掉，會切斷下一段朗讀；輪詢 interval 會殘留。已用「朗讀世代編號」一併修掉。
- CSP `font-src 'self' data:` → 不引入外部字體，用系統字體堆疊。
- `/api/tts-taiwanese` 前端未串接 → 不做語言切換鈕（D2）。
- R3F 的 camera prop 只在掛載時生效 → 用 `CameraRig` 在 effect 內更新，不重掛 Canvas（避免 WebGL context 重建）。

### UX＋無障礙（agent B）
- 亮色文字組合全部 ≥5.3:1；不合格的是控制項邊框 `#8FA3A2`（→ `#6F8786`）、舊的飲食警示色、eGFR「分期色底＋白字」。
- 黃色 `#F2B33D` 在亮底對比不足，不能當外框或圖示色 →「目前段落」外框改用主色，黃色只當徽章底色（深字）。
- 只靠淡底色無法表示「已選取」→ 已選取一律加粗框＋粗體字。
- 深色 token（已採用）：底 `#0F1C21`、卡片 `#182A31`、文字 `#E8F0F1`、次要 `#A9BDC2`、主色 `#5CC4CC`（其上文字 `#06282C`）、控制項邊框 `#6A858E`、焦點環 `#F2B33D`。
- 驗算（`App.css` 實際 token，47 組前景／背景）：亮色最低 3.52:1（控制項邊框對底色）、深色最低 3.79:1；文字組合皆 ≥4.5:1。

### 需決定事項與我的決定（N1–N20，請使用者事後檢視）
- N1 首頁（尚無對話）不顯示歡迎氣泡；有對話後歡迎訊息仍在對話串最上方；清除對話回首頁。
- N2 免責聲明條：文字與歡迎訊息中的免責聲明**逐字相同**；桌機固定在內容區頂端，手機隨內容捲動（手機高度有限）。
- N3 清除對話：同時停止朗讀，不跳確認框（維持現況）。
- N4 講解頁的 AI 回答在背景取得，不鎖住提問列。
- N5 完整文字說明：載入中顯示「正在查詢知識庫...」；就醫提醒／服務不可用訊息**不收合、直接顯示**；不加入對話記錄。
- N6 不新增「自動朗讀開關」「語速」設定（後續再議）。
- N7 保留 KTV 逐字顯示。
- N8 狀態用語：待命中／講解中／已暫停／講解完畢／查詢中／聆聽中。
- N9 手機上 3D 醫師不可拖曳旋轉（避免攔截頁面捲動）。
- N10 `main.jsx` 最外層加 `ErrorBoundary`；其預設畫面改用 token 樣式（文字不變）。
- N11 語音輸入不再把「正在聆聽...」寫進輸入框；瀏覽器不支援時在字幕區提示。
- N13 「🔍 正在查詢知識庫...」畫面上不顯示開頭 emoji（常數本身不動）。
- N14 飲食警示：API 的 `message` 已含圖示，前端不再重複前置 `icon`；警示色改為合格對比。**未**新增顯示 API 的 `detail` 欄位（屬醫療內容曝光，需使用者決定）。
- N15 eGFR 分期色只當邊框與色塊，文字用一般文字色；未滿 18 歲的行為不變（需使用者決定是否調整）。
- N16 手機的飲食查詢／eGFR 頁不顯示醫師橫條（與改版前相同）；視窗高度 <520px（多半是鍵盤打開）時也收起。
- 其餘（N12 圖片路徑、N17–N20）維持現況。
- 另：提問輸入框在查詢中改 `readOnly`（不丟焦點）、注音選字中的 Enter 不送出、換頁後焦點移到內容區。

## 實作順序（每步 build + vitest 綠才 commit）
1. 計畫檔（本檔）。
2. hooks／utils：`useSpeech` 的 `onEnd` 與世代編號、`useChat.requestAnswer`、`useLesson`、`fontSize`、`caption` + 對應單元測試。
3. 元件與 `App.jsx` 重組、`Doctor3D` 精簡、`App.css` 重寫、`index.css` 精簡。
4. 本機啟動，Playwright 於 1440×900、1024×768、390×844、亮／暗各截圖檢視；鍵盤操作走一輪。
5. fresh-context agent 依驗收條件覆核 → 修正 → 更新 `CLAUDE.md`「目前狀態」與 `LESSONS.md` → push、開 draft PR。

## 驗收條件
- [x] `npx vite build && npx vitest run` 通過；既有 67 個測試不刪不 skip。
- [x] `src/` 內不再有 `presenter-modal`、`presenterMode`；`App.jsx` 只渲染一個 `<Doctor3D`（經 `DoctorDock`）。
- [x] 點精選主題：無遮罩、無彈窗；步驟卡在內容區；醫師位置不變；上一段／暫停／下一段可用。
- [x] 飲食查詢、eGFR 為內嵌頁；全站沒有 `position: fixed` 的全頁遮罩。
- [x] safety／unavailable 訊息變體、思考動畫、KTV 逐字、建議追問、語音輸入、對話持久化、清除對話、深色模式、字體大小皆仍可用。
- [x] `PRESENTER_TOPICS`、`TOPIC_DATA`、`KEYWORD_POOL`、`useChat` 內訊息常數、`api/` 全部無 diff。
- [x] 亮／暗主題下，新 token 的文字對比 ≥4.5:1、控制項邊框 ≥3:1（腳本驗算）。
- [x] 介面圖示不再使用 emoji（AI 回答與 API 回傳內容中的 emoji 不在此限）。
- [x] 互動元素皆為 `<button>`／`<a>`／`<input>`，圖示鈕有 `aria-label`，輸入框有 label。
- [x] 1440×900、1024×768、390×844 截圖無裁切、重疊、水平捲軸；字體「特大」時亦同。

驗證方式：`npx vite build`、`npx vitest run`（87 個測試）、Playwright 以假的 `speechSynthesis` 跑互動流程（桌機 1440×900、手機 390×844 各 29 項檢查）、8 組視窗／主題／字級截圖、對比驗算腳本。

## 風險
- 3D 單一實例在桌機／手機間切換尺寸：camera 需隨 `isMobile` 重建（以 key 重掛 Canvas）。
- 逐段朗讀依賴 `speechSynthesis`／Google TTS 的結束事件；已用世代編號與最短時間門檻防呆，但 iOS 可能需使用者手勢才會出聲（現況即如此），屆時停在該段並顯示「繼續講解」。
- 此環境沒有真正的語音輸出：逐段朗讀流程是用假的 `speechSynthesis` 驗證；3D 是用軟體繪圖＋替身環境貼圖（drei 的 HDR 來源被此環境的網路擋掉）截圖確認。**真實語音（含手機 Google TTS、iOS 手勢限制）與真實裝置上的 3D 效能，需在 Vercel 預覽部署上實測。**

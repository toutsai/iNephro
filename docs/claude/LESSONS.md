# LESSONS：踩坑教訓（平時只追加；達 40-MAINTENANCE.md 精簡門檻時依該檔規則合併/刪減。格式見 40-MAINTENANCE.md）

## 2026-12-11 | 本機截圖時 3D 醫師顯示「載入失敗」，其實是環境貼圖被網路擋掉
- 根因：drei `<Environment preset="city">` 會在執行時向外部網域抓 HDR 檔；遠端 session
  的網路政策擋掉該網域，整個 Canvas 被 ErrorBoundary 接走，看起來像程式壞了。
- 規則：(1) 在遠端 session 用 Playwright 驗畫面時，攔截 `**/*.hdr` 回一個極小的合法
  Radiance HDR，並用 `--use-angle=swiftshader` 啟動，3D 就能正常截圖；(2) 語音用假的
  `speechSynthesis`（定時觸發 onstart／onend）才能驗逐段朗讀流程；(3) `/api/*` 在
  `vite dev` 下不存在，用 route mock；(4) 截圖很慢（軟體繪圖），有時序的檢查要用
  `waitForFunction`，不要用固定等待秒數。
- 歸宿：暫留此處。

## 2026-12-11 | 外部 API 被供應商關閉導致全站 503 三個月沒人發現
- 根因：OpenAI 提前一年公告 Assistants API 於 2026-08-26 關閉，但專案無人追蹤
  deprecation 時程；快取讓故障延遲一個月才全面浮現，又因無監控再過兩個月才被發現。
- 規則：(1) 專案依賴的外部 API 若公告棄用，立刻把 sunset 日期寫進 CLAUDE.md
  待辦；(2) 診斷線上故障時先查 `git log` 排除自家改動，再查供應商狀態/棄用公告
  ——「程式沒改但壞了」幾乎都是外部變因；(3) 快取會掩蓋上游故障，判斷故障起點
  要把快取 TTL 算進去。
- 歸宿：暫留此處。

## 2026-07-06 | CLAUDE.md 的行數與進度描述已腐化，照著做會改錯位置
- 根因：文件寫死了會變動的事實（檔案行數、「最新」進度），沒人負責更新。
- 規則：文件只寫穩定事實；會變的事實一律以 git log / 實際檔案為準。
- 歸宿：已併入 00-DIAGNOSIS.md #2 與新版 CLAUDE.md，此條留作範例。

## 2026-07-06 | 「自動 push master」與遠端 session 分支規則衝突
- 根因：規則沒寫適用環境，兩套指令打架。
- 規則：寫規則時必註明適用環境；發現規則衝突不要自行猜，以 harness
  的 session 級指令優先，並把衝突記到這裡。
- 歸宿：已併入 CLAUDE.md「分支與部署」，此條留作範例。

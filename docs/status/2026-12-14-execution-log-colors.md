# Execution Log 提示色 v0.37（2026-12-14）

- Execution 右側的即時及已存 Log 預覽只用兩種異常提示色。亮色介面下 FAIL、ERROR 用深紅字與淡紅底，C-PASS、Block、WARNING 用深橘字與淡橘底。一般 PASS、INFO 無底色，時間維持灰藍字。Step 標題用原色粗體，Final Result 摘要加粗，上方有細分隔線。
- web_ui/static/execution_log_events.js 補上帶時間戳的 WARNING、ERROR 事件，訊息等級與測試判定分開。workbench.js 和 workbench.css 依事件類別、判定和訊息等級呈現。Raw、Info 開頭明確的 [WARNING]、[ERROR]、WARNING:、ERROR: 標記也可提示。一般內文提及關鍵字不套色。共用解析器也可讓 HTML 匯出辨識帶時間戳的警告與錯誤事件，未更動匯出配色、異常選單或原始紀錄。未修改後端或測項。
- 隔離目錄 bmca-runtime/ex37-d6f1。兩份 JS 通過 node --check。execution_controls、execution_log_events、execution_log_html、execution_log_performance、execution_picker、execution_plan_tree 共 14 項通過。涵蓋色彩、字重、分隔線、事件時間、分段串流、HTTP 本文、原文還原和大檔預覽匯出。以模擬資料檢查 668、1024、1366、1920px 畫面，未連 DUT。
- [設計書 v0.37](https://github.com/baga0607-cpu/bmcagent-design/commit/6ec3bd9f783634259b165ecd4a323c7abfb53c57) 已提交私有庫 main。回讀與本機 docs/system-design.html 一致，檔案 SHA 為 `fd03d804898de61e81ce2c386738b291a9c4eef6`。同步更新 DESIGN.md。平台 v0.32 至 v0.37 仍在日常目錄，未發佈或重啟既有服務。

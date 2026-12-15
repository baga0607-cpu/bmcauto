# 全平台配色與 Execution Results v0.49（2026-12-15）

- 採用「深色代表操作、淺色代表資訊、白色承載內容」。亮色模式主要操作沿用藏青 `#456489`，資訊區用淡藏青 `#E9ECF1`，工作區與內容白底。保留確認、危險操作、狀態、警示及深色模式的專用配色。涵蓋 Dashboard、Project、Task、排程、測項庫、Plan、Scope、Import、Execution、Report、視窗及新產生的報告與 Log HTML。
- Execution 顯示 Results，保留無障礙名稱 Task Results。分隔線兩側等距。含 Running 的每項白底數字框預留四位等寬數字，寬度向上取整以免瀏覽器的次像素誤差。所有判定維持單行。窄視窗縮小間距和字級，空間不足時只有統計列可水平捲動。統計範圍和控制邏輯未改。
- 變更包含 web_ui/static 的 workbench.css、workbench.js、dialog_buttons.css、task_info_drawer.css、execution_log_html.js，以及 web_ui/templates/standalone_report.html、execution_plan_tree.test.cjs、dialog_palette.test.cjs 和 DESIGN.md。
- 隔離驗證目錄 `bmca-runtime/principles49-c512`。前端 48 項、報告 Python 49 項通過。另以 Chrome 檢查跨頁畫面、四位數及窄視窗捲動。Bar-1366.png 為一般示例，Multi-1366.png 將六項都模擬為 8888。實測 960px 到 1366px 的各取樣寬度可同時顯示六項，915、800 及 668px 可水平捲到 Running。五項在 668px 即可同時完整顯示。未操作正式資料庫、DUT 或重啟服務。
- [設計書 v0.49](https://github.com/baga0607-cpu/bmcagent-design/commit/ee8239c13172a2f2772a366de1ee34aa21dcf823) 已提交私有庫 main 並回讀確認與本機一致，檔案 SHA 為 `7486f9ddb4dc8726c8477e66fdb53241ed51d364`。平台 v0.32 至 v0.49 尚未發佈。

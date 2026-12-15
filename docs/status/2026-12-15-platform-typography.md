# 全平台字色與字重、Execution 統計列 v0.47（2026-12-15）

## 已定案與實作

- 共用文字角色採標題 `#1E3652`、主要文字 `#203448`、次要文字 `#4E6475`、時間 `#5F7286`、操作文字 `#456489`。一般內容用 400，展開的選項用 500，標題、資料夾、按鈕、預覽中的測項名稱和統計數字用 600，重要結果用 700。保留反白、深色模式、確認、危險操作、判定和 Log 警示的專用配色。
- 測項庫、Plan、Execution 依預覽目標強調測項名稱，列表編號維持 400。Scope 與 Import 勾選不加粗。Execution 的 Step 標題字重為 600，Final Result 為 700。
- Execution 使用同一個 CSS 間距控制 Task Results 右緣到直線，以及直線到 PASS 左緣的留白。判定項目均分剩餘空間。視窗寬度超過 1155px 時各為 16px，981 至 1155px 時各為 10px，980px 以下各為 7px。統計範圍與操作維持原規則。
- 工作台共用樣式在 web_ui/static/workbench.css，對話框和 Task Info 也使用同一組變數。更新 workbench.js、task_management_ui.js 的預覽與時間標記。報告和 Log 離線檔案分別由 standalone_report.html、report_html.py、execution_log_html.js 產生，內嵌同一套設計。既有匯出檔不回寫。同步 DESIGN.md 與前端驗收測試。

## 驗證與發佈

- 隔離目錄 `bmca-runtime/typography47-c512`。Chrome 實測 1366、1920px 均為 16 / 16px，1024px 為 10 / 10px，668px 為 7 / 7px。execution_plan_tree.test.cjs 另以 1110、1440px 等寬度量測標題文字和 PASS 至分隔線的距離。執行畫面見 Header.png、Execution-1366.png。
- 前端 48 項通過，涵蓋 Execution、Scope、六個測項列表、視窗、批次更新、匯入、活動紀錄、Task、報告預覽及離線報告。離線報告測試對齊現行三欄 Step、Description、Result 及可展開的 HTTP 證據，驗證附件、列印及狀態還原。舊的 hierarchical_selection.test.cjs 僅同步字重期望值，未列入本次執行。
- Python 128 項中 127 通過，1 項因未附歷史 17 筆測項資料庫跳過。SQLite integrity_check 為 ok，foreign_key_check 無異常。未接觸正式資料庫、DUT 或重啟服務。
- [設計書 v0.47](https://github.com/baga0607-cpu/bmcagent-design/commit/3617e336fe3001cdda035a5d612c072c51f4c993) 已提交私有庫 main 並回讀確認，檔案 SHA 為 `f7967b11f30333641a7a2384fafb3cc574627baf`。跨頁規範見「介面與驗收入口」下的「全平台字色與字重」。平台 v0.32 至 v0.47 保留於本機，尚未發佈。

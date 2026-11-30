# Case History · 2026-11-30

Repository 的身分為 Repository ID，每次已收錄的來源以作者的 modified_at 識別。Import 建新 ID；Replace 核對 modify_from 與庫內時間並保存 change_summary、完整來源及收錄時間。舊資料啟動時從現存來源建立基線。刪除需原因，歷史快照獨立於現行來源資料。Plan 沿用既有來源 ID 與時間，Check Version 顯示版本狀態與待採用筆數。點選 Update 可在確認視窗檢視由新到舊的逐版摘要、展開該版 Diff 或切換完整歷史。

測項庫搜尋支援現名、舊名及 Repository ID。搜尋欄旁的 Include deleted 可列出已刪除案例；各列的時鐘按鈕開啟個案歷史。工具列 Activity Log 顯示全庫異動，有個案歷史的事件可點名稱查閱。已以 Chromium 驗證刪除案例依 ID 搜尋、歷史唯讀入口、取消勾選及 Activity Log 連結。作者填寫範例在 [作者指南](../case-py-author-guide-v1.md)。

驗證在開發工作區的隔離 SQLite 資料與腳本目錄進行。七個 unittest 模組共 46 項通過（test_case_history、test_case_version_migration、test_source_created_at、test_repository_removal、test_repository_tree、test_single_case_repository、test_automation_labels）。正式資料庫的唯讀備份含 13 筆測項，重複初始化後有 13 筆基線，SQLite integrity_check 為 ok，foreign_key_check 無異常。Chromium 透過 Flask test client 驗證 Replace 預覽與儲存、測項歷史、刪除原因、已刪除查詢、Check Version 待採用筆數和完整歷史。未部署或重啟正式服務。

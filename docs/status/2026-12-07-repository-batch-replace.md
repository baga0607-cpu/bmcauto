# Repository 批次 Replace

Repository → Action → Replace Test Case 可一次選取多個 Python 檔。預覽逐檔列出檔名、對應的 Case 與資料夾、目前版本、修改基底、新版本、摘要與可展開的 diff。

多檔依 `TEST_CASE.name` 完整名稱比對。未選取項目或只選了一支 Case 時，多檔會在整個 Repository 比對。選取資料夾或多支 Case 時，只比對選取範圍內的 Case。同名目標可藉由縮小選取範圍來指定。單選一支 Case 且只上傳一個檔案時可直接對該 Case 更名。

確認時，後端在同一個 SQLite 寫入交易中重新核對每支 Case 的 ID、版本與修改基底。找不到目標、有歧義、同一支 Case 出現兩次、版本衝突或寫入失敗都會阻止整批更新。成功後每支 Case 各有一筆 Case History 與一筆 Activity Log，可由 Activity Log 開啟當次版本的歷程。Plan 沿用自行採用新版的流程。

## 驗證與部署

隔離 workspace、SQLite 與腳本目錄內執行 `python -m unittest test_repository_batch_replace test_case_history test_repository_tree test_single_case_repository test_mixed_case_selection test_repository_removal`，53 項通過。以 Chrome 連到臨時 Flask 服務與獨立 SQLite，使用兩支合成 Case 完成多檔預覽、攔截無對應檔、整批確認、Activity Log 與 Case History 點閱。`node --test web_ui/tests/repository_batch_replace.test.cjs web_ui/tests/activity_log_rows.test.cjs` 共 13 項通過。

2026-12-07 14:46（台北）以正式啟動器重啟本機服務。備份目錄為 `bmca-runtime/backups/restart-20261207-144624-072`，重啟前後 24 張資料表一致，資料庫完整性與外鍵檢查通過。部署後以 OPTIONS 核對兩個批次 API，並取得已更新的前端。RF-01 的 13 個正式 Repository Case 保留給使用者手動驗證。

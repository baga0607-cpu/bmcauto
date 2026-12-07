# Plan Check Version 批次 Update

在 Plan 的 Action → Check Version 勾選要採用新版的 Case，或用全選勾選所有可更新的 Case。已是最新版及其他無法更新的項目仍顯示狀態。這裡的勾選只用於本次 Update。

預覽逐支顯示 Plan 目前版本、Repository 目標版本與修改摘要，可展開實際 Plan Python 來源到目標來源的差異。若只需同步名稱，預覽會顯示名稱變更。返回可調整選取，確認後才寫入。

確認時重新檢查 Plan 執行鎖、來源、版本、Case Note、參數與目標衝突。所有選取項目均通過才套用。已執行 Case 依原有規則保留結果、Log 與重測提示；尚未執行的 Case 維持原狀。Plan Activity Log 為每支採用新版的 Case 各存一筆 Update Test Case，可點選開啟截至該次採用版本的 Case History。其他 Plan 獨立決定何時採用。

## 驗證與部署

在隔離 workspace 與腳本目錄執行 `python -m unittest test_plan_batch_update test_case_history test_plan_history test_batch_case_import test_single_case_repository test_repository_batch_replace test_plan_case_note test_case_version_migration`，56 項通過。以 Chrome 連到臨時 Flask 服務與 SQLite，從選取、全選、逐支預覽、返回到一次確認與版本歷程連結皆通過。相關 Node 測試為 `plan_batch_update.test.cjs`、`repository_batch_replace.test.cjs` 與 `activity_log_rows.test.cjs`，共 14 項通過。

2026-12-07 14:56（台北）載入正式服務，備份為 `bmca-runtime/backups/restart-20261207-145651-183`。重啟前後 24 張資料表一致，完整性與外鍵檢查通過。已唯讀確認新版前端及兩個批次 API 上線。FWA-6084BMC 的 13 支 RF-01 由使用者手動驗證。

# Plan 測項註記（2026-11-30）

Plan → Manage 的 Edit Case Note 編輯目前預覽列；Duplicate Configuration 在相同資料夾複製來源、採用時間與參數，並指定另一個註記。註記為選填，顯示名稱使用「原名_註記」。舊資料原名完整保留；Repository 身分與 Case History 沿用既有設計。依名稱判斷匯入衝突時也比對註記，忽略頭尾空白與大小寫。Check Version 和 Update 維持逐列處理。

每列有獨立 Plan Case ID，可在同一 Task 內獨立執行與判定。自動結果與人工判定保存當時的配置名稱和註記，改動註記會標示既有結果需要重測。Plan Activity Log 記錄配置異動。尚未發布或重啟正式服務。

驗證使用 bmca-runtime/case-note-qa 隔離資料及 Flask 測試客戶端，Chromium 已確認編輯、複製、兩列顯示及清空註記。遷移正式 SQLite 備份的 39 列後，原 ID、名稱、來源、版本皆一致，integrity_check 為 ok，foreign_key_check 無錯誤。核心回歸 95 項中 94 通過、1 跳過。額外執行的手動結果 log 格式、相對移動排序及 SCR log method_index 測試在既有發佈基準同樣失敗。

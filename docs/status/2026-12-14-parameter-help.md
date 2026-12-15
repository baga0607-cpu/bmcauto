# 2026-12-14 Parameters 名稱、用途和取值來源

接續 [v0.32 預覽按鈕](2026-12-14-preview-parameters.md) 與 [RF-01 交付紀錄](2026-12-04-named-case-parameters.md)。[私有設計書 v0.33](https://github.com/baga0607-cpu/bmcagent-design/commit/c65cb9027ff599c8de23df1001cbd3d7627cae25) 已提交。遠端 main 和本機的設計書 blob 均為 `1149e1f057c5956568acdb0a82aea8e9721aa986`。平台和作者指南變更在日常目錄，尚未提交或發佈。發佈時一併納入 v0.32。未重啟服務、修改正式測項庫或 Plan，未操作 DUT。

## 設計與來源

- 測項庫、Plan、Execution 依宣告順序顯示名稱、description、輸入欄、reference。名稱來自參數鍵，底線換空格、單字首字母大寫。說明留白時省略。Save 提示保留 Plan 共用範圍，執行鎖不變。
- single_case.py 拒絕新來源的參數 label。讀取已儲存的來源時不使用或回傳該欄位的顯示文字，原始 Python 保留原樣。定義 API 依來源順序輸出參數。同步更新 workbench.js、workbench.css、DESIGN.md、作者指南 v1 和相關測試。
- 工作區 testcases/RF-01-v1 和平台 test_assets/redfish 各有 13 支，只有 RF-01-005 宣告參數。兩份皆保留 created_at，modified_at 為 `2026-12-14T16:45:31.004961+08:00`，modify_from 分別指向各自上次 modified_at。保留 expected_redfish_version、空字串預設和完全相符判定。留白時執行提示使用同一份 description 和 reference。
- 日常測項庫 RF-01-005 的版本已唯讀核對，與交付檔的 modify_from 相符。正式 Replace 請使用工作區 testcases/RF-01-v1 的 RF-01-005，之後由各 Plan 自行採用新版。尚未採用前，舊來源沒有新說明。

## 驗證

日常目錄以 bmca-runtime/pdesc-4d23 隔離 TEMP、TMP、BMC_WEB_UI_WORKSPACE_DIR、BMC_MAIN_PROGRAM_DIR。瀏覽器使用臨時 Flask 隨機埠、Chrome 及模擬回應。

- node --check web_ui/static/workbench.js 通過。node --test 在 dialog_palette、execution_controls、execution_plan_tree 執行參數、Plan 編輯、Repository、Execution 相關 6 項，全部通過。涵蓋多參數順序、四種型別、文字跳脫、跨頁儲存與鎖定。
- python -m unittest test_single_case_repository test_rf01_v1_cases test_case_history test_repository_batch_replace test_plan_batch_update test_case_log_integration test_rf01_series_audit 共 66 項通過。隔離 SQLite integrity_check 為 ok，foreign_key_check 無錯誤。
- 額外以臨時 desc.cjs 匯入新版交付檔，在 668、1024、1440、1920 px 檢視三頁。adoption.py 驗證兩組共 26 支來源、建立時間及替換基底，並在測試資料庫模擬 Replace 和兩個 Plan 更新，確認既有版本值與空字串都保留。

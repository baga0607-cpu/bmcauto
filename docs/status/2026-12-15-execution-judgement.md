# Execution 測項列與判定圖示 v0.50（2026-12-15）

採用方案 2B。保留可開啟 Result Annotation 的判定圖示，用異常底色協助掃讀。時間縮到 11px，1366px 視窗下名稱所在欄從原型方案二的 460px 增至 481px。預覽底色優先，勾選和改判各自獨立。右側標題顯示完整後綴，Test Log 說明列顯示判定。

## 修改範圍

- `web_ui/static/workbench.js`、`workbench.css`、`DESIGN.md`。Execution 使用 Task 摘要的 `base_name` 和 `case_note` 分開顯示原名與後綴。未修改 API、資料庫、Case、報告或匯出名稱。Running 使用時鐘圖示，IDLE 秒數改在名稱區尾端顯示。
- `web_ui/tests` 的 execution_controls、execution_picker、execution_plan_tree 和 result_note 瀏覽器測試改驗證圖示、按鈕、鍵盤改判、後綴與欄寬。
- [私有設計書 v0.50](https://github.com/baga0607-cpu/bmcagent-design/commit/99c00312845c40e719b50e2a3471c7600c480ba2) 以 v0.49 的檔案 SHA `7486f9ddb4dc8726c8477e66fdb53241ed51d364` 更新。main 回讀 SHA `659facfa841e2fb3645d7827c4fe6ad6a282fe15`，全文與本機 `docs/system-design.html` 一致。以 Chrome 檢查文件標題、章節連結及修訂紀錄。

## 隔離驗證

在 BMCAgent 目錄使用 Node 24、Playwright、Chrome 與 .venv Python。TEMP、TMP、BMC_WEB_UI_WORKSPACE_DIR 指向工作區的 `bmca-runtime/execution-2b-v050`，BMC_MAIN_PROGRAM_DIR 指向其 scripts，PYTHONPATH 指向 main_program。測試服務只使用本機動態連接埠和一次性資料庫。未操作正式服務或 DUT。

- `node --check web_ui/static/workbench.js` 通過。以 `node --test --test-concurrency=3` 執行 execution_controls、execution_log_events、execution_log_html、execution_log_performance、execution_picker、execution_plan_tree、result_note 與隔離目錄 verify.cjs，16 項通過。包含點擊圖示路徑、Enter 開啟註記與改判、勾選、預覽、Running、IDLE、停止及 Log。詳見 targeted.log。另執行 retest.cjs 通過，驗證長後綴下鍵盤可讀重測提示，且提示圖示未侵入時間欄。
- 隔離服務匯入 13 筆 RF-01，模擬判定、後綴與 Log。在 1366、1024、800px 檢查單行和 28px 列高，並檢查深色模式。見 Full1366.png、Rows1366.png、Rows1024.png、Rows800.png、Dark.png。
- 擴大前端測試含 dialog_palette、execution_workspace，30 項通過 29 項。舊版 execution_workspace.test.cjs 未模擬預覽自動讀取的 logs API，改用 `icons41-c512/baseline/static` 亦重現，見 node.log 和 legacy.log。未更動該舊測試。
- 在 web_ui/tests 以 `python -m unittest` 執行 test_manual_task_results、test_result_note、test_workspace_summary、test_task_api_contract，59 項中 57 項通過。test_manual_change_preserves_execution_and_logs_endpoint 仍預期分欄 Log，test_relative_testcase_move_preserves_target_position_and_source_order 的排序位置預期不同。兩項均已在 [v0.34](2026-12-14-execution-workspace.md) 記錄。未修改相關後端與斷言。
- 追加 test_plan_case_note、test_case_log_integration、test_case_ordering 共 36 項全通過。隔離 SQLite integrity_check 為 ok，foreign_key_check 無異常。

平台 v0.32 至 v0.50 尚未發佈，未重啟既有服務。

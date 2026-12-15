# Execution 工作區 v0.34（2026-12-14）

## 已定案與實作

- 單項操作依使用者決定，點測項名稱或列空白只預覽，操作測項方塊才切換勾選。鍵盤聚焦也能預覽。預覽列以淡藍底、左側藏青線和 aria-current 持續標示。資料夾三區操作不變，Scope 及 Import 的整列選取不變。
- Run (N) 與實際送出的 ID 使用同一組計算，範圍為篩選內的已勾選測項，含收折項目。零筆停用。工具列下排 Task Results 依整個 Task 的 testcases 統計 PASS、FAIL、C-PASS、Block、NR。有 Running 時另列，避免與後端摘要中的 TBD 重複。
- 白底兩欄共用中央分隔線，工具列與預覽標題對齊。Run 用實底藏青色，Stop 用紅色。Clear、Settings、Parameters 與 Export 用 #456489 框線。右側上方 Parameters、下方 Export。
- Test Log 預覽顯示 Live、實際筆數或 Latest 100 events，載入失敗可 Retry。FAIL 與 ERROR 事件加淡紅底。匯出提示區分執行中已收到的 Log 與完成後的完整 Log。未變更匯出格式。
- 修改 web_ui/static/workbench.js、workbench.css、DESIGN.md 與 web_ui/tests 下的 execution_controls、execution_plan_tree、execution_picker、execution_log_performance 測試。沒有更動後端、資料庫結構或測項來源。

## 隔離驗證

測試使用 bmca-runtime/ex34-a17c 隔離 TEMP、TMP、BMC_WEB_UI_WORKSPACE_DIR 與 BMC_MAIN_PROGRAM_DIR。瀏覽器使用臨時服務或模擬回應，未連 DUT。畫面檢查涵蓋 668、1024、1366、1920 px，截圖為該目錄下的 Execution-寬度.png。

- node --check web_ui/static/workbench.js 通過。node --test 的 execution_picker、execution_plan_tree、execution_controls、execution_log_performance、execution_log_events、execution_log_html 共 13 項通過。dialog_palette 的 Parameter dialogs 和 Execution 相關 2 項通過。
- 已驗證勾選 A 後預覽 B 只送出 A，改判 B 為 Block 會更新統計。已驗證篩選、收折、重整、停止、執行鎖、即時 Log、載入失敗重試、正好 100 筆、超過 100 筆及完整匯出。
- Python unittest 執行 test_single_case_repository、test_plan_case_note、test_plan_current_state、test_case_log_integration、test_manual_task_results、test_task_api_contract。95 項中 92 通過、1 跳過、2 失敗。隔離 SQLite integrity_check 為 ok，foreign_key_check 無異常。
- test_manual_task_results 的 test_manual_change_preserves_execution_and_logs_endpoint（Log 合併與分欄預期）及 test_relative_testcase_move_preserves_target_position_and_source_order（排序位置）在先前的 bmca-runtime/publish-20261207-execution 亦重現相同失敗。此版未修改其行為或斷言。

## 交付狀態

[私有設計書 v0.34](https://github.com/baga0607-cpu/bmcagent-design/commit/ccdb58fe4d92122fee1ebf892407dabb8b01299b) 已提交 main。依讀取時的 SHA 更新，回讀與本機 docs/system-design.html 一致，檔案 SHA 為 `49ab8dedfecc1a70b44760e5d924164a55190ade`。

平台 v0.32 至 v0.34 仍在日常目錄，未發佈或重啟既有服務。前一版參數說明與測項採用狀態見 [v0.33 交接](2026-12-14-parameter-help.md)。

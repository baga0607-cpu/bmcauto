# Execution 主頁配色與反色操作 v0.56

2026-12-16，台北時間。接續 [Plan 選單與內側焦點框](2026-12-16-plan-pickers-focus.md) 和 [Execution 判定圖示](2026-12-15-execution-judgement.md)。本次只調整主頁樣式、瀏覽器測試與設計文件。未修改執行流程、實際測項、正式資料庫或 DUT，未重啟服務或發佈平台程式。

## 已完成

- web_ui/static/workbench.css 讓 Plan 和 Execution 共用研華藍、標題、分隔線、資訊、移入及選取色。沿用 Task 的無框欄位、Project 分組與長名稱換行。Chrome 的 Task 和自動化篩選選項至少 34px，移入未選項時藍底白字，選中項保留淺藍和勾號。
- 一般動作白底藍字，Run 和 Submit response 藍底白字，Stop 紅底白字，滑鼠移入及鍵盤聚焦時反色。維持內側焦點框、停用狀態及深色模式。Execution 沒有 Test Step 和 Python Code 這類持續選取的檢視按鈕，橘色只用於目前側欄入口及既有警示語意。
- Results 和根目錄使用 #E4F0F9，一般列移入 #F2F8FC，預覽列 #C6E1F5。方塊勾選不影響預覽。保留 FAIL、C-PASS、Block 語意底色及 Test Log 警示。判定按鈕以判定色反白，圖示與背景同步變色。共用對話框和 Scope 沿用目前規格。
- 依私有設計書 blob f40f8ce572ba3d7b46e1eda01cbadd319a994777 更新 [v0.56](https://github.com/baga0607-cpu/bmcagent-design/commit/bb8ac630fbfb9e5f1a4b5d61f31131db347e8d00)。回讀 blob d6829b0de8d5b15111c6fa4bb014e3dc4267daaa 與 docs/system-design.html 相同，DESIGN.md 已同步。

## 驗證

在 BMCAgent/web_ui/tests 使用專案 .venv、Node、Playwright、Chrome 及隔離 Flask。TEMP 和 TMP 位於 bmca-runtime/plan-056-check。BMC_WEB_UI_WORKSPACE_DIR 和 BMC_MAIN_PROGRAM_DIR 分別指向其中的 workspace 和 scripts。PYTHONPATH 包含 web_ui 和 main_program。

```text
node --test --test-concurrency=3 dialog_palette.test.cjs dialog_buttons.test.cjs plan_batch_update.test.cjs import_picker.test.cjs scope_picker.test.cjs execution_picker.test.cjs execution_plan_tree.test.cjs execution_controls.test.cjs repository_batch_replace.test.cjs task_management_list.test.cjs keyword_search.test.cjs execution_log_html.test.cjs result_note.test.cjs execution_log_events.test.cjs execution_log_performance.test.cjs
python -m unittest test_result_note test_task_api_contract test_case_log_integration test_plan_case_note test_case_ordering
```

- 隔離 Chrome 使用範例資料及模擬執行事件。檢查 800、1024、1366px，工具列、測項清單與預覽頁首無水平溢出。截圖在檢查目錄 execution-main.png、execution-hover.png、execution-filter.png、execution-menu.png、execution-judgement.png、execution-dark.png 與 execution-narrow.png。其他瀏覽器的原生選單外觀未驗證。
- 本機 5000 的 workbench.css 回傳 HTTP 200 且與本機檔案逐位元組相同，重新整理即可載入。
- ui-final.log 的 45 項測試與 py.log 的 59 項測試全數通過。隔離 SQLite integrity_check 為 ok，foreign_key_check 無異常。

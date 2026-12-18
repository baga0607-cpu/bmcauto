# Plan 頁首選單與工作台焦點框 v0.55

2026-12-16，台北時間。接續 [選單觀察 v0.54](2026-12-16-plan-suffix-hover.md)。本輪未重啟服務、發佈平台程式、操作 DUT 或更動正式資料及測項來源。

## 實作

- web_ui/static/workbench.js 和 workbench.css 統一 Plan 頁首 Project 與 SKU 的欄寬、28px 高度、手形游標、34px 選項、選取勾號和滑鼠移入色。一般選項移入立即顯示研華藍底白字，已選項目保留淡藍底與勾號。選單依名稱加寬，上限取 32rem 和 54vw 較小值，溢位才顯示名稱提示。Project 保留搜尋、上下鍵、Enter 及 Esc，Tab 移至 SKU。SKU 保留原生 select、聯動及專案選取記憶。Chrome 支援 base-select，其他瀏覽器的原生彈出選單外觀未驗證。
- 點擊 Project 與 SKU 無框，鍵盤聚焦保留內側焦點框。先前測項搜尋欄的焦點框向外延伸，遭分欄的 overflow 裁掉。全工作台及視窗焦點框改為畫在元件內側，反色按鈕使用文字色。同步更新 dialog_buttons.css、task_info_drawer.css、execution_log_html.js 及 web_ui/templates/standalone_report.html。匯出規則適用於新產生的檔案。拖曳與排程執行中狀態不變。
- 依原始 blob f21033a114e2c5b7b76114df1fc81f95e86fef8d 提交 [私有設計書 v0.55](https://github.com/baga0607-cpu/bmcagent-design/commit/e23cc97a8f2268c1457b159ea7e71f4172b38505)，回讀 blob f40f8ce572ba3d7b46e1eda01cbadd319a994777 與 docs/system-design.html 相符。已同步 DESIGN.md。

## 驗證

在 BMCAgent/web_ui/tests 使用 .venv、Node、Playwright、Chrome 及隔離 Flask。TEMP、TMP 設為工作區 bmca-runtime/plan-055-check，BMC_WEB_UI_WORKSPACE_DIR 與 BMC_MAIN_PROGRAM_DIR 指向其下 workspace、scripts，PYTHONPATH 包含 main_program。

```text
node --check ../static/workbench.js
node --check ../static/execution_log_html.js
node --check dialog_palette.cjs
node --check dialog_palette.test.cjs
node --check execution_log_html.test.cjs
node --test --test-concurrency=3 dialog_palette.test.cjs dialog_buttons.test.cjs plan_batch_update.test.cjs import_picker.test.cjs scope_picker.test.cjs execution_picker.test.cjs execution_plan_tree.test.cjs execution_controls.test.cjs repository_batch_replace.test.cjs task_management_list.test.cjs keyword_search.test.cjs execution_log_html.test.cjs
python -m unittest test_plan_history test_plan_case_note test_plan_batch_update test_plan_current_state test_project_information test_case_ordering test_mixed_case_selection test_report_html test_report_exports test_report_preview
```

- inset-ui.log 的 34 項全數通過。涵蓋兩選單一般與長名稱、滑鼠、鍵盤、搜尋、SKU 切換、側欄、分隔線、對話框、Execution、Repository 及離線 Log。另以示例匯出 BMC_Report.html，確認按鈕與摘要鍵盤焦點內縮 3px。inset-py.log 共 91 項，90 通過，缺少歷史 17 測項資料庫而略過 1 項。隔離 SQLite integrity_check 為 ok，foreign_key_check 無異常。
- 截圖見檢查目錄 project.png、sku.png、find.png、narrow-text.png、key-*.png。1366px 視窗兩欄均約 191px，800px 視窗均為 120px，長名稱可展開到 432px。已比對本機 5000 服務的五個相關靜態檔，皆 HTTP 200 且內容相同。重新整理即可載入。

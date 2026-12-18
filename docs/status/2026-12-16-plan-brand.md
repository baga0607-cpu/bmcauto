# Plan 與 BMCAgent 主側欄 v0.52

2026-12-16，台北時間。接續 [Plan 工作區 v0.51](2026-12-15-plan-sku-workspace.md)。前次交接後於 12 月 15 日依使用者要求重啟本機 5000 服務，備份為 bmca-runtime/backups/restart-20261215-182246-874。本輪只修改前端靜態檔、介面測試及文件。沒有重啟服務、修改正式資料或測項、操作 DUT 或發佈平台程式。

## 決議與範圍

- web_ui/static/index.html 內嵌白色 B 與橘色電路節點的 SVG。workbench.js 處理標誌按鈕、滑鼠、鍵盤導覽及 aria-expanded。主側欄在各頁共用，收合 58px、覆蓋展開 192px。Project 與 Bug List 入口名稱依預覽調整，保留原有路徑。沒有新增預覽中示意用的 Settings 入口。
- workbench.css 的主導覽使用 #00335F，移入 #1567A6。主側欄目前入口與 Plan 目前的 Test Step 或 Python Code 維持研華橘 #F39800 搭配白字。橘白對比約 2.26:1，低於一般文字的 4.5:1。保留粗線圖示、粗體、頁籤深藍底線及目前狀態屬性。
- Plan 採用反色方案 B。一般操作和 Parameters 移入為研華藍 #004280 底白字，Create Plan 和 Import Case 反向，Delete 用紅色，停用按鈕不變色。測項列移入 #F2F8FC、選取 #C6E1F5。對話框、Task Info 內部導覽、其他工作區和結果判定保留原色。其他功能頁若要套用，需另行檢視各頁的操作和狀態。
- 私有設計書 main 的原始 blob 為 e52ddda752e7892cc52f4253ffaac01a87d1a568。驗證後帶原 SHA 提交 [v0.52](https://github.com/baga0607-cpu/bmcagent-design/commit/9aa58938740576353dc4b10dcca2278017e678de)，回讀 blob 6b3dc7d383d90e75d5ce272e7251e20636e34314，與本機 docs/system-design.html 相同。DESIGN.md 已同步。

## 驗證

在 BMCAgent/web_ui/tests 使用 BMCAgent/.venv 的 Python、Node、Playwright 與 Chrome。TEMP 和 TMP 指向工作區 bmca-runtime/plan-052-check，BMC_WEB_UI_WORKSPACE_DIR 與 BMC_MAIN_PROGRAM_DIR 指向其下的 workspace 和 scripts，PYTHONPATH 指向 BMCAgent/main_program。各瀏覽器測試另用臨時 Flask、資料庫及腳本目錄。

```text
node --check ../static/workbench.js
node --check dialog_palette.test.cjs
node --test --test-concurrency=3 dialog_palette.test.cjs dialog_buttons.test.cjs plan_batch_update.test.cjs import_picker.test.cjs scope_picker.test.cjs execution_picker.test.cjs execution_plan_tree.test.cjs execution_controls.test.cjs repository_batch_replace.test.cjs task_management_list.test.cjs keyword_search.test.cjs
python -m unittest test_plan_history test_plan_case_note test_plan_batch_update test_plan_current_state test_project_information test_case_ordering test_mixed_case_selection
```

- final-ui.log 共 30 項通過。dialog_palette.test.cjs 新增按鈕、圖示、頁籤、鍵盤焦點、深色模式和側欄測試。分開驗證 Plan 列色，保留各列表的共用字型、圖示、幾何及其他頁面的色值檢查。
- py.log 共 69 項，68 通過，缺少歷史 17 測項資料庫而略過 1 項。隔離 workspace 的 SQLite integrity_check 為 ok，foreign_key_check 無異常。
- 在同一檢查目錄使用 13 個示例測項產生 plan-1366.png、plan-800.png、plan-1024.png、plan-1920.png、plan-sidebar.png、plan-code.png、plan-empty.png、plan-dark.png。深色模式透過 data-theme 檢查。畫面資料為示例。
- 只讀比對 http://127.0.0.1:5000/、/workbench.css 和 /workbench.js，三者均 HTTP 200，回應位元組與本機靜態檔一致。重新整理即可載入。

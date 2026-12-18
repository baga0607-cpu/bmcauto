# Plan 單列工具列與預覽按鈕 v0.53

2026-12-16，台北時間。接續 [Plan 配色與主側欄](2026-12-16-plan-brand.md)。僅改前端、介面測試與文件。未重啟服務、修改正式資料或測項、操作 DUT 或發佈平台程式。

## 實作與決議

- web_ui/static/workbench.js 將 Plan Import Case 與 Execution 匯出 Log 的圖示改成相同開口框，箭頭分別向下進入與向上離開。保留原按鈕文字及功能。
- workbench.css 讓 Test Step、Python Code、Parameters 與 Edit Name Suffix 共用 24px 高度。前兩者無框、無底線，亮色模式未選取時白底藍字，移入或選取後橘底白字。移入另一按鈕時兩顆可同時呈橘色，目前選擇以字重及 aria-pressed 標示。橘白對比約 2.26:1。Parameters 保留藍白反色。
- 七個命令固定單列。ResizeObserver 依左欄寬度及實際標籤尺寸決定是否只顯示圖示，複選數量改變也重新量測。圖示模式保留名稱與滑鼠提示，Delete 提示含複選數量。搜尋列寬度不足 270px 時，Import Case 也改用純圖示。
- 讀取私有設計書 main 的原始 blob 6b3dc7d383d90e75d5ce272e7251e20636e34314，驗證後帶 SHA 提交 [v0.53](https://github.com/baga0607-cpu/bmcagent-design/commit/ddde4a4a0a4ff0fbe06ba18e9e4cc5b94c7555d6)，回讀 blob 00dad6cf1bf1d74c80e229d0f32dece30dfb7e39，與本機 docs/system-design.html 相同。DESIGN.md 已同步。

## 驗證

在 BMCAgent/web_ui/tests 沿用 v0.52 的環境及下列指令。將 TEMP、TMP 改為工作區 bmca-runtime/plan-053-check，BMC_WEB_UI_WORKSPACE_DIR 和 BMC_MAIN_PROGRAM_DIR 分別指向其下 workspace 和 scripts。瀏覽器測試另建臨時 Flask、資料庫及腳本目錄。

```text
node --check ../static/workbench.js
node --check dialog_palette.test.cjs
node --test --test-concurrency=3 dialog_palette.test.cjs dialog_buttons.test.cjs plan_batch_update.test.cjs import_picker.test.cjs scope_picker.test.cjs execution_picker.test.cjs execution_plan_tree.test.cjs execution_controls.test.cjs repository_batch_replace.test.cjs task_management_list.test.cjs keyword_search.test.cjs
python -m unittest test_plan_history test_plan_case_note test_plan_batch_update test_plan_current_state test_project_information test_case_ordering test_mixed_case_selection
```

- final-ui.log 共 31 項通過。含 24px 高度、無框、移入和按下的配色、匯入與匯出方向、窄欄圖示提示、複選數量、拖曳及鍵盤調整。py.log 共 69 項，68 通過，缺少歷史 17 測項資料庫而略過 1 項。隔離 workspace 的 SQLite integrity_check 為 ok，foreign_key_check 無異常。
- 另以 Chrome 在 1060 至 1380px 間每 10px 檢查單列及溢位。工具列可用 434px 時，單選完整顯示文字，複選 15 項改用圖示，回到單選恢復文字。這是實測樣本，切換條件依文字寬度決定。
- 示例畫面見檢查目錄的 plan-1366.png、plan-800.png、plan-hover.png、plan-small.png、plan-import.png 和 plan-export.png。唯讀比對本機 5000 服務的首頁、CSS 與 JS，均為 HTTP 200 且內容與靜態檔一致。

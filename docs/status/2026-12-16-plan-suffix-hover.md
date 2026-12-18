# Plan 編輯後綴按鈕 v0.54

2026-12-16，接續 [Plan 單列工具列 v0.53](2026-12-16-plan-commands.md)。移除 web_ui/static/workbench.js 中 Edit Name Suffix 的 title，保留 aria-label、按鈕文字、鉛筆與編輯功能。沒有變更其他提示或選單。未重啟服務、發佈平台程式、操作 DUT 或寫入正式資料。

## 頁首選單現況，尚未決定變更

Project 是可搜尋的文字欄位加自訂選項，SKU 是與 Execution 共用樣式的 select。隔離 Chrome 在 1366px 視窗中測得兩者收合時均約 191px。Project 點擊時因文字輸入取得 2px 焦點外框，展開 300px，未選取項目移入為藍底白字，列高 34px。SKU 點擊時無焦點外框，短名稱範例展開約 191px，移入為淡藍底深字，列高 40px。800px 視窗中收合時分別為 120px、110px。截圖見 bmca-runtime/plan-054-check 的 project.png 和 sku.png。

## 驗證

沿用上一版隔離方式，在 BMCAgent/web_ui/tests 將 TEMP、TMP 設為工作區 bmca-runtime/plan-054-check，BMC_WEB_UI_WORKSPACE_DIR、BMC_MAIN_PROGRAM_DIR 指向其下 workspace、scripts。

```text
node --check ../static/workbench.js
node --check dialog_palette.test.cjs
node --test --test-name-pattern="Plan header|Plan inverts|Plan creation|Plan toolbar" dialog_palette.test.cjs
python -m unittest test_plan_case_note
```

介面 4 項、Python 5 項全數通過。含後綴空白、儲存後僅鉛筆、清空後恢復文字，各狀態無提示且保留名稱。隔離 SQLite integrity_check 為 ok，foreign_key_check 無異常。本機 5000 的 workbench.js 回應與修改檔案一致。

依私有庫原始 blob 00dad6cf1bf1d74c80e229d0f32dece30dfb7e39 提交 [設計書 v0.54](https://github.com/baga0607-cpu/bmcagent-design/commit/db34a2ea8c634f986e34074a590bfff9b2240d29)，回讀 blob f21033a114e2c5b7b76114df1fc81f95e86fef8d 與本機相同。已同步 DESIGN.md。

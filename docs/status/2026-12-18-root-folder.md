# Plan 與 Execution 根目錄底色 v0.58

2026-12-18 台北時間。兩頁主清單根目錄預設與一般資料夾同底色。workbench.css 移除兩條根目錄專屬底色規則，沿用既有移入及選取樣式，保留 Results 淡藍底、測項預覽與判定色。未變更 Scope、Repository、匯入、測項來源或正式資料。本機 5000 的 workbench.css 回傳 200，內容與工作區一致。平台程式尚未發佈。

私有設計書依原始 blob 03246f4e4cda61a85f1479f3a2e344434d63fefa 提交 [v0.58](https://github.com/baga0607-cpu/bmcagent-design/commit/3233df78a866a6b8a7266207d6a19c88065a3d59)，回讀 blob b2460592b21d4696cd383a5ebf9734a7caa27d50 與本機 docs/system-design.html 一致。DESIGN.md 已同步。

在 web_ui/tests 使用 Chrome、Playwright、隔離 Flask 與模擬 API，TEMP 和 TMP 指向 bmca-runtime/root-folder-058。第一輪 25 項通過。在兩個既有平台測試補上根目錄與子資料夾底色相同的斷言後，重跑相關兩項皆通過。

```text
node --test --test-concurrency=2 execution_plan_tree.test.cjs dialog_palette.test.cjs plan_batch_update.test.cjs execution_picker.test.cjs
node --test --test-name-pattern="Plan toolbar fits|Execution projects the Plan order" dialog_palette.test.cjs execution_plan_tree.test.cjs
```

接續 [Execution 多任務布局與 DUT Config](2026-12-18-execution-ui-and-dut-config.md)。單一和三個任務的模擬比較在本機 %USERPROFILE%/.codex/visualizations/2026/12/18/01a2880c-9303-79b3-9f15-2a3386fbb1d2/execution-task-placement.html，根目錄預設無藍底。上方任務總表為目前討論起點，布局、單一 Case Report 位置與並行執行仍待確認。

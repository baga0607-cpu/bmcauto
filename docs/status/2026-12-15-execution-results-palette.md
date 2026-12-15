# Execution 篩選選單與統計列配色 v0.48（2026-12-15）

- Execution 亮色模式的測項篩選選單恢復白底、灰藍細框。左側 Task Results 改用淺藍底 `#7398BF`，標題和判定名稱為白字，數字為 15px、字重 600、白底、4px 圓角。PASS 綠、FAIL 紅、C-PASS 褐、Block 黑、NR 灰、Running 藍紫。深色模式的數字底色使用深色表面色。
- 只改 web_ui/static/workbench.css、web_ui/tests/execution_plan_tree.test.cjs 和設計文件。篩選、執行及結果計算維持原規則。統計底色與 Clear selection、Settings 的滑入底色分開設定。
- Chrome 隔離驗證目錄為 `bmca-runtime/palette48-c512`。最終畫面見 Header.png、Bar-1366.png、Execution-1366.png。1366、1920px 的分隔線兩側各為 16px，1024px 各為 10px，668px 各為 7px。另以模擬多位數和 Running 確認窄視窗換行時判定與數字不分開。Execution、Scope、Log 共 15 項測試通過。未操作正式資料庫、DUT 或重啟服務。
- [私有設計書 v0.48](https://github.com/baga0607-cpu/bmcagent-design/commit/44788f56ad18d211648d4ca913c1cf0ed2848e6a) 已提交 main 並回讀確認與本機一致。檔案 SHA 為 `ee12b348088512043fd3b6f12ecc23b311988518`。平台 v0.32 至 v0.48 尚未發佈。

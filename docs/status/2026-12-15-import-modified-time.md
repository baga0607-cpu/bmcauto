# 匯入測項修改時間 v0.43（2026-12-15）

- Import Test Cases 的修改時間靠清單右側對齊，採淡灰藍色（#5F7286）及等寬數字。名稱與時間至少相隔 16px，長名稱可換行，時間保持單行。修改 web_ui/static/dialog_buttons.css、web_ui/tests/dialog_palette.test.cjs 及 DESIGN.md。時間來源和匯入行為不變。
- 隔離環境 bmca-runtime/import43-c512 的 3 項前端測試通過。以 13 筆 RF-01 檢查測項庫與其他 Plan 來源，1366、668、480px 下時間均靠右對齊且無重疊。截圖為 Import-Repository.png、Import-Plan.png、Narrow-Repository.png 與 Narrow-Plan.png。未連 DUT 或重啟服務。
- [設計書 v0.43](https://github.com/baga0607-cpu/bmcagent-design/commit/bf5918b56ffdea252a5c0d9566f0dceac72c2c73) 已提交私有庫 main 並回讀確認與本機一致。檔案 SHA 為 `f4558398a2cd7b7aefc087eee5c2d3c7f36ccb5e`。平台 v0.32 至 v0.43 尚未發佈。

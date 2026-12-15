# Execution 版面調整 v0.40（2026-12-15）

- Execution 主頁標題改用深藏青色，與 Task 選單之間加細直線。時鐘、Total Duration 與耗時同用淡灰藍，靠頁首右側排列。
- 主頁使用灰藍線條資料夾、15px 自動化圖示與 1px 細框、4px 圓角的三態方塊。保留 17px 方塊、32px 寬勾選區和一般單行 28px 列高。預覽列維持淡藍底且無左框線，名稱加粗，編號字重不變。結果標籤、Scope 與 Plan 未改。
- 即時和已存 Log 事件採 13px，時間採 12px 灰藍字，兩欄行高 20px。除首列外每個 Step 上方增加 9px 留白。預覽維持白底無內框線，紅橘提示色與 Final Result 細線不變。
- 修改 web_ui/static/workbench.js、workbench.css、DESIGN.md 及 execution_plan_tree、execution_picker、execution_controls、execution_log_performance 四份前端測試。未修改測項來源或後端。
- 在 bmca-runtime/ex40-c512 隔離工作區驗證。node --check 與 18 項 Node 測試皆通過。以模擬資料檢查 668、1024、1366、1920px 下兩欄的標題和工具列對齊，截圖為 Execution-寬度.png。668px 時右欄較窄，長事件會換成多行。
- Python 的 test_single_case_repository、test_task_api_contract、test_plan_current_state、test_case_log_integration、test_report_preview 共 84 項，83 通過，缺少歷史 17 測項資料庫而跳過 1 項。隔離 SQLite integrity_check 為 ok，foreign_key_check 無異常。未連 DUT 或重啟服務。
- [設計書 v0.40](https://github.com/baga0607-cpu/bmcagent-design/commit/7edd21b44cc16da37806d0b7ce50d169a4a32ac3) 已提交私有庫 main，回讀與本機 docs/system-design.html 一致，檔案 SHA 為 `03bb6b8f01671efa4d8b4a0b8432e574c261effa`。平台 v0.32 至 v0.40 尚未發佈。

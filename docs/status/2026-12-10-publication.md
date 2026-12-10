# 2026-12-10 發佈紀錄

平台程式與當日設計決議整理自正式庫 main 的 `1e29a79`，發佈至 `baga0607-cpu/bmcauto` 的 `main`。

- [平台實作 commit a923be4](https://github.com/baga0607-cpu/bmcauto/commit/a923be4c4b4043f924e562594fb97248e6a39fba)：21 個檔案，包含六個畫面的共用列表樣式、單來源樹匯入與後端複製、頂層錯誤通知、兩個 Scope 與 Execution 主頁挑選式列表、測試及當日交接。
- [私有設計書 v0.13 commit e364bd1](https://github.com/baga0607-cpu/bmcagent-design/commit/e364bd1d13b7935fce67ac7bc36caedf959d49af)：已提交至私有庫 main，含今日各次修訂紀錄。發佈前重新讀取，遠端與本機 system-design.html 的 Git blob SHA 均為 `6c6e193b6f97fc917880f7b85dd3bb619b9b311e`。

## 本次發佈前驗證

在獨立發佈工作目錄，以臨時 Flask／SQLite 及模擬 API 執行；未操作正式測試資料或 DUT。

- import_picker、scope_picker、execution_picker 與 dialog_palette：11 項通過。
- execution_plan_tree：1 項通過。
- test_batch_case_import：8 項通過。
- execution_controls：篩選、單筆／批次 Run、停止、重連、參數、日誌及執行鎖情境通過。
- workbench.js、task_info_drawer.js 語法及 git diff --check 通過。

首輪瀏覽器 API 請求受沙箱本機連線權限阻擋，允許連線後重跑通過；Python 首輪缺少 main_program 模組搜尋路徑，設定 PYTHONPATH 後通過。

較早的 test_single_case_repository.py 有 1 項執行器測試失敗，原因尚未確認，本次未重跑；詳見[匯入交接](2026-12-10-plan-import-picker.md)。上述通過結果限於所列驗證。

執行資料、歷史未提交檔案及私有設計書本機鏡像不包含於平台提交。完整設計書維持在私有文件庫。

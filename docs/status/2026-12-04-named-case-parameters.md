# 單檔 Case 具名參數與 RF-01 手動 Replace

## 2026-12-07 更新

Execution 僅顯示單支 Case 的實測 Duration 與 Task 的 Total Duration。未有實測時間顯示 `--:--:--`。選取、取消或篩選 Case 都不影響實測總和。舊版 Plan 來源仍可讀取。

作者指南和 `testcases/RF-01-v1` 的 13 支交付檔已移除估時欄位。已唯讀核對 Test-FWA6084BMC-004 對應的 13 筆 Repository 來源，每支檔案的 `modify_from` 均對應修改前的 `modified_at`。正式服務尚待重啟。Repository Replace 與 Plan Check Version → Update 由使用者操作。

以獨立 workspace、SQLite 與腳本目錄執行 `python -m unittest test_single_case_repository test_case_history test_rf01_v1_cases`，30 項通過。`node --check workbench.js` 與 Chromium 的 `node --test execution_plan_tree.test.cjs` 通過，涵蓋單支耗時、無耗時和選取後的總和。

## 2026-12-04 交接

2026-12-04（台北）。新版作者入口為 `execute(client, context=None)`，v1 測項透過 `ctx.parameters` 取得 Plan 的設定。參數在 `TEST_CASE.parameters` 以用途命名，`default` 表示作者提供的初始值。執行器保留舊單檔 Case 的呼叫相容性，供尚未採用新版的 Plan 執行。

RF-01-v1 的 13 支交付檔在工作區的 `testcases/RF-01-v1`。各檔保留原始建立時間與修改基底，並附本次英文摘要。平台內附的 `test_assets/redfish` 是另一組實作。

使用者將在 Repository 手動 Replace 並檢視 Activity Log。各 Plan 仍自行決定何時透過 Check Version → Update 採用新版。採用 RF-01-005 時，原先的 `preset` 參數值轉入 `expected_redfish_version`，包含空字串。該 Case 為半自動，設定留白時會在執行中詢問。

隔離驗證使用工作區短 TEMP/TMP、獨立 SQLite 和腳本目錄。以 11 月 30 日發佈副本作為來源基底，13 組建立時間、modify_from、Replace 預覽、寫入與 Case History 摘要全部符合。離線執行涵蓋全部 13 支 v1 Case、RF-01-005 留白詢問與兩個 Plan 各自採用新版。

相關 109 個測試有 108 個通過。RF-01-012 的報告 HTML 測試 `test_checkpoint_letters_follow_declaration_even_when_evidence_arrives_in_reverse` 預期字串 `FAIL 1`，在 11 月 30 日發佈副本以相同斷言重現失敗。這次工作在本機來源完成，正式環境的 Replace 與 Activity Log 操作留待使用者驗證。

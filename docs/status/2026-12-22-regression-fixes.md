# M4 後續完整回歸修正

2026-12-22 · 接續 [M4 驗收](2026-12-22-step-checkpoint-m4.md)。變更範圍為 web_ui/tests 與交接紀錄。沿用私有設計書 v0.66-M4 的平台行為與驗收條件，未改動平台、正式服務、正式資料庫、13 支 RF-01 或既有 Plan 副本。

## 重現與處理

以 bmca-runtime 為下列紀錄路徑起點。修正前以隔離副本重現 M4 的 1 項 Python 失敗、1 項略過及 10 項 Node／Chrome 失敗，見 regress-1222/before.py.log 和 before.js.log。

| 測試 | 原因與驗證 |
|---|---|
| test_manual_task_results.py | 無自訂順序時依名稱排序，Tail 在 Target 前。原測試只設 position。現在先經 reorder API 設定 Target 在前，保留原本跨資料夾插入及多選來源順序斷言。另增自然排序測試，驗證 Tail、a、Target。 |
| case_order_drag.test.cjs（6 項） | 匯入已改為勾選來源。改以 Plan 內 Case、資料夾、混合選取驗證拖放前後、中央、根目錄、搜尋與展開狀態，核對實際 API、順序及選取清除。匯入另由下列 Chrome 情境與 import_picker 驗證。 |
| case_windows.test.cjs | 改用右側 Python Code 預覽與 Parameters 對話框，驗證原始碼字面顯示、參數版本與資料型別、放棄編輯、遲到回應、唯讀鎖及 Repository 切換。既有 dialog_buttons 仍涵蓋浮窗本身。 |
| execution_workspace.test.cjs | 依現行 Task 選單、釘選、日誌與 selection API 驗證同一 Case 在不同 Task 的證據隔離、重新開頁、取消勾選、Task 移除和空狀態。另驗證 SKU、Plan 鎖定、資料夾改名、匯入及移除。 |
| hierarchical_selection.test.cjs | Plan 僅標示直接選取列，Repository 同時標示所含子樹。驗證兩者混合移動、摺疊記憶、SKU 切換與失效後回退。匯入檢查來源不可拖曳、勾選子樹、排除單支、清空、空資料夾及目標位置。 |
| repository_multi_import.test.cjs | 改用隔離 Flask、真實 API 和暫存 SQLite。從工具列匯入含中文的檔案，保證首筆請求進行中無法關閉。中間無效檔案不阻擋後續檔案，再匯入修正檔後核對 3 筆名稱與資料夾。另查替換預覽、刪除選擇及活動紀錄。 |

## 原略過項目

原 test_production_copy_full_startup_is_stable 依賴 verification/baseline-workspace/testcase_meta.db。改名 test_legacy_workspace_full_startup_is_stable。若有原檔，測試只複製到暫存目錄後啟動。缺少時按[舊版驗收紀錄](2026-09-17-plan-folder-current-state-verification.md)重建測試資料，含 2 個 Project、2 個 Plan、2 個 Task、17 支 Case 與 10 筆關聯。移除兩個待補欄位，加入已淘汰的 task_execution_attempts 表，讓啟動遷移實際運作。

本輪使用合成資料。兩次啟動均核對原始 Case ID、Task 關聯、資料夾歸屬、位置、外鍵與舊表移除。未取得歷史原始快照，無法驗證該檔特有的內容或完整舊版結構。沒有新增略過或預期失敗。

## 隔離回歸紀錄

在獨立目錄複製原始碼，排除 workspace、testcase_database 與 *.db，指定暫存工作區及腳本目錄。未連接實體 DUT。以下數字按 M4 的兩組報表設定計算，報表資料準備與定向重跑不重複加總。

| 範圍 | 結果 | 紀錄 |
|---|---|---|
| 原失敗範圍定向驗證 | Python 3/3、Node／Chrome 19/19 | regress-1222/targeted.py.log、targeted.js.log |
| Python unittest discover -v | 529/529 | reg-full-1222/final.log |
| 報表測試資料準備 | 44/44 | reg-ui-1222/reportQA.log |
| 首輪 Node／Chrome | 主輪 86/87，附加 2/2。M4 的 10 項全數通過，另發現對話框顏色量測偶發失敗 | reg-ui-1222/overall.log、extra.log |
| 對話框定向驗證 | 修正後 6/6，並行數 3 | regress-1222/dialogFixed.log |
| 最終 Node／Chrome 主輪 | 87/87，無失敗、取消、略過或待辦 | reg-ui-final-1222/overall.log |
| 最終獨立 HTML 與 C-PASS 預覽 | 2/2，無失敗、取消、略過或待辦 | reg-ui-final-1222/extra.log |
| 最終報表測試資料準備 | 44/44，未另計 | reg-ui-final-1222/reportQA.log |

首輪 dialog_buttons.test.cjs 的 Create 按鈕在一般狀態量到藍色，滑入為綠底白字，顏色反轉檢查因而失敗。原測試在對話框出現後才切換 reducedMotion。未改程式時單獨跑 4 次及並行跑 6 次均通過，無法穩定重現。現在於載入頁面前啟用 reducedMotion，並在取色前等待動畫完成。增加一般狀態白底、深綠字的明確斷言，保留顏色反轉、尺寸、按鍵順序與頁面樣式隔離檢查。

## 重跑方式

- Python 在隔離副本的 web_ui/tests 執行 `python -m unittest discover -v`。
- Node 需可載入 Playwright、Chrome，並以 PYTHON 指向專案虛擬環境。先設定 BMC_REPORT_QA_DIR，在同一測試目錄執行 `python -m unittest test_report_method_table test_report_preview test_report_html test_conditional_pass test_step_m3 test_manual_task_results.ManualResultTest.test_manual_change_preserves_execution_and_logs_endpoint test_workbench_contract.WorkbenchContractTest.test_legacy_records_are_readable_without_importing_their_code`。
- 主輪 BMC_HTML_REPORT_QA 指向上述目錄的 methods-fixture，未設定 BMC_CP_REPORT。用 PowerShell 執行 `node --test --test-concurrency=3 (Get-ChildItem -Name *.test.cjs -Exclude standalone_report.test.cjs)`。
- 附加輪 BMC_HTML_REPORT_QA 指向 html-fixture 且 BMC_CP_REPORT=1，執行 `node --test standalone_report.test.cjs report_preview.test.cjs`。report_preview 在兩種設定各跑一次。

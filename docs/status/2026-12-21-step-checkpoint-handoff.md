# BMCAgent 交接 · Step 與 Checkpoint 的管理權責

2026-12-21，台北時間。平台 v0.62 已在本機 5000 套用。本輪最後一項工作為檢視作者與平台的分工。檢視後尚未修改判定、證據或復原機制。

## 新對話從這裡開始

> 請先讀取這份交接，再接續討論 Step 與 Checkpoint 的管理權責。先以 RF-01-012 的多筆觀察為例，一次討論一項設計決策。先討論，等我確認後再實作。

使用者原本要接著討論第一題，因對話太長先要求交接。**第一題尚未定案。** 建議先釐清作者要明確宣告哪些動作，平台可以自動收尾到什麼程度。用「某個 Step 檢查多個回應，第一筆通過後中斷」說明各方案會保存哪些狀態、由誰決定完成、何時允許續跑。

目前討論方向是作者定義測試目的、流程、分支、適用性、判定標準及證據需求。平台提供連線、通訊工具、狀態管理、記錄、復原及 Final Result 彙整。要保留作者對測試語意的決定權。下列檢視結果與改善方向尚待討論，未授權直接套用。

## 已重現且未修正的風險

| 情境 | 實際觀察 | 程式位置 |
|---|---|---|
| RF-01-012 一個 Checkpoint 有兩筆 Link 觀察 | **同一組回應完整執行為 FAIL，首筆 PASS 後中斷再 Resume 卻為 PASS**。觀察中仍有一筆語法錯誤，第二筆 FAIL 未進入彙整。後端 worker 也回傳 PASS。 | [作者逐筆回報](../../test_assets/redfish/rf_01_012_relative_uri_references.py#L364)、[平台略過已復原的 key](../../web_ui/case_recovery.py#L237)、[還原紀錄](../../web_ui/case_recovery.py#L453) |
| RF-01-001 已保存 HTTP 200 後續跑 | 具名路徑 GET 再次送出，若改回 404，Outcome 為 404，Checkpoint 沿用 200 的 PASS，Final Result 為 Block。與[指南的 GET 重用規則](../case-py-author-guide-v1.md#L308)有落差。 | [具名 GET](../../web_ui/case_recovery.py#L289)、[另一條命令重播路徑](../../web_ui/case_recovery.py#L346) |
| 連線逾時與例外 | RF-01-001 模擬 Timeout，全部 Checkpoint 均未執行，操作卻標記 FAILED，最終 Fail。相同 ValueError 在 Step 內外可分別得到 Fail、Block。需釐清通訊事實、作者判定及平台錯誤的界線。 | [例外處理](../../web_ui/case_recovery.py#L467)、[結果彙整](../../web_ui/case_log.py#L517) |
| 無通訊路徑的 Manual Case | 模擬 worker 在進入 run(ctx) 前仍嘗試登入 Redfish 一次。純人工、匿名或登入本身是測試目的的 Case 都需檢視。 | [連線複檢](../../web_ui/case_recovery.py#L39)、[worker 登入](../../web_ui/case_worker.py#L48) |

**復現第一項**。參考 [RF-01-012 離線測試](../../web_ui/tests/test_rf012_coverage.py#L55) 的 mixed Link syntax 情境。根資源連到 Systems，第一個 Link 為 `</redfish/v1/>; rel=self`，第二個為 `</redfish/v1/>; path=/Systems`。以相同回應跑兩次。第二次只帶入首次到第一個 `link_header_syntax` PASS 為止的 journal，附加 `interruption` 事件，再進入 `run_module`。比對觀察、各筆判定及最終狀態。另一個可重現的 key 是 `uri_reference_form`。

[作者指南](../case-py-author-guide-v1.md#L288)規定同一 key 僅最後一筆使用 `final=True`。目前預設為 True，RF-01-012 逐筆回報未另行指定，平台將首筆視為完成，復原後直接忽略該 key 的新回報。討論時應同時看作者責任及平台能否防止無聲漏判。現有正常續跑測試未涵蓋這種多筆觀察。以上使用記憶體中的模擬通訊和中斷紀錄，未實際斷電或使用實體 DUT。

## Test Log 與證據的檢視結果

- [Redfish GET](../../web_ui/case_recovery.py#L312) 依請求的 `Accept: */*` 推測是封存檔。已模擬 HTTP 404 JSON 回應，Test Log 只留下位元組數。應討論保存策略如何由作者指定。
- [CaseLog.http](../../web_ui/case_log.py#L297) 對部分 URI 和標頭遮罩，模擬 JSON 的 Password 值仍進入本文。[SDK 日誌](../../web_ui/case_client.py#L245) 另有直接輸出路徑。需釐清遮罩與原始回應的處理範圍。
- 靜態檢視發現[本機 IPMI 命令](../../web_ui/case_client.py#L103)執行後直接回傳 stdout、stderr 和 returncode，未自動保存完整對應回應。
- RF-01-003 至 RF-01-013 共 11 支各自有 `_Steps`，含切換步驟、追蹤已回報項目、補列未執行和追蹤 FAIL。討論哪些共用工作能移回平台，同時保留作者對分支、不適用及判定的控制。

## 已完成的功能和決策

- [v0.58 根目錄](2026-12-18-root-folder.md)與 [v0.59 監控列](2026-12-18-execution-monitor.md)。Plan、Execution 根資料夾移除預設藍底。Execution 上方監控目前與釘選的 Task，釘選保存在本機瀏覽器。部分執行仍採整個 Task 最新結果及時間加總。點 C-PASS、FAIL、Block、NR 進清單，再點 Case Name 切換 Task、定位並顯示 Test Log。單一 Case Report 在 Test Log 工具列。
- [v0.60 多任務並行](2026-12-21-parallel-execution.md)。相同 Plan、不同 DUT 可並行，BMC LAN、DUT OS IP、Console Server 與埠互斥。啟動凍結參數和來源，其他 Task 修改不影響本輪。Waiting、Interrupted 即使未釘選也暫時顯示。Task 獨立停止，後端持續執行。Interrupted 保留資源鎖，無自動期限或強制搶占。允許更新驗證欄位，複檢失敗等待 Retry。預設按 Checkpoint 續跑，也可重跑或 Skip current test case 判 Block。未決寫入須先查證。
- [v0.61 預覽修復](2026-12-21-case-entry-preview.md)與 [v0.62 單一入口遷移](2026-12-21-run-ctx.md)。開發期只維護新介面。同步 `run(ctx)` 為唯一入口，整數 `schema_version` 為 1，`test_method` 由 1 連續編號，Step 省略 type 與 records，commands 以 command_id 為鍵，省略 description。平台拒絕仍有 execute 的來源。
- 本機已備份並遷移 13 支 Repository 測項、3 個 Plan 的 39 份副本，53 筆歷史另存備份後重建 13 筆基線，既有結果與人工改判保留。14 筆標記 Case Modified。詳細數量及驗證見 v0.62 紀錄。本機備份 `bmca-runtime/backups/runctx062-20261221-150518-385`。**不要重新執行一次性遷移或重設歷史。**

## 後續順序

1. 先討論 Step 與 Checkpoint 的管理權責，再談完成時機和多筆觀察、例外與逾時、連線時機、證據保存、復原時重用或重新取得資料，以及簡化 `_Steps`。此順序為建議。
2. Result Annotation 及 Activity Log 暫停中。已選左側清單、右側編輯，欄位為 Judgement、Note、Bug ID。人工改判需 Note。所有 Checkpoint 均 PASS 時可人工選擇其他結果。有 C-PASS 且沒有 FAIL 或 Block 時不可升為 PASS。有 FAIL 或 Block 須先修改對應 Checkpoint。保留 Task Activity Log 和 Execution Activity Log 的區分，後者的紀錄粒度尚待討論。
3. 並行上限留到壓力測試。跨 Console 觀察 DUT OS 並用 IOL 操作 BMC 的查證細節、迴圈命令識別及更多工具留待實際案例。動態 Checkpoint 的案例設計由作者考量。Unknown 的人工處理細節留待 Result Annotation。

## 發佈與驗證

- [平台程式 v0.58 至 v0.62](https://github.com/baga0607-cpu/bmcauto/commit/d96f5270f0ed02374ecd91f9bb9a8722841b7df7) 以 `bmcauto/main` 的 `1922382` 為基準。上方各版本交接中「尚未發佈」描述當時狀態。發佈工作樹為 `bmca-runtime/publish-20261207-execution`。日常目錄的 main 追蹤另一個遠端。發佈庫包含作者檔及測試資產，不含正式資料庫、Plan 執行副本、連線資料、備份或私有設計書。
- [私有設計書 v0.62](https://github.com/baga0607-cpu/bmcagent-design/commit/71887a38378a16f59d8cbe331310c99733a97393) 已同步。這次交接只記錄現況和風險。下次實作前依工作區 AGENTS.md 讀取最新相關章節，驗證後以讀取時 SHA 更新設計書。
- 本機遷移前後完整回歸結果見 [v0.62](2026-12-21-run-ctx.md)。原有 Python 4 項、Node 13 項失敗在遷移前均可重現。本次發佈使用另外一組針對性測試，未重跑完整套件。
- 發佈庫額外保留的 `test_rf012_link_syntax.py` 已改用 run_module 並檢查結構化 HTTP 證據，19 項通過。發佈隔離副本 Python 273 項，272 通過、1 略過。SQLite 完整性正常，外鍵錯誤 0。Node 與 Chrome 35 項，34 通過，唯一失敗 `task_status_filter.test.cjs` 的 `listeners.change is not a function` 已在修改前的 `1922382` 單獨重現。workbench.js 及 task_info_drawer.js 語法檢查通過。未連線實體 DUT。
- 測試記錄在 `bmca-runtime/release-20261221-062` 的 py2.log、ui.log、status-before.log。TEMP、TMP、BMC_MAIN_PROGRAM_DIR 及 BMC_WEB_UI_WORKSPACE_DIR 均指向隔離區。初次 Python 驗證有一項固定讀取相對位置的資料庫，已改在隔離副本的 source/web_ui/workspace 初始化後重跑。從 web_ui/tests 執行如下。

```powershell
python -m unittest test_parallel_execution test_single_case_repository test_case_stop test_task_api_contract test_case_log_integration test_rf01_v1_cases test_rf012_link_syntax test_rf011_schema_retrieval test_rf001_json_type_display test_rf01_method_items test_rf01_series_audit test_report_method_table test_report_preview test_case_history test_result_note test_conditional_pass test_case_ordering test_automation_labels test_batch_case_import test_mixed_case_selection test_parameter_completion test_plan_current_state test_report_presentation test_repository_batch_replace test_task_environment test_task_management test_dut_config
node --test --test-concurrency=3 dialog_buttons.test.cjs dialog_palette.test.cjs execution_controls.test.cjs execution_monitor.test.cjs execution_picker.test.cjs execution_plan_tree.test.cjs parallel_execution.test.cjs import_picker.test.cjs plan_batch_update.test.cjs repository_batch_replace.test.cjs scope_picker.test.cjs task_status_filter.test.cjs
```

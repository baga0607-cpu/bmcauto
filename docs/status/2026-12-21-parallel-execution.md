# Execution 多任務並行與中斷復原 v0.60

2026-12-21（台北）。承接 [v0.59 監控列](2026-12-18-execution-monitor.md)。已完成本機程式與隔離驗證，經使用者授權重啟 127.0.0.1:5000 套用 v0.60。平台尚未對外發佈，未操作實體 DUT。

10:56 重啟前確認無執行中任務，備份位於工作區外層 `bmca-runtime/backups/restart-20261221-105615-772`。重啟後 25 張原有資料表指紋一致，只新增 execution_batches 和 execution_events，均為空表。SQLite 完整性正常，外鍵錯誤 0。首頁、新版 workbench.js、managed 標頭與 attention API 正常。任務清單保留 5 個 Plan 和 2 個 Test Task，兩個可執行 Task 的摘要均回傳 200。

## 執行規則

- 同一 Plan 可同時跑多個 Task，各 Task 按本輪勾選順序依次執行。啟動時一次檢查所有 BMC LAN 位址、DUT OS IP、Console Server 加實際 Console 埠。任一同類衝突回傳 409，顯示占用者，無候補佇列。以正規化的設定值比對，未做 DNS 別名推斷。無法解析的自訂接線命令保守占用整台 Console Server。
- 啟動時凍結執行順序、Case Python、metadata 與 parameters。其他 Task 修改共用參數不影響本輪，執行結束後讀取最新版本，保留重測提示。Plan 結構變更仍有執行鎖。
- 監控區保留目前及已釘選的 Task，暫時加入 Waiting 和 Interrupted。Sidebar 徽章只計 Waiting。桌面通知、聲音、重複間隔由使用者在瀏覽器設定。關閉頁面後後端繼續工作，通知需要開啟網頁及相應瀏覽器權限。
- Stop 核對當前 Task 名稱和執行識別。服務重啟後未完成的受管 Task 進入 Interrupted。資源無期限保留，無搶占。只開放驗證相關 Connection 變更。復原時依宣告的路徑檢查連線，失敗維持中斷，等候人工 Retry。
- 預設按已完成的 Checkpoint 續跑。可選重跑目前 Case 或略過並判為 Block。已進入執行的舊式 execute 入口無細部續跑能力。新式 run(ctx) 重新進入原始程式，用已存回應與最終觀察重建狀態。Dynamic Checkpoint 第一次完整列舉後凍結清單，記錄後續異動。
- 命令對應各 Step 的 commands 與 command_id。Step Redfish 寫入確認送出前已落盤，阻擋 SDK 自行重送。結果不明時依政策查證。Unknown 保持中斷，禁止以 Restart 繞過未決寫入。詳見[作者指南第 6 節](../case-py-author-guide-v1.md)。直接呼叫外部程式或原始 SDK 不受此機制保護。

## 入口與啟用

- 主要實作在 web_ui/execution_batch.py、case_recovery.py、case_worker.py、case_process.py、app.py、plan_state.py、models.py、single_case.py、task_environment.py 及 task_management.py。頁面在 static/workbench.js、workbench.css、task_info_drawer.js。
- 使用單一 BMCAgent 服務實例。重啟後重新整理工作台，GET /api/projects 的 X-BMCAgent-Execution 應為 managed。新版工作台以 managed=true 啟動，舊協定保留相容路徑。
- 測試只使用臨時目錄、SQLite、模擬 Redfish、獨立 worker 與本機 Chrome，無外部 DUT 連線。記錄在工作區外層 bmca-runtime/parallel060。

## 驗證

- Python 共 140 項，137 通過、1 項缺歷史 17 Case 資料庫而跳過、2 項既有失敗。以本次修改前的 plan_state.py 重跑 test_manual_task_results 可重現相同兩項，分別為已合併的 HTTP Log 仍預期分欄，以及相對移動的順序預期。未更改這兩項測試。
- 新增 test_parallel_execution 的 7 項再次獨立通過。涵蓋兩個真實 worker 等待與獨立停止、修改共用參數、同時啟動競爭、三種資源、啟動復原程序、動態清單、驗證失敗重試、避免 SDK 重送、未知命令及查證成功。SQLite 完整性與外鍵均檢查通過。
- Chrome 與前端測試共 39 項。整批 38 通過，參數儲存後快速切換頁面遇到逾時。改為同步解除已關閉的參數視窗導覽保護，相關 7 項重跑全數通過，含該項及 parallel_execution.test.cjs 的雙任務回覆、重載、Stop、Retry、Skip 與 Block 統計。
- 測試清單可在 web_ui/tests 使用隔離的 BMC_WEB_UI_WORKSPACE_DIR 與 BMC_MAIN_PROGRAM_DIR 執行。

```text
python -m unittest test_parallel_execution test_case_stop test_single_case_repository test_task_environment test_plan_current_state test_result_note test_manual_task_results test_case_log_integration test_task_api_contract test_plan_batch_update test_conditional_pass
node --test --test-concurrency=3 execution_monitor.test.cjs execution_picker.test.cjs execution_plan_tree.test.cjs execution_controls.test.cjs execution_log_events.test.cjs execution_log_html.test.cjs execution_log_performance.test.cjs scope_picker.test.cjs dialog_palette.test.cjs parallel_execution.test.cjs
```

## 待續

- 並行總數留待主機壓力測試後再決定。Unknown 的人工判定與註記流程留待 Result Annotation。尚未以實機驗證各連線路徑、瀏覽器系統通知、主機斷電或壓力負載。
- 已同步 DESIGN.md、作者指南及 docs/system-design.html。以原始 blob `6ff451d70acd5fd0d4ea3355952c17036a06a7b5` 提交[私有設計書 v0.60](https://github.com/baga0607-cpu/bmcagent-design/commit/d5e9328a8d825b7c6439a6de552b9e0f28a2c971)，回讀確認新 blob `60a59497f37be620ab811e98a4452d15c20c39b8` 與本機相同。

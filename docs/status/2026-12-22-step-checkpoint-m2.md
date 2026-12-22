# Step 與 Checkpoint M2 · P4

2026-12-22 台北時間。承接 [M1](2026-12-22-step-checkpoint-m1.md) 及 [設計決策第 9、13、14 節](2026-12-21-step-checkpoint-design-decisions.md)。本機平台與隔離測試已完成，停在 M2 等候確認。沒有啟動 M3，沒有變更 13 支作者 Case、Repository、Plan 副本與正式資料，沒有重啟 5000 或發佈平台。

[私有設計書 v0.64-M2](https://github.com/baga0607-cpu/bmcagent-design/commit/2ee56b4a4b9f4958b01d8c0e51ea28d33df4651d) 以 main 的 blob `38e2b9dae75d607d35e14805ee322b9d9c398c6c` 為基準，更新執行、復原、資料、API、驗收及修訂紀錄。回讀 blob `3640291893600b5c3f0e511d29d16215bcd14e5a` 與提交內容一致。

## 實作與邊界

- [case_cleanup.py](../../web_ui/case_cleanup.py)、case_steps.py、case_commands.py、case_events.py、case_recovery.py 處理登錄、一般 Step 還原與獨立 Cleanup 共用的讀取、設備與值比對、還原及再次讀取。使用顯式受管 Case。可逆寫入在命令宣告填 cleanup 對應的 key，先以 ctx.register_cleanup 登錄。probe(io, target) 回傳 device_id 和 value，restore(io, target, original) 執行還原。正常 Step 可呼叫 ctx.restore_cleanup(key)。未標示的外部副作用無法靠平台推斷。作者應提供獨立於 IP 的穩定設備識別，使用受管工具及可信的唯讀查證。Python 作者程式本身仍需審查。
- [execution_safety.py](../../web_ui/execution_safety.py)、execution_batch.py、models.py、plan_state.py、task_management.py 負責資源凍結與持有權、結果暫存、逆序還原、處置與保留鎖。resource_locks 與 safety_events 獨立於暫時佇列。重新啟動先換憑證，還原中的 Running 轉 Blocked。舊 worker 終止不明時先要求查證。安全處置完成後才發布正式結果。人工介入後等待 Resume 才執行後續 Case。Waive 後不再執行任何後續 Case，逐項處置完畢才結案，整組鎖保留到獨立釋放。
- app.py、single_case.py、case_worker.py、case_process.py 保留原快照，在原程序結束後才啟動獨立還原程序。每筆清理程序上限 300 秒，逾時轉待處置，資源鎖不逾時。Windows Job 在最後的控制代碼關閉時終止所屬程序。子程序寫入前要等待服務端保存事件。原命令及還原命令結果不明時禁止未查證重送。未受管入口拒絕宣告非唯讀的命令。
- 目前提供後端 API。尚未加入工作台操作、報表呈現或改版作者指南。須依 M3 計畫處理。正式環境仍為 v0.62。

## 受管安全處置介面

查詢或送出 `/api/tasks/{task_id}/execution/safety`。GET 回傳目前或最近一輪的群組、狀態、各項 Cleanup、已知 Failed 或 Error、未決寫入、舊 worker 待查及稽核。POST 採用受信任 WSGI 伺服器提供的 REMOTE_USER 與環境變數 BMC_SAFETY_OPERATORS 逗號分隔名單。未設定時拒絕人工處置，前端自行傳入身分無效。正式部署前需接上受信任的登入來源並配置名單。測試僅在隔離的 Flask 用戶端模擬。

每次帶 run_id、action、reason、evidence。進行中另帶最新 execution_token，每次處置後重新讀取。時間由伺服器保存。人工證據由授權人員負責查實，平台檢查條件及必填欄位。

| action | 條件 |
|---|---|
| verify_stopped | 重新啟動後舊 worker 未知。workers_stopped 和 connections_closed 均為 true |
| resolve_write | Stop 後確定所有未決寫入已查明，settled 為 true，不恢復原測試命令 |
| recheck、retry | 指定最上層 key。前者僅查證該項，後者查證後才可能還原。還原命令未決時只可先查證 |
| manual | 指定 key、verified 為 true，criteria 必須符合作者登錄時的 manual_check。人工確認不產生 C-PASS |
| waive | 指定 key 及 disposition。僅限 Failed、Blocked 或另附 impossible 證明的 Pending |
| release | 僅限已結案的 Held，workers_stopped 與 connections_closed 為 true。disposition 限 verified_safe、isolated、repair、scrapped、replaced、reassigned |
| resume | 處置完成後確認恢復。已結算 Error 的 Case 不再直接續跑 |

waive 和 release 第一次回傳 confirmation。由同一操作員核對內容後再送相同資料並附上 confirmation。變更內容、過期或重複請求均無效。

## 隔離驗證

- [test_execution_safety.py](../../web_ui/tests/test_execution_safety.py) 16 項全部通過。使用真實 SQLite 和本機 Python 子程序，檔案模擬設備。涵蓋正常結清、逆序、失敗後暫停、已知 FAIL、作者錯誤、平台錯誤、Stop、人工確認、二次確認、改 IP、禁止刪除、Console 未知埠、設備換機、未決寫入和還原命令回應不明。另含 worker 強制退出、重啟狀態重建及舊憑證拒絕。
- Python 最後一輪見 `bmca-runtime/m2-debug/verified.log`。共 524 項，519 通過、3 項斷言失敗、1 項錯誤、1 項略過。與 M1 同名未通過項目為 summary 缺 log_text、單一 Log 端點預期、相對移動順序、RF-01-012 報表字串。缺歷史 17 支 Case 資料庫略過 1 項。早期回歸遇到跨交易摘要不一致，已加 SQLite 讀取交易。另加的還原 PATCH 逾時測試發現獨立程序缺路徑初始化欄位，已修正。
- Node 與無頭 Chrome 見 `bmca-runtime/m2-ui-1222/finalui.log` 和 `recheck.log`。86 項中 71 通過、15 失敗。較 M1 多出的 dialog_palette 和 execution_controls 兩個檔案以並行度 1 重跑，23 項全部通過。其餘 13 項與 M1 同名，包括 case_order_drag 六項及 case_windows、execution_workspace、hierarchical_selection、report_methods、report_preview、repository_multi_import、standalone_report。未修改 UI。
- `bmca-runtime/m2-1222/check_upgrade.py` 及 upgrade.log 使用 M1 的隔離 SQLite 副本。注入故障後回滾未留下新表，連續兩次遷移後均只有兩張新增安全表。2 筆 Task、26 筆 Task 測項、39 筆 Case 逐欄不變，三輪 integrity_check 均 ok 且 foreign_key_check 為空。執行中及中斷中的資料另以測試夾具覆蓋。
- 隔離方式與指令參照 M1。未驗實機 DUT、實際斷電、遠端登入整合、實機 SSH 或 Console 差異。等待使用者確認才進入 M3（P5、P6）。勿重跑 v0.62 一次性轉換或清空 Case History。

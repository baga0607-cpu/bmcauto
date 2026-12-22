# Step 與 Checkpoint M1 · P0 至 P3

2026-12-22 台北時間。已完成本機執行核心與隔離驗證。依使用者指示停在 M1，收到確認後才可開始 M2。正式資料維持 v0.62，未重啟 5000、未遷移正式資料、未修改作者檔、Repository 或 Plan 副本，未發佈平台程式。

承接 [v0.62 風險](2026-12-21-step-checkpoint-handoff.md) 與 [已定案的第 1 至 16 節](2026-12-21-step-checkpoint-design-decisions.md)。[私有設計書 v0.63-M1](https://github.com/baga0607-cpu/bmcagent-design/commit/50d8b53ebe28b1f2dd20ae3b03e6ba7fb24e3417) 以讀取時 blob `70b0f02a8361d73d317b27406d7f73372e5c31c7` 更新，回讀 main 的 blob `38e2b9dae75d607d35e14805ee322b9d9c398c6c` 與全文皆一致。版本標示是本次開發里程碑。

## P0 · 基準與重現

工作區下的 `bmca-runtime/m1-1222` 保存日常目錄的隔離副本與紀錄。發佈版本以 `bmca-runtime/publish-20261207-execution` 另複製到 `bmca-runtime/m1-release`，不要將兩邊的測試總數相加。正式庫只做唯讀來源，未以測試庫覆蓋正式庫。

| 離線情境 | 修改前 | 修改後 |
|---|---|---|
| RF-01-012，第一筆 Link PASS 後中斷 | 完整 FAIL，續跑 PASS | 兩者 FAIL。續跑只送尚缺的 Systems GET。原 PASS 與後續 FAIL 各一次 |
| RF-01-001，原 GET 已保存 200，下次會回 404 | 重送 1 次，Block | 重送 0 次，PASS |
| RF-01-001，Timeout | Fail | Block |
| 無路徑 worker | 1 次預先登入 | 0 次 |
| IPMI 僅有程序退出碼 0 | 推算 0x00 | 協定代碼 None |
| Accept 為 */* 且收到 404 JSON | 只見大小 | 保留錯誤本文 |

原始重現輸出為 repro.log。修改後以 after-by-uri.log 為準。最初的 after.log 用依呼叫次數取出的回應清單，少送一次 GET 後會錯把根資源回應交給 Systems。已改用 URI 配對的 repro_by_uri.py，並在版本內測試按 URI 逐一驗證每個中斷位置。

## P1 至 P3 · 實作入口

- [case_steps.py](../../web_ui/case_steps.py) 管理顯式狀態、逐筆判定、Outcome、Record、受阻及結果優先順序。中斷或停止後可從已接受事件重建進度。新版 Checkpoint 必須宣告布林 target_required。程式錯誤與保存故障分開記錄。models.py、plan_state.py、app.py、case_worker.py 保留 Error，不混入 DUT FAIL。NR 延用資料表的 TBD。
- [case_transport.py](../../web_ui/case_transport.py) 與 [case_commands.py](../../web_ui/case_commands.py) 處理 HTTP、IPMI、Shell、SDK 適配、依路徑建立連線、輸出來源、匿名請求、同源逐跳處理、附件與通訊錯誤。顯式測試登入或登出時使用 auth='explicit' 和作者提供的請求，匿名使用 auth='none'。預設受管 HTTP 使用路徑認證。新 Case 的 IPMI、Shell 需宣告命令與復原策略。一般輸出經遮罩，已省略必要資料的回應會停止重播。附件及日誌仍須配合後續結果清理流程管理。
- [case_events.py](../../web_ui/case_events.py) 與 [execution_batch.py](../../web_ui/execution_batch.py) 以受管執行的事件提交及確認機制保存進度。狀態轉換本身就是重建依據。比對快照、資源、事件順序、請求參數及內容，保留原編號與時間。受管流程阻止 Skip、Restart 或 Stop 清除未決寫入。Stop 後保留受影響 Task，禁止恢復測試命令。安全處置介面與獨立資源鎖留給 M2。
- [case_recovery.py](../../web_ui/case_recovery.py)、redfish_route.py 及 single_case.py 暫時銜接尚未改寫的 v0.62 來源。既有具名 Redfish 讀取與遍歷比對事件前綴，修正依 Checkpoint key 略過後續判定的問題。新版作者操作走顯式核心。舊來源的 with、final、ctx.client 等過渡處理應在 P5 完成來源轉換後移除，勿擴充成第二套作者指南。
- 更新與舊行為衝突的測試。無路徑不預先登入，需要模擬被阻塞的登入時由測試主動使用客戶端。Timeout 改驗 Block，作者例外改驗 Error。未決寫入即使使用有效執行憑證也拒絕跳過。

## 隔離驗證

| 測試 | 修改前 | 修改後 |
|---|---|---|
| Python 全套 | 487 項，482 通過，1 略過，4 未通過 | 508 項，503 通過，1 略過，4 未通過 |
| Node 及 Chrome 全套 | 86 項，72 通過，14 未通過 | 86 項，73 通過，13 未通過 |
| M1 專項，含發佈副本額外的 test_rf012_link_syntax | 分開驗證 | 82 項全部通過 |

- baseline.log、verified.log、baselineui.log、finalui.log、acceptance.log。以名稱比對無新增失敗，Node 修改前額外的 Task fields, schedule and drawer command palettes 本次通過。workbench.js、parallel_execution.test.cjs 語法檢查通過。
- Python 既有問題為 summary 未含 log_text、單一 Log 端點舊預期、相對移動順序、RF-01-012 報表統計字串。略過原因為 checkout 未包含舊 17 支測項正式資料庫。Node 既有問題涉及 case_order_drag 六項及 case_windows、execution_workspace、hierarchical_selection、report_methods、report_preview、repository_multi_import、standalone_report。
- 發佈副本原版依 v0.62 交接的針對性清單測試。pub.log 共 273 項，272 通過，1 略過。pubui2.log 35 項，33 通過，2 未通過。recheck.log 單獨重跑 execution_controls 通過，task_status_filter 仍失敗。
- 新增 [test_case_m1.py](../../web_ui/tests/test_case_m1.py) 及 [test_parallel_execution.py](../../web_ui/tests/test_parallel_execution.py) 的 worker、SQLite 案例。涵蓋 RF-01-001、002、012 各事件切點、重複 Target、已保存回應、部分本文、四種復原策略、平台與作者故障、敏感資料、Stop、操作員輸入及跨工具重播。實際 worker 在第一筆 PASS 寫入後退出，查詢進度為 Interrupted，續跑沿用第一筆時間及 ID，收進第二筆 FAIL。
- upgrade.log 以正式 SQLite 的隔離複本測試狀態 CHECK 擴充，先回滾再執行兩次，26 筆 task_testcases 逐欄不變，三次 integrity_check 均 ok，foreign_key_check 均為 0。
- 以模擬傳輸及真實本機子程序、SQLite、無頭 Chrome 驗證。未連線實體 DUT、未實際斷電、未驗證實機帳密輪替或 SSH／Console 設備差異。M1 只提供現有受管 Task 的保護，尚無獨立持久鎖及停止後人工處置流程，切勿在正式設備測試有副作用的命令。

在乾淨隔離副本 web_ui/tests 執行。TEMP 和 TMP 指向隔離 tmp。BMC_WEB_UI_WORKSPACE_DIR、BMC_MAIN_PROGRAM_DIR、PYTHONPATH 分別指向隔離的 web_ui/workspace、main_program、web_ui 與 main_program。PYTHON 指向 BMCAgent/.venv/Scripts/python.exe，NODE_PATH 使用本機 Codex runtime 的 node_modules。作者測項放在隔離副本旁的 testcases/RF-01-v1。全套 Python 執行後才在隔離副本加入發佈庫專有的 test_rf012_link_syntax.py。

```powershell
& $env:PYTHON -m unittest discover -v
& $node --test --test-concurrency=3 (Get-ChildItem -Name *.test.cjs)
& $env:PYTHON -m unittest test_case_m1 test_parallel_execution test_rf012_link_syntax test_rf01_v1_cases test_rf01_method_items test_case_log_integration test_block_migration
```

## 下一步

等待使用者確認 M1。後續 M2 僅處理 P4 的 Cleanup、Resource Lock 及執行安全。M3 處理 P5、P6，M4 處理 P7、P8。不得重跑 v0.62 一次性遷移或重設 Case History。Result Annotation、Execution Activity Log 及並行壓力上限維持分開處理。

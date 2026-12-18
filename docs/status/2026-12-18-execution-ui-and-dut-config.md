# BMCAgent v0.57 交接｜先調整 Execution UI，再修正 DUT Config

2026-12-18，台北時間。**下一輪優先處理 Execution UI。** DUT Config 的採集路徑另開第二階段。下列「預覽」與「待決」尚未寫入平台，不能當成已上線的行為。

## 新對話第一步

從 [Execution 主頁現況](2026-12-16-execution-brand.md) 和本機 `execution-multitask-layouts.html` 開始。用同一個 Task 比較單一任務與三個任務的畫面，檢視頁首、全寬進度列、選定 Task 的測項與執行過程。先確認多任務區放在哪裡，並確認單一 Case 報告的位置。不要從舊交接重新討論 Plan 配色或另做一套 Task 選擇流程。

### 使用者已說明的方向

- 工程師會同時追蹤不同專案的 Test Task。頁首直接選 Task，保留跨專案切換。未來加入權限後，應只可選擇本人負責的 Task，現階段尚未實作權限。
- 單一任務時專注目前測項及 Log。多任務時主要確認其他任務仍在跑，有 FAIL 或異常才切換。背景更新不應搶走目前查看的 Task 或 Case。
- 整體方向選第二種「全寬進度列」。頁首下方以一列呈現一個 Task 的執行情況，下方保留目前 Task 的測項及執行過程。多任務列最終位置仍待確認。
- 頁首版本標籤為 **1BMC/BMConf**。從所選 Task Info 的 `setup.fw_package` 依 `component` 找出 1BMC 與 BMConf，依此順序顯示各自的 `version`。不能依陣列順序，也不能用 DUT Config 的實測版本代替。建議缺值只在該位置顯示「—」。
- 測項工具列順序固定為 **過濾器 → 清除選項 → 執行**。Run 靠近勾選位置，避免移至整頁右上角。保留執行中 Stop、選取數量、過濾後的執行範圍與停用規則。
- 沿用 [v0.50 判定與測項列](2026-12-15-execution-judgement.md) 和 [v0.56 配色](2026-12-16-execution-brand.md)。預覽、勾選、改判互相獨立。保留研華藍、一般按鈕反色、內側焦點框、FAIL／C-PASS／Block 底色和 Log 警示。

### 尚待決定

| 議題 | 預覽與現況 | 下一步 |
|---|---|---|
| 多任務區 | 預覽提供上方任務總表、左側分區、底部背景任務列。使用者尚未明確定案 | 比較 1366 × 768 下的可見測項數、Log 高度、異常辨識與切換距離。可先以上方一列一 Task 為討論起點 |
| 單一 Case Report | 現行 Settings 依序為 Scope、Connection、DUT Config、Report。預覽把 Report 放在右側 Case 標題旁，與 Parameters 並列，Export Log 靠近 Log | 確認是否移出 Settings。Report 對應目前預覽的 Case，DUT Config 對應 Task，兩者不能混用 |
| 同時執行 | 目前 `web_ui/plan_state.py` 的 `current_start` 查全域 `execution_active`，有其他 Task 執行即回傳 409。多任務預覽使用模擬資料 | UI 與真正並行執行分開處理。若需要並行，另查 worker、排程、Plan 鎖、Console 和 DUT 資源互斥、停止與重連。不能只移除啟動檢查 |

### 可接續的預覽與程式

本機預覽在 `%USERPROFILE%/.codex/visualizations/2026/12/15/01a27894-6a48-7b21-9aca-8e1f02b5ca75/`，僅供設計討論。這些檔案未隨平台發佈。預覽早於 DUT Config 的新入口，合併時須保留該入口。

| 預覽檔 | 內容 |
|---|---|
| `execution-layouts.html`、`execution-single-task.html` | 整體布局與單一 Task |
| `execution-case-run.html`、`execution-case-report.html` | 就近執行、單一 Case 的報告 |
| `execution-task-versions.html`、`execution-task-rows.html` | 版本欄位、每個 Task 一列 |
| `execution-multitask-layouts.html` | 最新三種布局比較，優先看這份 |

目前入口為 `web_ui/static/workbench.js` 的 `executionPage`、`executionView`、`taskExecutionContent`、`executionControlsContent`、`syncExecutionPreview` 和 `loadExecutionLog`，樣式在 `web_ui/static/workbench.css`。切換 Task 時注意舊查詢回應、目前 Case、選取範圍、Log 與結果不可串到另一張 Task。建議驗收單任務、多任務、背景 FAIL、版本缺值及亂序、長名稱、快速切換、Stop、鍵盤與窄視窗。

## 第二階段　DUT Config 功能修正

### 目前已交付

- [v0.57 採集與歷史](2026-12-18-dut-config.md) 在 Test Task → Task Info → DUT Config、Execution → Settings → DUT Config 共用 Get DUT Config。同一 Task 有 18 項摘要、明細、來源、台北時間及可回查的歷史。所有連線設定沿用該 Task 已儲存的 Connection。開啟及歷史查詢不觸發設備讀取。
- 目前使用第一個 BMC LAN 讀取 Redfish，Linux 採 SSH 直連 DUT OS。IPMI 有 BMC 位址時先由平台執行 lanplus，失敗再由 DUT OS 執行 lanplus。只有未設定 BMC 位址才走 DUT in-band。現行採集尚未使用 Console Server。上次檢查 Windows PATH 找不到 ipmitool。
- `web_ui/dut_config.py` 管理歷史及寫入衝突，`dut_inventory.py` 整理摘要與明細，`dut_sources.py` 執行採集。API 為 `/api/tasks/<task_id>/dut-config`。測試檔 `web_ui/tests/test_dut_config.py` 屬平台自動化測試。Task 層級紀錄尚未自動綁定每次 Case 或 Report，設計議題 D-01 保留。
- 本機指令對照表在 `bmca-runtime/dut-config-command-routes-v0.57.md`，原始參考在下載目錄的 `fwhw_inventory_BMC_integration.check.md`。原始文件可能含連線範例，勿轉存帳密或硬編碼。

### 問題與待確認提案

部分機種初始禁用網路或開機後沒有 IP。使用者提出 **BMCAgent → SSH → Console Server → telnet 0 <Console Port> → DUT Serial Console → Linux OS**。此路徑不依賴 DUT 網路。採集不應自行啟用介面、申請 DHCP 或改變受測設備的初始狀態。

1. 待確認採 Console 專用，或以 Console 優先、已設定 DUT IP 時 SSH 直連備援。後者是先前建議。DUT IP 不應成為 Console 採集前提。
2. 另行確認是否改為本機 IPMI in-band 優先、LAN 備援。從 DUT 執行 lanplus 仍需要網路。實機需確認可用的 IPMI 介面、權限與工具。
3. 先檢查 [Connection 欄位對應](2026-11-11-connection-groups.md)、`web_ui/task_environment.py`、`web_ui/static/task_info_drawer.js` 和 `main_program/console_helper.py`。沿用 Console Server 與 DUT OS 的帳密、埠及 Prompt，勿為採集新增第二組設定。
4. Console 必須識別轉接成功及真正的 DUT shell，避免讀到 Console Server 本機。處理開機中、已登入、提示字元、回顯、輸出截斷、sudo、逾時和連線釋放。建議占用時不自動搶線，失敗不盲送密碼。保留部分成功警告及全數失敗不新增紀錄的規則。尚未由助理進行實機採集。

## 版本、環境與發佈

- [本輪平台程式 dd58897](https://github.com/baga0607-cpu/bmcauto/commit/dd588979598d015f59cc8efe3a4043a8b2541fdb) 以 `bmcauto/main` 的 `b4911dd` 為基準，整合 v0.51 至 v0.57。此處為最新發佈基準，各階段交接內的「尚未發佈」是當時狀態。
- Plan 延續 [Project、SKU 與既有 Plan 相容性](2026-12-15-plan-sku-workspace.md)、[側欄與標誌](2026-12-16-plan-brand.md)、[單列工具列](2026-12-16-plan-commands.md) 及 [選單與內側焦點框](2026-12-16-plan-pickers-focus.md)。同一 Project 的一個 SKU 至多一份 Plan，舊 Unassigned 保留人工補綁。各 Task 用 Scope 決定測試階段的測項。
- 日常工作區是 `D:/Codex/bmc_auto_test/BMCAgent`。本機服務 [127.0.0.1:5000](http://127.0.0.1:5000/) 於 12 月 18 日 11:38 重啟後已載入 v0.57，原有 24 張表指紋一致，新增 task_dut_captures，兩張 Task 的查詢皆成功。本輪交接未再次重啟或連 DUT。
- 既有發佈目錄 `bmca-runtime/publish-20261207-execution` 使用 `publish/case-pickers-20261210`，發佈至 `bmcauto/main`。日常目錄的 `main` 追蹤另一個遠端，勿直接整批推送。平台庫未包含私有 system-design.html、正式 SQLite、連線資料及本機驗證目錄。
- [私有設計書 v0.57](https://github.com/baga0607-cpu/bmcagent-design/commit/a9046b10c5404a78e1b42e4e24647711a04c11a9) 已同步。下一次改動平台前依 AGENTS.md 重讀最新相關章節，實作驗證後以讀取時 SHA 更新受影響章節與修訂紀錄。本次只交接及發佈已完成的行為。

## 發佈前驗證

2026-12-18 使用專案 .venv、Node、Playwright 及 Chrome，在發佈目錄與其隔離副本執行。隔離根目錄為 `bmca-runtime/release-20261218-057`。TEMP、TMP 及 BMC_MAIN_PROGRAM_DIR 指向隔離區及其中的 scripts。前端的 BMC_WEB_UI_WORKSPACE_DIR 指向隔離區 workspace，Python 指向隔離副本 source/web_ui/workspace，以涵蓋固定讀取 workspace 的測試。PYTHONPATH 包含對應的 web_ui 和 main_program。

- Node 語法檢查全部通過，ui.log 共 46 項通過。py.log 共 232 項，231 通過，1 項因發佈目錄沒有歷史 17 測項資料庫而略過。隔離 SQLite integrity_check 為 ok，foreign_key_check 無異常。
- 此輪未包含舊版 `execution_workspace.test.cjs`，其 logs API 模擬缺漏、過去重現方式及其他限制見 [v0.57 驗證紀錄](2026-12-18-dut-config.md)。未將隔離測試當作實機驗證。

```text
node --check ../static/workbench.js
node --check ../static/task_info_drawer.js
node --check ../static/execution_log_html.js
node --test --test-concurrency=3 dialog_palette.test.cjs dialog_buttons.test.cjs plan_batch_update.test.cjs import_picker.test.cjs scope_picker.test.cjs execution_picker.test.cjs execution_plan_tree.test.cjs execution_controls.test.cjs repository_batch_replace.test.cjs task_management_list.test.cjs keyword_search.test.cjs execution_log_html.test.cjs result_note.test.cjs execution_log_events.test.cjs execution_log_performance.test.cjs
python -m unittest test_dut_config test_task_environment test_task_api_contract test_task_soft_delete test_task_reference_package test_task_types test_plan_history test_project_information test_single_case_repository test_plan_case_note test_project_import test_case_ordering test_mixed_case_selection test_plan_batch_update test_plan_current_state test_task_management test_task_schedule test_task_status test_repository_tree test_task_actual_dates test_task_owner test_task_day_counts test_task_owner_history
```

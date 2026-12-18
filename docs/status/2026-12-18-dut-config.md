# DUT Config 採集與歷史 v0.57

## 後續重啟

2026-12-18 11:38 台北時間，依使用者要求以 bmca-runtime/launch.ps1 -NoBrowser -Action Restart -Mode Local 重啟 http://127.0.0.1:5000/。當時沒有執行中的 Task。啟動器因新增 task_dut_captures 回報資料表異動。唯讀比對 bmca-runtime/backups/restart-20261218-113805-991 的備份指紋，原有 24 張表全部一致，新增表為空。SQLite integrity_check 為 ok，外鍵無錯。線上 workbench.js、task_info_drawer.js 及 task_info_drawer.css 均與工作區一致，兩筆現有 Task 的 DUT Config GET 均回傳 200。未觸發採集或連線 DUT。

## 重啟前的實作紀錄

2026-12-18，台北時間。接續 [Execution v0.56](2026-12-16-execution-brand.md)。多任務布局討論暫停。本次沒有變更測項、正式資料庫、執行流程或服務，沒有接觸實際 DUT，沒有發佈平台程式。

## 功能

- Test Task → DUT Config 與 Execution → Settings → DUT Config 共用畫面、Get DUT Config 及同一 Task 歷史。只有按鈕會觸發設備讀取。頁面顯示台北時間、目標、資料來源、18 項摘要及可展開的明細。缺值顯示 N/A。Test Site 標明預設值，KCS 沒有實測版本就不填入範例版本。
- 依使用者提供的 fwhw_inventory_BMC_integration.check.md 整合。web_ui/dut_config.py 管理同一 Task 的歷史和寫入衝突，dut_sources.py 從 Task Connection 讀取第一個 BMC LAN、DUT OS SSH 和 IPMI，dut_inventory.py 組表。tests/test_dut_config.py 屬於平台 unittest 回歸測試，不是 DUT 測項。
- 新表 task_dut_captures 由既有啟動流程建立。取得部分資料會保存並提示，全部失敗不新增。採集前釋放 SQLite 寫入鎖，完成時重查 Connection、最新紀錄、Task 及 Plan 執行鎖。既有 Case、Report 和 FW Package 不回填。D-01 待討論是否按 Case 或執行批次綁定及提示重測。
- 設計書以 blob d6829b0de8d5b15111c6fa4bb014e3dc4267daaa 更新 [v0.57](https://github.com/baga0607-cpu/bmcagent-design/commit/a9046b10c5404a78e1b42e4e24647711a04c11a9)，回讀 03246f4e4cda61a85f1479f3a2e344434d63fefa 與 docs/system-design.html 一致。DESIGN.md 已同步。

## 驗證

於 web_ui/tests 使用專案 .venv Python 與內建 Node、Playwright、Chrome。TEMP、TMP 指向 D:/Codex/bmc_auto_test/bmca-runtime/dut-057-check，BMC_WEB_UI_WORKSPACE_DIR 與 BMC_MAIN_PROGRAM_DIR 分別指向其 workspace、scripts，PYTHONPATH 包含 web_ui 與 main_program。瀏覽器案例另起隔離 Flask 和 SQLite。採集以模擬設備驗證。

```text
python -m unittest test_dut_config test_task_environment test_task_api_contract test_task_soft_delete test_task_reference_package
node --check ../static/task_info_drawer.js
node --check ../static/workbench.js
node --test --test-concurrency=3 dialog_palette.test.cjs execution_controls.test.cjs execution_picker.test.cjs execution_plan_tree.test.cjs scope_picker.test.cjs task_management_list.test.cjs
```

- py.log 42 項通過，ui-final.log 27 項通過。SQLite integrity_check 為 ok，foreign_key_check 無異常，已確認 Task 外鍵。隔離截圖見 dut.png。
- 初跑 ui.log 的 Plan／Repository 分割比例測試單跑及整組重跑均通過。另跑舊版 execution_workspace.test.cjs 在第 44 行缺少 /api/tasks/a/testcases/shared-case/logs 模擬而失敗。移除本次 workbench.js 的兩行新增內容後以副本重現，見 legacy.log。未更動這支舊測試。
- 本機 PATH 無 ipmitool。設定 BMC 時先試本機 lanplus，再由 DUT OS 嘗試 lanplus。無 BMC 位址才走 DUT in-band。SSH 沿用平台接受未知主機金鑰的方式，部署時宜預先核對主機金鑰。非 root 的特權指令需可用 sudo。PPIN 只讀取 sysfs，不載入核心模組。缺少裝置工具、權限或設備輸出格式不同可能造成缺項。
- 下一步於適當時機重啟 BMCAgent 載入新 API 和資料表。取得實機操作授權後對照實際 HPM、FRU、Redfish、記憶體及磁碟輸出，確認序號、型號及數量。

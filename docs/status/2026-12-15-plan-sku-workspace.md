# Plan v0.51 工作區與舊資料相容性

2026-12-15，台北時間。接續 [Plan 設計決議](2026-12-15-plan-design-decisions.md)。已在日常 BMCAgent 工作目錄實作，未發佈平台、重啟 5000 服務或操作 DUT。正式資料只讀，未寫入或自動遷移。未修改任何測項來源。

## 實作前盤點

依 Start-BMC.cmd 確認日常服務使用 web_ui/workspace/testcase_meta.db 及 main_program。以 SQLite mode=ro 讀取。6 個 Project 共 5 個 SKU、7 份 Plan、39 個測項、2 張 Task、26 筆 TaskTestCase。相同的活頁簿欄位 ID 可在不同專案重用，應以同一個 Project 內的 SKU ID 檢查占用。

| Project | 已關聯的 Plan | 無 Plan 的 SKU | 未綁定的舊 Plan |
| --- | --- | --- | --- |
| FWA-6084 | FWA-6084_BMC、FWA-6084_GPU | FWA-6084 HWM | — |
| FWA-3051 | FWA-3051 | Cohesity | — |
| FWA-AHP3051 | — | — | FWA-AHP3051，13 個測項、1 張 Task |
| SKY-722V4 | — | — | SKY-722V4 |
| FWA-5084 | — | — | FWA-5084 |
| 1111 | — | — | 1111 |

三筆關聯都有效，沒有同專案重複占用。後四個專案都未儲存 SKU，不推測對應關係。新版保留 Unassigned 入口。日後確認產品設定後，可在 Project 建立 SKU，再用 Edit Plan 補綁。不要為了補綁另建 Plan。

## 變更與相容性

- 沿用 ProjectInformation 與 PlanSKU，資料表結構不變，取消依名稱推測關聯。GET /api/projects 附 skus 與 plan.sku_id。POST /api/create_plan 需傳入同專案已儲存的 sku_id，舊呼叫端缺少此欄位會收到 400。編輯可單獨改名。PATCH /api/plans/{id}/settings 支援 expected_sku_id。交易以 BEGIN IMMEDIATE 序列化。重複占用、原關聯過期、移除使用中的 SKU 或遇執行鎖會拒絕異動。
- 更正 SKU 須確認，保留原 Plan ID，Test Task 跟隨目前關聯。原 Task 名稱與名稱預約、獨立規劃工作、Scope、測項、參數和歷史結果保留，Plan 歷程記錄 SKU 變更。各階段共用 Plan，以 Task Scope 區分測試範圍。
- 獨立 Plan 頁首採無框 Project、SKU 與 Plan 名稱，含建立、編輯與歷程。搜尋旁為 Import Case，七個圖文命令依欄寬分行。測項列 28px，後綴 10px，橘色更新圖示。右側預覽以頁籤切換步驟及程式碼，只有測項宣告參數時才顯示 Parameters。
- 程式在 web_ui/app.py、task_management.py、project_information.py 及 static 下的 index.html、workbench.js、workbench.css。私有庫 main 的 system-design.html 實作前讀取 SHA 為 659facfa841e2fb3645d7827c4fe6ad6a282fe15。驗證後以原 SHA 提交 [設計書 v0.51](https://github.com/baga0607-cpu/bmcagent-design/commit/c333b9de2ca2aa665f7f5a595e1370c0b225d83a)，回讀 blob e52ddda752e7892cc52f4253ffaac01a87d1a568 與本機 docs/system-design.html 相同。同步更新 DESIGN.md。

## 隔離驗證

在 BMCAgent/web_ui/tests 執行，使用 BMCAgent/.venv 的 Python、Node、Playwright、Chrome 及臨時 Flask。TEMP、TMP 設為工作區 bmca-runtime/plan-051-check，BMC_WEB_UI_WORKSPACE_DIR 與 BMC_MAIN_PROGRAM_DIR 指向其下 workspace 和 scripts。PYTHONPATH 包含 main_program。瀏覽器各測試另建臨時工作目錄。

```text
python -m unittest test_task_types test_plan_history test_project_information test_single_case_repository test_plan_case_note test_project_import test_case_ordering test_mixed_case_selection test_plan_batch_update test_plan_current_state test_task_management test_task_schedule test_task_status test_task_soft_delete test_task_environment test_repository_tree test_task_actual_dates test_task_owner test_task_day_counts test_task_owner_history test_task_reference_package
node --check ../static/workbench.js
node --test --test-concurrency=3 dialog_palette.test.cjs dialog_buttons.test.cjs plan_batch_update.test.cjs import_picker.test.cjs scope_picker.test.cjs execution_picker.test.cjs execution_plan_tree.test.cjs execution_controls.test.cjs repository_batch_replace.test.cjs task_management_list.test.cjs keyword_search.test.cjs
node --test --test-name-pattern="Plan remembers" dialog_palette.test.cjs
```

- py2.log 共 204 項，203 通過，1 項缺歷史 17 測項資料庫而略過。含同時建立、跨專案相同 SKU ID、重複與過期異動回滾、刪除保護、鎖定、歷程與 Task 相容性。
- ui4.log 共 28 項全數通過。涵蓋建第一份 Plan、換綁與取消、可選 SKU、預覽、匯入、批次更新、Repository、Scope 與 Execution。另將資料夾狀態測試擴充為拖曳測項、Enter 收折、切換 SKU、重整及展開，單獨重跑通過，見 drag.log。已檢查 JS 與測試檔語法。
- 額外執行 node --test hierarchical_selection.test.cjs 失敗。此舊模擬測試在 v0.50 即未模擬 /api/tasks/options，新版也缺測項 definition 回應，仍假設有 Plan 頁籤、勾選框及父子連動。未將這支計入上述 28 項，也未更改舊測試。新版以真實隔離服務驗證單列選取、Ctrl、Shift、拖曳、資料夾及匯入選取。
- SQLite backup 建立暫時副本並複製測項腳本，確定 app.DB_PATH 指向副本。核對 projects、project_plans、plan_skus、project_information、tasks、task_testcases、testcases、plan_history、task_name_reservations、plan_folders 各表依 rowid 計算的 SHA-256。啟動及讀取後十表完全一致。分別用測試用戶端及 Chrome 在副本建立同名 SKU，確認不會自動配對。由 Unassigned 補綁 FWA-AHP3051，確認提示 1 張 Task，重整仍保留同一 ID 和 13 個測項。只有規格、SKU 關聯及歷程改變，歷程新增一筆。SQLite integrity_check 為 ok，foreign_key_check 無異常。
- 範例畫面位於工作區 bmca-runtime/plan-051-check/plan-1366.png、plan-800.png、plan-1024.png、plan-1920.png、plan-empty.png。以示例專案執行，未載入正式 DUT。

## 後續

平台仍為本機變更。若發佈，前後端需同步更新，並確認外部建 Plan 呼叫端已提供 sku_id。四份未綁定的舊 Plan 維持原狀，待產品資料確認後再逐一補綁。

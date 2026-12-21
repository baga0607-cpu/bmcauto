# 單檔測項入口與預覽修復 v0.61

## 開發期的世代選擇

使用者希望正式發佈前優先採用單一新世代設計，保持程式簡潔。若發現新舊介面並存，先評估受影響的測項、資料及遷移成本，優先提出全面切換與淘汰舊路徑的方案。正式發佈後有介面異動再評估向下相容。本次未決定刪除任何測項或歷史資料。

## 原因與修正

v0.60 加入的驗證器只要看到 run(ctx) 就要求它為唯一入口，與實際執行器使用 execute 的規則不一致。Repository 清單及 Plan definition 回傳 HTTP 400，Plan 摘要也失去 automation。修正前讀取正式資料確認 13 個 Repository 測項及 26 個 Plan 副本同時定義兩個函式，另有 13 個 Plan 副本只定義 execute。

在 case_recovery.py、execution_batch.py、single_case.py 判斷實際入口。有 execute 時由它提供既有執行環境，只以 run(ctx) 為入口的測項才走原生 Checkpoint 續跑。修復未增加新的執行轉接層。後續若統一為 run(ctx)，應先核對 case_v1_context 的 Redfish 重新導向、觀察與報告介面，核對全部 Repository 與各 Plan 副本的獨立變更，驗證後再移除舊入口。

## 驗證及部署

- 在隔離環境 bmca-runtime/annotation-preview-fix 先重現兩種 execute 簽名回傳相同 400，再以相同測試確認匯入、預覽、圖示資料、快照及模擬執行通過。執行 python -m unittest test_parallel_execution test_single_case_repository test_case_stop test_task_api_contract 共 57 項通過。Chrome 隔離測試 3 項通過，涵蓋圖示、參數及並行工作。
- 13:48 確認無執行中任務後，備份至 bmca-runtime/backups/restart-20261221-134835-758 並重啟本機 5000。27 張資料表指紋一致，完整性正常，外鍵錯誤 0。未修改測項檔案，未執行實體 DUT。
- 正式服務唯讀驗證 39 個 Plan definition 都有 automation、test_method 與 source。Chrome 在三個 Plan 各驗證一個測項的 Test Step 與 Python Code，三個 Plan 與 Repository 皆各顯示 13 個自動化圖示。
- [設計書 v0.61](https://github.com/baga0607-cpu/bmcagent-design/commit/ed750547caca50a9fcab7b13a290ae6cd740bd83) 已同步並回讀確認，blob 為 3d51b51819b05b4548af78fa25ad36c868fa24c5。專案程式未對外發佈。

## 接續討論

Result Annotation 及 Activity Log 設計討論暫停。已定案 Judgement、Note、Bug ID，左側清單右側編輯。人工改判需 Note，有 FAIL 或 Block 的 Checkpoint 時鎖定 Final Result。區分 Task Activity Log 與 Execution Activity Log，後者的紀錄粒度尚待討論。

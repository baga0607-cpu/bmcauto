# Plan Import Case 勾選複製（2026-12-10）

## 頂層跳出提示與使用中服務修復

錯誤改回短暫 toast，採 manual popover 放在瀏覽器 top layer，附掛於目前 modal 以保留可見性及互動性。錯誤 12 秒、一般訊息 5 秒後移除。取消 Import 或切換來源時不留下內嵌提示。

已查明使用中的 5000 服務仍載入舊版 Python。新版前端送出 kind=picked，舊服務回覆 Choose a case or folder source。以空選取請求重現，與使用者有無勾選無關。確認無執行中 Task 後，使用既有 launch.ps1 -NoBrowser -Action Restart -Mode Local 備份並重啟。

備份為 bmca-runtime/backups/restart-20261210-163532-358。24 張資料表前後一致，integrity=ok、foreign_key_errors=0、changed_tables=[]。重啟後不存在的選取 ID 回覆 RepositoryCase not found，確認已通過新版格式驗證，且服務提供 showPopover 前端程式。

Chrome import_picker.test.cjs 通過，包含 top layer 可見及實際命中檢查、載入失敗、切換失敗、匯入重試與真實隔離資料複製。test_batch_case_import.py 共 8 項通過。正式資料僅使用必定拒絕的空選取／不存在 ID 請求驗證協定，完整複製驗證於隔離資料庫執行。

[設計書 v0.11 commit](https://github.com/baga0607-cpu/bmcagent-design/commit/e86b8957db8bfa780dfc642f718a189710f6e655)。

## 底層 Plan 與提示位置修正

開啟 Import 原先重繪 Plan 並將元素 ID 改為 background 前綴，造成依 ID 套用的樣式失效。現改為在既有工作區附加原生 dialog，切換來源僅更新 dialog，取消直接移除 dialog。原 Plan 元素、預覽、選取及捲動位置得以保留。

Import 開啟時的通知顯示於 dialog 內。首次來源載入、切換來源及匯入失敗均顯示可見提示，失敗保留選取以供重試。複製完成後刷新失敗會說明已完成並停用再次匯入。

Chrome import_picker.test.cjs 已重現舊版 Plan DOM 被替換，修正後驗證 DOM 與內容保留、取消、三類模擬錯誤及重試成功。dialog_palette.test.cjs 的 Plan source import 與 name-only updates 兩項通過，涵蓋版本衝突及樣式。[設計書 v0.10 commit](https://github.com/baga0607-cpu/bmcagent-design/commit/120e0fcb3b9f01f583f5ecb7907fdc0cabfa38e1)。

## 列區段事件修訂

資料夾列以完整列高分成三區段。方塊區切換選取；方塊右側至資料夾圖示前（縮排與展開箭頭）控制展開收折；資料夾圖示起到列末端空白切換選取。所有區段的上下留白都能操作。測項列全寬、全高切換選取。

已重現舊版文字上下空白點擊無反應。修正後 Chrome import_picker.test.cjs 通過，逐像素檢查測項垂直邊界，並檢查資料夾三區段的上、中、下位置、重複切換、原生方塊操作及收折不改變勾選。[設計書 v0.9 commit](https://github.com/baga0607-cpu/bmcagent-design/commit/dfa0e6eacd2d2131d528ea3f72bcea400847b288)。

Plan 先選取一個目的資料夾，再開啟單一來源樹。來源可切換 Repository 或其他 Plan。頁尾 Import 在左、Cancel 在右，使用既定綠色與藏青色膠囊。

每列依序為方塊、縮排、展開圖示、項目圖示與名稱。縮排及箭頭控制收折，方塊與名稱控制勾選。資料夾勾選連動後代，取消個別測項仍保留資料夾本身的勾選。Selected Folders / Cases 即時更新。列底色僅回應 hover 或鍵盤焦點，勾選只以方塊表示。

只複製明確勾選的資料夾與測項。Redfish 與 A 勾選、B 取消時建立 Redfish → A。跨分枝只勾 A、B 時，直接複製 A、B。依來源順序插入目的資料夾頂端，同名資料夾僅在同分枝同層合併。版本衝突沿用 Keep / Overwrite / Skip / Cancel。

## 驗證

- 隔離資料庫的 test_batch_case_import.py 共 8 項通過，涵蓋保留結構、跨分枝攤平、來源排序、頂端插入、同層合併、其他 Plan 來源、舊版匯入、鎖定與交易回復。
- Chrome import_picker.test.cjs 通過，驗證勾選計數、部分取消、縮排與箭頭收折、鍵盤展開、hover 與選取底色及實際複製結果。
- Chrome dialog_palette.test.cjs 共 8 項通過，含列表格式、匯入衝突、按鈕樣式及頁面樣式隔離。
- test_single_case_repository.py 為 21 項通過、1 項失敗。test_task_runner_ignores_submitted_steps_and_settings 的執行器呼叫紀錄為空，預期為 /redfish/v1/。本次尚未確認該失敗原因。

私有設計書已以讀取時的 SHA 更新至 v0.8，包含修訂紀錄。[文件 commit](https://github.com/baga0607-cpu/bmcagent-design/commit/312325454251ba820869fa691053b26619084618)。

平台修改位於本機工作區，未在本次提交或部署。視窗寬度採 900px 上限及 90vw，為配合單一來源樹所做的實作選擇。

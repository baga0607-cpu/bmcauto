# Execution 的 Case 列表與 Log 預覽

左欄顯示 Task 範圍內的 Case，右欄顯示目前檢視的 Case 名稱與 Test log。列表沿用 Plan 排序、展開收合與執行選取規則。Settings 選單中的 Report 以右欄的 Case 為準，多選時仍只開啟一份報告。

2026-12-08 更新：Execution 的 Case 列以整列底色表示選取，移除預覽 Case 左側的 3px 粗線。隔離 Chrome 的 `execution_plan_tree.test.cjs` 已驗證深色與淺色主題的選取樣式。

左側測項工具列在篩選選單後依序顯示 Clear、Run、Settings。執行中 Run 切換為 Stop。Settings 按鈕下方的選單依序提供 Parameters、Scope、Connection、Report，按 Esc 或點選外部可關閉。隔離 Chrome 的 `execution_controls.test.cjs`、`execution_plan_tree.test.cjs` 與 `report_preview.test.cjs` 已驗證選單操作、報告關閉後的焦點及 1024、1440、1920px 視窗的選單定位。

右側 Test Log 標題列恢復上下 8px、左右 12px 的留白。左側 Execution 工具列加上 1px 外框，底邊與測項清單共用一條線。兩側共用列高，標題或說明換行時一起增高。以唯讀 Chrome 檢視 Test-FWA6084BMC-004 時，1440 與 1920px 視窗的兩側頂端列均約 57px，1024px 視窗約 91px。已核對外框四邊與分隔線，並通過 `execution_plan_tree.test.cjs` 版面與操作回歸測試。

Task 執行時，右欄自動跟隨正在執行的 Case。即使該 Case 被篩選或收在資料夾裡，仍可在右欄看到其 Log。執行停止或全部完成後，右欄優先回到執行前檢視且仍選取的可見 Case，其次為列表中第一個可見的已選 Case。閒置時也可以用鍵盤聚焦其他 Case 查看 Log。自動切換預覽不會寫入 Task 選取。已在模擬 Task 驗證批次換項、執行中點選其他列、篩選、重新連線、停止及正常完成。

Settings 裡的 Parameters 開啟目前預覽 Case 的 Plan 參數。當前 Case 為全自動、尚未指定預覽 Case，或測試執行中時，按鈕會停用。

Parameters 移走後，列表原先預留的 88px 已分配給 Log 預覽。在 Test-FWA6084BMC-004 的 1440px 視窗實測，預覽寬度由 649px 增至 737px，1024px 視窗為 404px。

Case 列表有名稱、Duration 與 Judgement 三欄。單選與多選都從工具列按 Run 開始。執行中同一位置會顯示 Stop，按下後會停止目前執行並取消待執行的 Case。已用 execution_controls.test.cjs 和 execution_plan_tree.test.cjs 在模擬 Task 驗證工具列操作、停止佇列與資料夾選取。

兩個面板可各自捲動。執行中的 Log 顯示最新輸出，需要操作員回覆時可直接在該 Case 的預覽區輸入。執行中與結束後都預覽最近 100 筆事件。完整紀錄可由右欄匯出 HTML，再以 Previous 和 Next 分頁閱讀。

12 月 7 日曾在 1440 × 900 視窗以唯讀方式驗證 Test-FWA6084BMC-004 的 13 支 RF-01。Case 名稱末端到 Duration 的平均距離從 207.7px 縮至 103.6px，Duration 到 Judgement 從 48.6px 縮至 24.6px。當時的分段預覽將 RF-01-009 的 Log 分為 73 段，已驗證往前翻閱、返回最新一段及開啟對應報告。驗證前後 Task 的執行選取相同。

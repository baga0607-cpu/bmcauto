# Execution 的 Case 列表與 Log 預覽

左欄顯示 Task 範圍內的 Case，右欄顯示目前檢視的 Case 名稱與 Test log。列表沿用 Plan 排序、展開收合與執行選取規則。工具列上的 Report Preview 以右欄的 Case 為準，多選時仍只開啟一份報告。

Task 執行時，右欄自動跟隨正在執行的 Case。即使該 Case 被篩選或收在資料夾裡，仍可在右欄看到其 Log。執行停止或全部完成後，右欄優先回到執行前檢視且仍選取的可見 Case，其次為列表中第一個可見的已選 Case。閒置時也可以用鍵盤聚焦其他 Case 查看 Log。自動切換預覽不會寫入 Task 選取。已在模擬 Task 驗證批次換項、執行中點選其他列、篩選、重新連線、停止及正常完成。

Parameters 位於工具列的 Report Preview 旁，開啟目前預覽 Case 的 Plan 參數。當前 Case 為全自動、尚未指定預覽 Case，或測試執行中時，按鈕會停用。

Parameters 移走後，列表原先預留的 88px 已分配給 Log 預覽。在 Test-FWA6084BMC-004 的 1440px 視窗實測，預覽寬度由 649px 增至 737px，1024px 視窗為 404px。

Case 列表有名稱、Duration 與 Judgement 三欄。單選與多選都從工具列按 Run Selected Cases 開始。執行中同一位置會顯示 Stop Execution，按下後會停止目前執行並取消待執行的 Case。已用 execution_controls.test.cjs 和 execution_plan_tree.test.cjs 在模擬 Task 驗證工具列操作、停止佇列與資料夾選取。

兩個面板可各自捲動。執行中的 Log 顯示最新輸出，需要操作員回覆時可直接在該 Case 的預覽區輸入。已儲存的長 Log 預設開啟最後一段，可用 Previous 和 Next 分段閱讀，也可從右欄匯出完整紀錄。

在 1440 × 900 視窗以唯讀方式驗證 Test-FWA6084BMC-004 的 13 支 RF-01。Case 名稱末端到 Duration 的平均距離從 207.7px 縮至 103.6px，Duration 到 Judgement 從 48.6px 縮至 24.6px。RF-01-009 的 Log 共 73 段，已驗證往前翻閱、返回最新一段及開啟對應報告。驗證前後 Task 的執行選取相同。

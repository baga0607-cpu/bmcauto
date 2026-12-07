# Execution 操作與 Judgement

工具列提供 Clear Selection 與 Run Selected Cases。執行單支 Case 時，點選該列後使用工具列執行。原有資料夾選取、Ctrl 多選、Shift 範圍選取繼續適用。工具列的 Stop Execution 會停止目前執行並取消待執行的 Case。

Case 列上的 Judgement 採膠囊按鈕。明暗主題下，NR 與 Block 共用淺灰底黑字，PASS 為淡綠底深綠字，FAIL 為淡紅底深紅字，C-PASS 為淡黃底褐字。Running 沿用既有狀態配色。點按可開啟 Result Annotation。

以 Chrome 執行 `web_ui/tests/execution_plan_tree.test.cjs`，檢查明暗主題的按鈕外形、顏色、樹狀列表與選取。正式服務靜態資源已生效，唯讀檢查 Test-FWA6084BMC-004 的 13 列，顯示 10 個 PASS、2 個 C-PASS 與 1 個 FAIL。驗證時沒有啟動測試或送出寫入請求。

`execution_controls.test.cjs` 與 `execution_log_performance.test.cjs` 以模擬 API 驗證工具列執行、停止及 Log 操作。調整視窗大小時的既有 JavaScript 作用域錯誤也已修正，1440 與 1920 寬度的明暗主題測試均通過。

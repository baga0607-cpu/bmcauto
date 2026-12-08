# Execution 即時事件與 Test log 匯出

Case 執行時，右側預覽會跟隨該 Case，以時間與事件摘要兩欄顯示最近 100 筆事件。時間欄寬 76px，其餘寬度供摘要使用。HTTP 摘要顯示方法、URI 與狀態碼。Checkpoint 與最終結果顯示紀錄中的判定。時間取自原紀錄，沒有獨立時間戳的事件顯示「—」。批次結束或停止後，右欄從選取 Case 的完整已存紀錄擷取最近 100 筆事件，沿用相同的兩欄版面。切換 Case 會更新摘要與匯出目標。

新執行的 Outcome 以結算該步驟時的時間戳寫入文字紀錄。開始與結尾 Header、一般 Section 和 Current execution details 均顯示各自的台北時間。平台將開始、結尾和執行摘要的同一段文字送到即時串流。舊版文字紀錄若未記錄事件時間，預覽及匯出顯示「—」，包括讀取舊式分檔時才組合的 Retained HTTP / protocol evidence 標題。

右欄以 Case 名稱為主標，下一列為 Test Log 與最近 100 筆事件的說明。執行中與結束後的預覽均採 12px 等寬字與 19px 行高。HTTP 摘要例如 `#7 GET /redfish/v1/JsonSchemas → 200`。與 Task BMC 同協定、主機和連接埠的 URL 只顯示路徑、查詢字串和片段。跨來源請求保留來源。連線設定無法取得，或已存結果標記 Connection Modified 時，預覽保留紀錄中的目標。列表中的 Judgement 膠囊為 68 × 20px，使用 11px 半粗體。

Export 直接下載可離線開啟的 HTML，以 Time、Type、Message 三欄顯示事件。執行中匯出的是按下按鈕當時已收到的紀錄。執行結束後匯出的是該 Case 的完整已存紀錄。HTML 的主標題為 Case 名稱，工具列依序提供上一頁、目前頁碼輸入與總頁數、下一頁、異常選單、跳到結果、全部展開與全部收折。

每頁顯示 50 個事件。按 Enter 或離開頁碼欄即可換頁。異常選單依 FAIL、C-PASS、Block 分組，選取事件後會換到該頁並展開原文。跳到結果會定位最終 Result。全部展開、全部收折適用整份紀錄，翻頁後仍保留狀態。每個事件展開的文字取自完整 Test log 的對應片段，保留標頭、換行、縮排和 HTTP 本文。

## 驗證紀錄

以唯讀瀏覽器操作本機正式頁面的 Export。Test-FWA6084BMC-004 的 RF-01-012 匯出 1,909 個事件，異常選單定位到 1 個 FAIL Checkpoint 與 1 個 FAIL Result。RF-01-013 匯出 56 個事件，選單包含 3 個 C-PASS Checkpoint 與 1 個 C-PASS Result。兩份 HTML 的事件原文依序串接後，以及另外匯出的 .log，SHA-256 均與該次 API 回傳的完整文字一致。驗證前後 Case 選取相同。

另在隔離瀏覽器頁面重播 RF-01-012 已存紀錄，確認即時表格顯示最新 100 個事件與最終 FAIL。Chrome 回歸測試使用模擬執行與串流，涵蓋工具列、旁觀與重連、Block 與複合異常、跨頁展開、離線下載及 75,483 行大量輸出。

預覽改版於 Test-FWA6084BMC-004 整批結束後進行。改版後唯讀核對 RF-01-012 與 RF-01-013 的已存三欄摘要，並驗證 RF-01-013 直接匯出 HTML 的完整原文。瀏覽器回歸測試另以同一份大量輸出核對執行中與結束後的最近 100 列逐格一致。

在 1440 × 900 的 Chrome 視窗重新量測 Test-FWA6084BMC-004。套用精簡 HTTP 摘要與 12px 字級後，RF-01-012 最近 100 列的換行數由 93 降至 5，RF-01-013 全部 56 列由 32 降至 24。逐一比對兩支 Case 匯出 HTML 的完整原文與 logs API，兩者均相符。驗證全程僅讀取正式資料。事件解析測試 `node --test web_ui/tests/execution_log_events.test.cjs` 及隔離串流回歸 `node web_ui/tests/execution_log_performance.test.cjs` 均通過。

時間戳更新經過 10 項 CaseLog 單元測試、8 項事件解析測試，以及隔離 Chrome 的即時、已存預覽、HTML 時間欄和展開原文比對。隔離資料庫的 `test_case_log_integration.py` 共 13 項中 11 項通過，另兩項既有測試仍使用舊的 `method_index` 或 `preset` 假設。正式服務在 Task 閒置時重啟，重啟前後 Test-FWA6084BMC-004 均選取同一支 Case。

後續修正了這兩項測試。RF-01-001 的無效 JSON 情境依步驟號與 Checkpoint ID 核對失敗及跳過的項目。RF-01-005 透過 Plan 的 `expected_redfish_version` 設定預期版本。在隔離資料庫以模擬 BMC 回應重跑 `python -m unittest discover -s BMCAgent/web_ui/tests -p test_case_log_integration.py`，13 項全數通過。

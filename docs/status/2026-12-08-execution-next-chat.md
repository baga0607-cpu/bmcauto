# BMCAgent Execution 交接（2026-12-08）

本輪接續正式版 `ed35429`。下一輪從 `web_ui/static/workbench.js` 的 `executionControlsContent`（版面）、`syncExecutionPreview`（預覽對象）與 `renderExecutionEvents`（事件列）進入。日常開發目錄為 `BMCAgent`，本機服務為 `http://127.0.0.1:5000/#/execution`。正式發布目的地為 `baga0607-cpu/bmcauto` 的 `main`。

## 已定案的操作

- 左欄按 Plan 排序並依 Task Scope 篩選。一般狀態的工具列是篩選選單、Clear、Run 和 Settings。Run 執行已選測項，執行中原位切換為 Stop。Settings 依序提供 Parameters、Scope、Connection、Report。
- 選取列以整列底色標示。瀏覽 Case 和選取待執行 Case 是兩個操作。執行中預覽跟隨目前 Case；停止後回到原先檢視且仍選取的可見 Case，否則顯示第一個可見的已選 Case。Parameters 與 Report 對應右側當前 Case。
- 左側工具列有 1px 外框，右側標題列恢復上下 8px 留白。兩側共用列高，文字換行時一起增高。右側顯示 Case 名稱、Test Log 說明和 Export，內文使用 12px 等寬字。

## 即時預覽與匯出

- 執行中與已完成的預覽都只顯示最近 100 筆，欄位為「時間」與「事件摘要」。HTTP 摘要保留編號、方法、目標與狀態碼；同來源的 Task BMC URL 可縮為路徑。事件解析、串流分段及摘要規則在 `web_ui/static/execution_log_events.js`。
- Export 產生獨立的三欄 HTML，每頁 50 筆。可展開原文、跳至 FAIL／C-PASS／Block 或最終結果。執行中匯出截至點選時的紀錄，結束後匯出完整已存文字。匯出器在 `web_ui/static/execution_log_html.js`。
- `web_ui/case_log.py` 寫入 Outcome 自己的時間。`web_ui/app.py` 提供開始與結尾 Header 及執行摘要 Section 的時間。舊原文缺少事件時間時顯示「—」。

## 接手驗證

1. 從 `web_ui/tests/execution_plan_tree.test.cjs` 驗證列表、選單、左右對齊與桌面寬度。工具列操作、執行鎖、旁觀串流和報告分別見 `execution_controls.test.cjs` 與 `report_preview.test.cjs`。
2. 以 `execution_log_events.test.cjs`、`execution_log_html.test.cjs`、`execution_log_performance.test.cjs` 驗證事件時間、離線匯出及大量輸出。大量輸出情境使用 75,483 行模擬資料。
3. `test_case_log_integration.py` 的 13 項已在隔離資料庫通過。RF-01-001 按步驟號及 Checkpoint ID 核對無效 JSON 的失敗／跳過結果；RF-01-005 使用 Plan 參數 `expected_redfish_version`。
4. 實機資料的唯讀核對可使用 `Test-FWA6084BMC-004` 的 RF-01-012 和 RF-01-013。以鍵盤聚焦切換預覽可保留執行選取。這次發布的回歸驗證使用模擬 Task 與隔離資料庫。

發布前從待提交目錄重跑 37 項，全部通過。Python 包含 10 項 CaseLog 單元測試與 13 項整合測試；Node 包含 8 項解析測試與 6 項瀏覽器回歸。13 支 RF-01 作者來源已與上一版正式庫逐檔核對，內容一致。

逐項量測與操作驗證見[列表與工具列](2026-12-07-execution-log-pane.md)和[事件摘要與 HTML 匯出](2026-12-08-execution-log-export.md)。先前的[Repository 批次 Replace](2026-12-07-repository-batch-replace.md)及[Plan 批次 Update](2026-12-07-plan-batch-update.md)已在上一版發布。

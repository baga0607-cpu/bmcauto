# 跳出視窗按鈕與操作列（2026-12-08）

工作區前端依 [DESIGN.md](../../DESIGN.md) 套用對話框、Task Info 抽屜與 Case 浮動視窗的操作列。共用樣式在 `web_ui/static/dialog_buttons.css`。改動使用原生按鈕的 DOM 順序安排鍵盤走訪；Plan 匯入衝突保留單筆與整批操作的區分。一般頁面工具列與表格控制沿用各自的樣式。瀏覽器原生確認與離頁提示仍由瀏覽器呈現。

以工作區 Python、Codex Node、Chrome 和隔離工作目錄執行以下驗證：

- 五個修改的前端 JavaScript 檔案通過 `node --check`。
- `python -m unittest test_report_preview.ReportPreviewTest.test_preview_matches_export_and_reads_only_selected_membership` 通過，產生本版報告預覽測試資料。
- `node --test` 執行 dialog_buttons、execution_controls、report_preview、plan_batch_update、repository_batch_replace 和 activity_log_rows 六個測試檔，18 項通過。涵蓋亮暗主題、hover、窄視窗、預設焦點、Tab 順序、Dashboard 按鈕樣式隔離、匯入衝突、浮窗儲存與批次操作。

使用臨時 Flask 服務與 SQLite 或模擬 API。本次修改位於工作區，尚未發布到正式服務。

## 亮色主題逐窗配色驗證

以 Chrome 實際呈現的底色、文字色及框色驗收。測試將游標移入按鈕，再移出並等待正常 CSS 轉場完成；同時檢查按鈕尺寸、transform、停用透明度及滑鼠命中狀態。

| 區域 | 已檢查的視窗與狀態 |
|---|---|
| Plan | 新增／編輯 Plan、新增／重新命名資料夾、編輯 Case Note、複製 Case、參數編輯、刪除、Activity Log、Check Version、單筆與批次確認（名稱同步／版本取代）、Case History、展開與收合差異 |
| 匯入 | 來源選擇、雙欄匯入視窗、相同版本與不同版本的衝突選項、Repository 匯入結果 |
| Repository | 新增／重新命名資料夾、取代檔案（待選檔／可確認）、差異預覽、唯讀參數、刪除、Activity Log、Case History |
| Task／Schedule | iDesign ID、FW Package（含新增與移除項目）、計畫與實際日期、負責人、狀態、工作日、Task 排程、既有與新增 Task 抽屜、Connection、載入失敗 Retry、未儲存變更確認 |
| Execution／Report／Case 工具 | 參數、Scope、Annotation、報告預覽、產生報告與移至參考區、Python 來源浮窗、唯讀與可編輯參數浮窗、共用刪除確認 |

修正前，Plan 的 Save 與 Repository 的 Rename 會繼承頁面編輯樣式，顯示橘色文字與框線；視窗內的 Show diff 會在懸停時反黑。修正位置為 `web_ui/static/dialog_buttons.css`。頁面隔離測試分別比對 Dashboard、Plan、Repository 代表按鈕在該樣式表啟用及停用時的外觀。

本輪使用隔離 Flask 與 SQLite。執行 `node --test --test-timeout=90000 web_ui/tests/dialog_palette.test.cjs web_ui/tests/plan_batch_update.test.cjs web_ui/tests/repository_batch_replace.test.cjs` 通過 8 項；另以 `--test-name-pattern="neutral Close hover"` 執行 `web_ui/tests/dialog_buttons.test.cjs` 通過 1 項。本輪只驗證亮色主題。

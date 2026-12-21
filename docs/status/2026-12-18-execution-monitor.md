# Execution 多任務監控 v0.59

2026-12-18，台北時間。承接[定案紀錄](2026-12-18-execution-monitor-decisions.md)及[根目錄底色](2026-12-18-root-folder.md)。平台已在本機實作，未發佈。使用者確認釘選清單沿用 Task 選單的本機瀏覽器記憶，部分執行時仍以整個 Task 的最新結果及原有耗時加總計算。

## 行為與範圍

- 頁首顯示 Project、SKU 及依 FW Package 元件名稱取得的 1BMC/BMConf 版本。圖釘在 Task 選單右側，最右方 Settings 下拉選單保留 Scope、Connection、DUT Config。
- 釘選順序和目前 Task 存於 `bmc-execution-tabs-v1`。目前 Task 固定在第一列，其他列只保留已釘選的 Test Task。背景用既有摘要 API 更新，單列讀取失敗時顯示 Summary unavailable 並於下輪重試。
- 監控列 32px，Execution 主頁測項列 26px。完成數包含 PASS、C-PASS、FAIL、Block。執行中顯示 Running，非空且全數完成顯示 Complete，其餘為 Stop。Running 不算 NR。百分比取整數，空範圍為 0%。Total Duration 使用既有時間加總。
- 點 C-PASS、FAIL、Block 或 NR 查清單。點 Case Name 切換並展開定位，必要時把篩選改為 All cases。定位不改變勾選。執行中從清單定位後保留查看的 Case，點回正在執行的測項可恢復跟隨。Report 位於 Test Log 工具列的 Export Log 左側，對應目前預覽。
- 修改 `web_ui/static/workbench.js`、`workbench.css` 和 `dialog_buttons.css`。沿用原有 API、執行鎖、工作程序及資料庫結構。真正並行執行及 DUT Config 採集路徑另議，參照[前次交接](2026-12-18-execution-ui-and-dut-config.md)。

## 驗證

使用 Codex Node 24、Playwright 與 Chrome，模擬 API 或使用隔離的 Flask 測試資料。TEMP、TMP 與報告樣本工作目錄為工作區的 `bmca-runtime/execution-059`。未連接 DUT，未對正式資料執行測試。唯讀確認本機 5000 的三個靜態檔皆回傳 HTTP 200 且與工作區內容一致，既有頁面重新整理即可。

- `node --check web_ui/static/workbench.js` 通過。
- 在 `web_ui/tests` 執行下列測試，合計 48 項通過。整批 47 項通過後，修正 execution_picker 的舊 28px 預期為 26px，單獨重跑通過。補強背景更新及執行中定位檢查後，execution_monitor、execution_plan_tree、execution_controls 三檔重跑通過。
- `BMC_REPORT_QA_DIR` 指到隔離工作目錄。一般報告使用 report-hierarchy-20261112 的 preview.html。另以 `BMC_CP_REPORT=1` 驗證 C-PASS。舊 report-hierarchy 樣本沒有 status c-pass 標記，改用 rf01-conversion-20261112 的 cp-preview.html 後通過。報告驗證使用既有 HTML 樣本，未重新產生正式報告。
- 桌面及窄視窗檢查含 668、800、1024、1366、1920px。核對釘選重載與移除、零筆及非零圖示、四類清單、跨 Task 定位及相同 Case ID 的證據歸屬、勾選與 Run 範圍、背景失敗、報告重試與關閉焦點。

```text
node --test --test-concurrency=3 execution_controls.test.cjs execution_plan_tree.test.cjs dialog_palette.test.cjs dialog_buttons.test.cjs plan_batch_update.test.cjs import_picker.test.cjs scope_picker.test.cjs execution_picker.test.cjs repository_batch_replace.test.cjs task_management_list.test.cjs keyword_search.test.cjs execution_log_html.test.cjs result_note.test.cjs execution_log_events.test.cjs execution_log_performance.test.cjs execution_monitor.test.cjs report_preview.test.cjs
```

## 文件

同步 `DESIGN.md`、`docs/system-design.html` 及[私有設計書 v0.59](https://github.com/baga0607-cpu/bmcagent-design/commit/98a86025593438eeeed7bd5c9ce7892cae8bc1f4)。按讀取的 SHA 更新 main，回讀確認檔案 SHA 為 `6ff451d70acd5fd0d4ea3355952c17036a06a7b5`，內容與本機相同。

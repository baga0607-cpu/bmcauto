# BMCAgent 交接｜Execution v0.50 → Plan

2026-12-15，台北時間。下一個對話從 **Plan 頁面設計** 開始。使用者已選定 Execution 方案 2B，Plan 的新排版仍待討論。

## 新對話從這裡開始

先看目前的 Plan，切換長短不同的 Project、Plan 名稱及有無 Name Suffix 的測項。使用者希望優先檢視三處。

1. **頁首和選單**。比較頁名、Project 與 Plan 選單收合和展開時的字級、字重、間距、對齊與選取層級。
2. **搜尋欄與 Toolbar**。檢視搜尋與操作的相對位置、按鈕比例、選單展開位置及視窗縮窄後的可用寬度。
3. **右側預覽上方空白**。檢查 Case ID、Case Version、Feature ID、名稱、Parameters 和後綴各列的高度。特別比較沒有後綴或沒有參數時，是否仍保留空白列。

可先以 1366 × 768 比較現況與提案，再用 800、1024、1920px 和調整分隔線後的畫面確認。日常工作區 `bmca-runtime/plan-review49-c512` 有先前檢視的 Before、After 和選單截圖，僅供討論，未採用為正式方案。下一輪先核對實際版本，再決定改動。

## 保留的操作與設計基準

- [Plan 工作區](2026-12-14-plan-workspace.md)與[工具列及欄寬](2026-12-14-case-toolbars.md)記錄既有行為。Plan 和 Repository 預設左 42%、右 58%，中間有 12px 可拖曳區。左右方向鍵可調整，各頁獨立記憶，重整後恢復預設。
- 搜尋欄最寬 360px，Toolbar 一般寬 120px。Plan 的五組命令維持浮動顯示，檢查縮窄後的鍵盤操作、收合與焦點。Parameters 只在預覽測項有宣告參數時顯示，保留 Plan 共用值和執行鎖。
- [全平台字體](2026-12-15-platform-typography.md)與[配色](2026-12-15-platform-colors-results.md)遵循「深色代表操作、淺色代表資訊、白色承載內容」。一般內容 400、選單選項 500、標題與預覽名稱 600。共用元件調整後一併確認 Repository、Import、Scope 和 Execution。
- 入口為 `web_ui/static/workbench.js` 的 `planPage`、`planCommandBar`、`casePreviewLayout`，樣式在 `web_ui/static/workbench.css`。可從 `web_ui/tests/dialog_palette.test.cjs` 的 Plan 選單、工具列和分隔線測試開始。

## 本次交付

- [平台程式 d1edfa7](https://github.com/baga0607-cpu/bmcauto/commit/d1edfa7447e0bd098a0d9b38d4afd3565ed426c9) 以 `bmcauto/main` 的 `2953cdb` 為基準，涵蓋 v0.32 至 v0.50。各階段紀錄內的發佈狀態以本交接為準。
- [Execution 方案 2B](2026-12-15-execution-judgement.md) 採單行測項、10px 淡灰藍後綴、11px 耗時、可操作的判定圖示。FAIL、C-PASS、Block 有異常底色。預覽列優先用淡藍底及粗體，勾選獨立。另完成 Results、Scope 儲存後重開選單、Log 提示和匯出調整。
- [參數說明](2026-12-14-parameter-help.md)採參數鍵、description 與 reference，已同步平台、作者指南 v1 和兩份 RF-01-005。未替換正式測項庫或更新 Plan 副本。若後續要採用新來源，請參考該交接的版本檢查。
- [私有設計書 v0.50](https://github.com/baga0607-cpu/bmcagent-design/commit/99c00312845c40e719b50e2a3471c7600c480ba2) 已回讀核對。下次實作前重新讀取私有庫 main 的 system-design.html 及 SHA，依最新章節調整。平台庫不包含該 HTML。
- 日常開發使用 `BMCAgent`。沿用現有發佈目錄 `bmca-runtime/publish-20261207-execution`、分支 `publish/case-pickers-20261210` 與遠端 `bmcauto/main`。本輪未重啟服務、變更正式資料或操作 DUT。

## 發佈目錄驗證

隔離目錄為 `bmca-runtime/release-20261215-050`，TEMP、TMP、BMC_WEB_UI_WORKSPACE_DIR 和 BMC_MAIN_PROGRAM_DIR 指向各套件的測試資料夾。前端採 Chrome、Playwright 和臨時 Flask 服務。

- Node 語法檢查通過。使用 `node --test --test-concurrency=3` 執行 16 組測試，合計 51 項通過。首輪 49 項通過，另兩項需要離線 HTML。以 test_report_html、test_report_method_table 產生範例後，分別指定 BMC_HTML_REPORT_QA 為 html-fixture 與 methods-fixture 重跑，兩項均通過。
- `python -m unittest` 執行 20 組共 186 項通過。test_task_api_contract 有一項固定讀取 web_ui/workspace/testcase_meta.db，已用本輪產生的隔離資料庫副本重跑，並於結束後移除副本。SQLite 完整性檢查為 ok，外鍵檢查無異常。
- 上述測試範圍未包含前一輪擴大測試記錄的 3 項既有失敗。舊版 execution_workspace 測試欠缺 logs API 模擬，test_manual_task_results 的兩項斷言涉及 Log 合併及排序。詳見[方案 2B 驗證紀錄](2026-12-15-execution-judgement.md)。

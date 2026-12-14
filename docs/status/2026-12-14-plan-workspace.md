# 2026-12-14 Plan 桌面亮色工作區

## 最新調整 · v0.28

Plan 預覽窗與分隔線頂端對齊搜尋框和 Toolbar，底端對齊測項樹。左右維持 42 比 58。搜尋框最寬 360 px，窄於 220 px 時空欄只顯示放大鏡。Toolbar 維持 120 px，選單可跨欄浮動，最多 800 px。

本輪在日常目錄調整 `web_ui/static/workbench.css` 和 `web_ui/tests/dialog_palette.test.cjs`。[設計書 v0.28](https://github.com/baga0607-cpu/bmcagent-design/commit/aff1523c232286087f0604b32e8da15a882bd7ef) 已提交，本機和私有庫的設計書 blob 均為 `6a233485dd3b202310bbd6777aee796de987e2ed`。平台未發佈，未重啟日常服務。

沿用下方隔離環境。以 Chrome 量測 668、1024、1440、1920 px 寬度，視窗高 800 px。各寬度的搜尋欄、按鈕與預覽窗上緣皆在 y=109 px，測項樹從 y=150 px 開始，預覽高度增加 41 px。展開選單前後兩欄位置與尺寸相同。

- `node --check` 檢查 workbench.js 和 dialog_palette.test.cjs 通過。以 `node --test` 執行 dialog_palette 的 Plan header、Plan toolbar 相關情境及 dialog_buttons、plan_batch_update、import_picker，8 項通過。
- `python -m unittest test_plan_case_note test_single_case_repository` 共 27 項通過。臨時 SQLite 完整性與外鍵檢查通過。

## 前次調整 · v0.27

Plan Toolbar 全部按鈕移除滑鼠停留提示。Parameters 保留無障礙名稱內的參數數量。Version & view 依序為 Case History、Show Python Code、Show Test Step。兩顆預覽按鈕固定指定模式，重複點選不會切換，沒有可預覽的單檔測項時皆停用。Repository 的 View Code／View Step 沿用原操作。

平台改動在日常目錄的 `web_ui/static/workbench.js` 及 `web_ui/tests/dialog_palette.test.cjs`，尚未發佈。[設計書 v0.27](https://github.com/baga0607-cpu/bmcagent-design/commit/bc4928b343a78815911e479be04f49c32fd5830f) 已提交，私有庫與本機設計書的 blob 均為 `7c38849d9de4ef7b652f7ad8f0ae1fa034531cd6`。

沿用下方隔離環境。兩個 JS 檔案通過 `node --check`。以 `node --test` 執行 dialog_palette 的 7 項相關情境（Plan header、Plan toolbar、Repository and Plan、Plan creation、Plan source import、name-only），另跑 dialog_buttons 與 plan_batch_update 共 4 項。首次測試游標移到左上角時觸發導覽抽屜，遮住根目錄。改在右上角停放游標後重跑，11 項相關情境均通過。另確認 Repository 原有預覽切換及 668、1440 px 的命令文字未截斷。

`python -m unittest test_plan_case_note test_single_case_repository` 共 27 項通過。隔離 SQLite 完整性及外鍵檢查通過，未重啟日常服務。

## 前次調整 · v0.26

接續[對話框按鈕交接](2026-12-14-dialog-buttons-handoff.md)。本輪在日常目錄 `BMCAgent` 完成，平台變更尚未提交或發佈。發佈目錄 `bmca-runtime/publish-20261207-execution` 的分支為 `publish/case-pickers-20261210`，基準 `a3d8008`。日常目錄有其他既有變更，發佈時只帶入本輪相關檔案。

私有設計書 [v0.26](https://github.com/baga0607-cpu/bmcagent-design/commit/cb5607fd4db40a7029e9c10dcaead0c425d80fae) 已提交至 main。日常目錄的 `docs/system-design.html` 與遠端 Git blob 均為 `45fab38940fc572af049925a58e3c13dbb95190f`，設計書保留在私有庫。

## 定案與範圍

- 標題下方靠左放置搜尋框和 Toolbar，寬度分別為 360 與 120 px，間距 8 px。四欄浮動選單最多 800 px，窄視窗右側保留 16 px。測項樹與預覽窗頂端對齊，維持 42 比 58。
- Plan 主頁的根目錄或一般資料夾單擊後只反白該列。一般資料夾與測項保留 Ctrl 及 Shift。搬移和刪除資料夾仍處理其內容。Repository、Import、Scope 保留原本規則。
- 預覽已填 Name Suffix 時只顯示鉛筆，保留提示及無障礙名稱。空值時恢復鉛筆與文字。測項列 Update 採無框線淺橘色膠囊，確認視窗樣式不變。
- 變更檔案為 `web_ui/static/workbench.css`、`web_ui/static/workbench.js`、`web_ui/tests/dialog_palette.test.cjs` 和本次文件。

## 驗證與接續

日常目錄使用 Chrome、臨時 Flask 隨機埠、獨立 SQLite 與腳本目錄。Windows TEMP 與 TMP 指向 bmca-runtime 下的短路徑，避免 WinError 206。未操作正式資料或 DUT。

- `node --check web_ui/static/workbench.js` 通過。
- `node --test --test-concurrency=3 web_ui/tests/{dialog_palette,dialog_buttons,plan_batch_update,import_picker,scope_picker}.test.cjs`（展開為五個路徑）共 16 項通過。涵蓋 668、1024、1440、1920 px，並檢查選單不推移列表、單列與多選、後綴儲存及清空、單筆與批次更新。
- `python -m unittest test_plan_case_note test_plan_batch_update test_mixed_case_selection` 共 19 項通過。測試工作區的 SQLite integrity_check 為 ok，foreign_key_check 無錯誤。
- 本次只跑上述相關測試。日常 127.0.0.1 的 5000 埠讀取靜態檔時逾時，未重啟服務。下次檢視日常頁面前確認服務狀態。

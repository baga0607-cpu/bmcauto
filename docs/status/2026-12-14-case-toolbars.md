# 2026-12-14 Plan 與 Repository 工具列

## 發佈驗證

以 `bmcauto/main` 的 `a3d8008` 為基準，在 `publish/case-pickers-20261210` 整合 [Plan 工作區](2026-12-14-plan-workspace.md) 及以下 v0.29 至 v0.31 的變更。本次一併提交 v0.26 至 v0.31，以下各階段的未發佈狀態為當時紀錄。私有設計書留在文件庫。

- 發佈目錄以 `node --check` 驗證 workbench.js 和下列六個測試檔。以 `node --test --test-concurrency=3` 執行 web_ui/tests 內的 dialog_palette、dialog_buttons、plan_batch_update、import_picker、scope_picker、repository_batch_replace 六組 .test.cjs，20 項全數通過。
- 執行 `python -m unittest test_plan_case_note test_single_case_repository test_case_history test_repository_batch_replace test_repository_folders test_repository_removal test_repository_tree test_plan_history test_plan_batch_update test_mixed_case_selection`，74 項全數通過。SQLite 完整性為 ok，外鍵檢查無錯誤。
- Chrome 使用臨時 Flask 與獨立工作區。TEMP、TMP、BMC_WEB_UI_WORKSPACE_DIR 和 BMC_MAIN_PROGRAM_DIR 均指向隔離目錄。本輪限上述測試，未重啟服務、操作 DUT 或更動正式資料。

## v0.31 可拖曳分隔線與預設欄寬

Plan 和 Repository 共用分隔線。扣除 12 px 拖曳區後，兩頁預設左 42%、右 58%。可拖曳或用左右方向鍵調整，Home 和 End 分別將右欄設為 25% 和 70%。切換頁面時各自保留比例，重新整理後恢復預設。兩頁都會在工具列內容寬度小於 195 px 時縮短 Toolbar 按鈕並保留三角形。

本輪修改 workbench.js、workbench.css 和 dialog_palette.test.cjs。隔離環境下檢查 668、1024、1440、1920 px 視窗，並驗證拖曳、鍵盤操作、切頁與重新整理。前端 12 項和 Python 15 項測試通過，隔離 SQLite 完整性與外鍵檢查通過。[設計書 v0.31](https://github.com/baga0607-cpu/bmcagent-design/commit/af7e52484604f89be22e0eefdfd8cfc89462a28d) 已提交，本機及遠端設計書 blob 均為 `2c723b7fcea4eae728de0553476b3bc6a9f5e78d`。平台變更留在日常目錄，尚未提交或發佈。

## v0.30 工具列三角形

兩頁 Toolbar 右側改用資料夾的 `caseFolderTriangle`，收合朝右、展開朝下。窄欄僅隱藏左側選單圖示。[設計書 v0.30](https://github.com/baga0607-cpu/bmcagent-design/commit/2d85a79f79b0a66664579cbb33e7c06982817ba8) 已提交，本機及遠端設計書 blob 均為 `0902c280e49c687da70f3b6b8dac653d2cfcfd68`，平台尚未發佈。

本輪修改 workbench.js、workbench.css 和 dialog_palette.test.cjs。沿用下方隔離環境。node --check 通過，node --test 執行 Plan header、Plan toolbar 及 Repository toolbar 共 4 項通過。Chrome 驗證 668、1024、1440、1920 px 的 SVG、方向與位置，並檢查測項庫縮窄後的圖示。python -m unittest test_repository_tree test_plan_case_note 共 15 項通過，隔離 SQLite 完整性與外鍵檢查通過。

## v0.29 工具列分組

接續 [Plan 預覽窗與工具列](2026-12-14-plan-workspace.md)。平台變更在日常目錄，未提交或發佈。發佈目錄仍為乾淨的 `publish/case-pickers-20261210`，基準 `a3d8008`。[設計書 v0.29](https://github.com/baga0607-cpu/bmcagent-design/commit/488d1e092a5635094504129cd1c3cca57e2d3671) 已提交，私有庫與日常目錄設計書的 blob 均為 `cb2d25c6663a08caf77cbfbce27956f89c033b4a`。

## 本次決定

Plan 改成五組，Check Case Version 歸入 Version & View。Plan Activity Log 和 Case History 歸入 History。Repository 白底，頁首下方放搜尋欄和四組 Toolbar，移入原頁首及預覽區命令。兩頁共用懸浮、鍵盤、預覽切換及搜尋框樣式。詳細對照見 [DESIGN.md](../../DESIGN.md)。

Repository 保留原欄寬調整、資料夾連動反白以及搜尋後的操作限制。Parameters 和 Case History 對應預覽測項，Repository Activity Log 可獨立開啟。無自動發佈、資料遷移、服務重啟或 DUT 操作。

## 變更與驗證

- 調整 web_ui/static 下的 workbench.js、workbench.css 及 web_ui/tests 下的 dialog_palette、dialog_buttons、plan_batch_update、repository_batch_replace 測試。發佈時需一併保留前次尚未發佈的調整。
- 日常目錄使用 Chrome、臨時 Flask 隨機埠、獨立 SQLite 與腳本目錄。以 node --check 檢查本次 JS 及測試檔。node --test 執行 dialog_palette 的 Plan 與 Repository 相關 9 項，以及 dialog_buttons、plan_batch_update、import_picker、repository_batch_replace 共 6 項，合計 15 項通過。批次更新後曾在畫面重繪前誤開舊工具列，兩個批次測試已改等重繪完成再開歷程。
- 668、1024、1440、1920 px 視窗檢視兩頁。核對欄位對齊、浮動選單不推移內容、搜尋、鍵盤收合、分隔線鍵盤與拖曳調整、多檔選擇及歷程入口。
- python -m unittest 執行 test_plan_case_note、test_single_case_repository、test_case_history、test_repository_batch_replace、test_repository_folders、test_repository_removal、test_repository_tree、test_plan_history 共 60 項通過。隔離 SQLite 完整性與外鍵檢查通過。

# 2026-12-14 預覽窗 Parameters 與 Export

接續 [v0.31 工具列與分隔線](2026-12-14-case-toolbars.md)。本機平台變更尚未提交或發佈。[私有設計書 v0.32](https://github.com/baga0607-cpu/bmcagent-design/commit/5d0d3af9aa0ed022fc53c05a1fb1698d9dc96de5) 已提交，讀回 main 與本機 system-design.html 的 Git blob 均為 `ecca388dcf6cb8d722a73ce33c127bd94fb72dde`。

## 定案

測項庫與 Plan 從 Toolbar 移除 Parameters，改放右側測項名稱右方。Execution 從 Settings 移除 Parameters，放在 Log 標題右側、Export 正上方。極窄視窗可將按鈕組換行靠右。Parameters 不帶數量或狀態，沒有宣告參數時隱藏。四顆按鈕共用調亮兩階的藏青色 #456489，白底、藏青色文字和框線，可用時滑入反白。Export 沿用載入中或無日誌時停用。

測項庫唯讀。Plan 和 Execution 編輯同一份 Plan 設定。Execution 依預覽測項對應的 Plan 宣告顯示入口，包含有參數的全自動 Case。執行中可查看，欄位和儲存停用。此次修改 workbench.js、workbench.css、DESIGN.md、dialog_palette、execution_controls 和 execution_plan_tree 三個瀏覽器測試檔。未更動測項來源或後端。

## 驗證範圍

在日常目錄以 Chrome、臨時 Flask 隨機埠、模擬 API 和隔離 SQLite 驗證。TEMP、TMP、BMC_WEB_UI_WORKSPACE_DIR 及 BMC_MAIN_PROGRAM_DIR 使用 bmca-runtime/par-e76d 下的測試目錄。未重啟服務、操作正式資料或 DUT。

- node --check web_ui/static/workbench.js 通過。node --test 執行 dialog_palette 的 Plan toolbar、Plan creation、Repository toolbar、Repository folder 與 Execution 共 6 項，以及 execution_controls、execution_plan_tree 各 1 項，8 項均通過。修正舊預覽區零按鈕斷言，並補上 execution_plan_tree 缺少的 /api/tasks/options 模擬回應。
- 額外的臨時瀏覽器測試 colors.cjs 在 668、1024、1440、1920 px 檢查位置與截圖。首次模擬日誌漏掉 text_only 查詢字串，修正後單獨重跑通過。驗證三頁 Parameters 及 Execution Export 預設、滑入與移出後的文字、背景和四邊框線，藏青色實測為 rgb(69, 100, 137)。
- python -m unittest test_plan_case_note test_single_case_repository test_repository_tree test_case_log_integration 共 50 項通過。隔離資料庫 integrity_check 為 ok，foreign_key_check 無錯誤。

# Execution 右側預覽 v0.39（2026-12-15）

- 對照設計書 v0.37 及當時的畫面，恢復右側測項編號與名稱共用的純文字標題（15px、字重 650、行高 21px），移除 v0.38 的淡藍編號標籤。長標題仍可換行。
- 亮色介面下右側標題與 Test Log 說明列均為白底，移除標題下框線及說明列下框線。保留左側分層工具列、中央分隔線、兩排共用高度、Parameters 和 Export 的位置與框線，以及事件提示色和 Final Result 分隔線。
- 修改 web_ui/static/workbench.js、workbench.css、web_ui/tests/execution_controls.test.cjs、execution_plan_tree.test.cjs 和 DESIGN.md。未更動測項來源或後端。
- bmca-runtime/ex39-d20e 隔離 TEMP、TMP、BMC_WEB_UI_WORKSPACE_DIR、BMC_MAIN_PROGRAM_DIR 與 BMC_REPORT_QA_DIR。node --check 通過。node --test 執行 Execution 控制、選取、測項樹、事件、HTML、效能、Scope、Report preview 和 dialog_palette 相關情境共 18 項，全部通過。以模擬資料檢查 668、1024、1366、1920px 版面，兩側仍對齊。Header.png 與 Execution-寬度.png 在上述隔離目錄。
- python -m unittest 執行 test_single_case_repository、test_task_api_contract、test_plan_current_state、test_case_log_integration 和 test_report_preview 共 84 項，83 通過、1 跳過。隔離 SQLite integrity_check 為 ok，foreign_key_check 無異常。未連 DUT 或重啟服務。
- [設計書 v0.39](https://github.com/baga0607-cpu/bmcagent-design/commit/9d40d1ae4207788c3c38b5377377450270775140) 已提交私有庫 main，回讀與本機 docs/system-design.html 一致，檔案 SHA 為 `d6645eca15d24f56836d2f4dce231924e6a471eb`。平台 v0.32 至 v0.39 仍在日常目錄，尚未發佈。

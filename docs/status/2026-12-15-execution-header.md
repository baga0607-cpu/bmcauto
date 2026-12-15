# Execution 工具列與測項標題 v0.38（2026-12-15）

採用方案 B。Execution 工作區上排白底，左側依序為篩選、Clear、Run (N) 或 Stop、Settings。右側顯示測項編號、名稱與 Parameters。下排淺灰藍底（#EDF3F8），左側為 Task Results，右側為 Test Log 摘要和 Export。無參數時隱藏 Parameters，Export 留在下排。測項編號沿用列表辨識規則，無編號直接顯示名稱。兩層各自用 CSS subgrid 對齊，最小高度分別為 46、39px。

- 修改 web_ui/static/workbench.js、workbench.css、DESIGN.md、web_ui/tests/execution_controls.test.cjs 和 execution_plan_tree.test.cjs。操作按鈕保留文字及可讀名稱。標題換行可能推動清單，滑鼠點擊完成後才切換預覽，鍵盤聚焦仍立即更新。保留 32px 方塊區、三態勾選、Log 提示色與既有執行鎖。
- 在日常目錄使用 bmca-runtime/ex38-b614 隔離 TEMP、TMP、BMC_WEB_UI_WORKSPACE_DIR、BMC_MAIN_PROGRAM_DIR，報告測試另設 BMC_REPORT_QA_DIR。未連 DUT、未操作日常資料庫或重啟既有服務。
- node --check web_ui/static/workbench.js 通過。node --test 執行 execution_controls、execution_picker、execution_plan_tree、execution_log_events、execution_log_html、execution_log_performance、scope_picker、report_preview 共 16 項及 dialog_palette 的 Parameter dialogs、Execution 相關 2 項，全部通過。涵蓋長名稱、切換預覽、勾選、執行、停止、恢復監看、人工輸入、報告及參數按鈕。隔離瀏覽器以模擬資料檢查 668、1024、1366、1920px 的兩排高度與內容起點。截圖在上述隔離目錄的 Header.png 和 Execution-寬度.png。
- python -m unittest 執行 test_single_case_repository、test_task_api_contract、test_plan_current_state、test_case_log_integration 和 test_report_preview 共 84 項，83 通過、1 跳過。SQLite integrity_check 為 ok，foreign_key_check 無異常。
- [設計書 v0.38](https://github.com/baga0607-cpu/bmcagent-design/commit/7e20ee39e8162333b3e49dd1065fbdfa097a1d70) 已提交私有庫 main。回讀與本機 docs/system-design.html 一致，檔案 SHA 為 `cb35486bb87bf7a04135b7bbd94cf387f54d75cf`。平台 v0.32 至 v0.38 留在日常目錄，尚未發佈。

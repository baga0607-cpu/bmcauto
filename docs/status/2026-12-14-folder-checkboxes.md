# Execution 與 Scope 三態勾選 v0.36（2026-12-14）

- 取代先前「取消子測項仍保留資料夾勾選」規則。Execution 主頁、Execution Settings → Scope、Task Info → Scope 的根目錄和各層資料夾都從可選後代測項計算狀態。全選顯示勾號，部分勾選顯示橫線，全未選則清空。半選時點資料夾選取區會全選，再點全部取消。
- 收折測項仍計入。Execution 主頁只計算與操作目前篩選範圍，保留篩選外的勾選。兩個 Scope 仍儲存測項 ID，重開時重建三態。沒有可選測項時停用方塊。Plan 的 Import Test Cases 保留資料夾獨立選取以複製結構。
- web_ui/static/workbench.js 移除 Execution 資料夾選取快取及 Scope 的獨立選取集合。與 task_info_drawer.js 共用判斷，同步原生 checked、indeterminate 和 aria-checked。另更新 DESIGN.md、execution_picker、execution_controls、execution_plan_tree 和 scope_picker 測試。未變更資料庫、API 或測項來源。
- 隔離目錄 bmca-runtime/ex36-3ac9。兩份 JS 的 node --check 通過。Execution、Log、Scope、Import 共 15 項及 dialog_palette 的 Task Info Scope 與 Execution 相關 2 項皆通過。涵蓋根目錄全選再取消子資料夾、逐項選取、半選按 Space、收折、重載、篩選、空資料夾、執行鎖、儲存與重開。另以 13 支測項及模擬結果檢視 668、1024、1366、1920px 畫面，未連 DUT。
- [設計書 v0.36](https://github.com/baga0607-cpu/bmcagent-design/commit/4c29d7468d703d644434b3e85e4bbd703f4d9c6d) 已提交私有庫 main。回讀與本機 docs/system-design.html 相同，檔案 SHA 為 `f9607158e9082c4e592d1c551c18f61e3b10128c`。平台 v0.32 至 v0.36 仍在日常目錄，未發佈或重啟既有服務。

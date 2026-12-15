# 測項清單圖示 v0.41（2026-12-15）

- 測項庫、Plan 主頁、Task Info 與 Execution Settings 的 Scope 比照 Execution 主頁，採用灰藍色（#587691）線條資料夾和同色 15 × 15px 自動化等級圖示。圖示保留原本的欄寬。一般單行 28px、縮排、展開與勾選操作不變。Import Test Cases 維持原圖示。
- 修改 web_ui/static/workbench.js、workbench.css、web_ui/tests/dialog_palette.test.cjs、execution_plan_tree.test.cjs 和 DESIGN.md。未變更測項或後端，未重啟服務或連接 DUT。
- 在 bmca-runtime/icons41-c512 使用隔離工作區。node --check、12 項相關前端測試與五個畫面的 RF-01 圖示比對通過。截圖為 Repository.png、Plan.png、Execution.png、Task-Info-Scope.png 和 Execution-Scope.png。
- 擴大前端測試時，35 項中有 8 項失敗。在隔離副本還原本次圖示改動後，8 項仍可重現。case_order_drag 的 6 項匯入拖放測試出現 toast is not defined，case_windows 和 hierarchical_selection 的模擬 API 未處理 /api/tasks/options。詳見 icons.txt、base.txt。Python 79 項中 78 通過，缺少歷史 17 測項資料庫而跳過 1 項。隔離 SQLite integrity_check 為 ok，foreign_key_check 無異常。
- [設計書 v0.41](https://github.com/baga0607-cpu/bmcagent-design/commit/8a3b47bff8ecb54603eba22f39894bd5dcf99cd2) 已提交私有庫 main，回讀與本機 docs/system-design.html 一致，檔案 SHA 為 `6f54fb75d5ae1ccaec8f3c0e27df5ddfeea92bd7`。平台 v0.32 至 v0.41 尚未發佈。

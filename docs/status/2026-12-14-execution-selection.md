# Execution 勾選與頁首字級 v0.35（2026-12-14）

- Execution 預覽列只用淡藍底標示，保留 aria-current，移除左側陰影線。測項方塊維持 17 × 17px，以 label 將可點範圍擴至從列左緣起 32px、完整列高（一般為 28px）。方塊區外的名稱和列空白只預覽。資料夾展開與選取區、Import、Scope 沿用原操作。
- Plan 頁首的 Plan 選單與 Execution 頁首的 Task 選單原本繼承 23px 標題字級，現用 15px、字重 600，展開選項用 14px、字重 400。Project 搜尋選單維持約 13px。
- 修改 web_ui/static/workbench.js、workbench.css、dialog_buttons.css、DESIGN.md 及 execution_picker、execution_plan_tree、dialog_palette 測試。未更動後端、正式資料或測項來源。
- 在 bmca-runtime/ex35-b22d 隔離環境執行 node --check 與 10 個前端測試檔案，32 項全數通過。已測試方塊區四角命中、左上與右下點擊、右界外 1px 只預覽、鍵盤及選取保存，並檢查兩頁的字級。以模擬資料檢查 Execution 的 668、1024、1366、1920px 與 Plan 的 1366px 畫面。未連 DUT。
- [設計書 v0.35](https://github.com/baga0607-cpu/bmcagent-design/commit/385b470241588838d0dd31df0b311f0b76931615) 已提交私有庫 main，回讀與本機 docs/system-design.html 一致，檔案 SHA 為 `fb5a3693c292581e07b5c44336b15e9565382612`。平台 v0.32 至 v0.35 仍在日常目錄，未發佈或重啟既有服務。

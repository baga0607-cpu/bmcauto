# 2026-12-14 BMCAgent 桌面亮色介面交接

## 接續版本

平台發佈目標為 `baga0607-cpu/bmcauto` 的 `main`。Plan 主頁與 Toolbar 的基準為 `36bcd54`，本次 31 個確認／執行按鈕的最終實作為 `93cff1e`。[Plan 主頁交接](2026-12-11-plan-toolbar.md) · [本次實作](https://github.com/baga0607-cpu/bmcauto/commit/93cff1e6e9f8e1a899c40aa6696cc8d9e4c042bb)

私有設計書以 v0.25 的「彈跳視窗按鈕名稱與布局」為準。發佈時核對過私有庫與日常目錄的 `system-design.html`，兩者的 Git blob SHA 均為 `60ee89b7287f7a440d0be14f28b3c3104996d7c0`。[設計書 v0.25](https://github.com/baga0607-cpu/bmcagent-design/commit/008ecc28458bb40e358beb789d834f5d61c7bb96)

## 已定案的介面

- Plan 從頁首切換案件。左側測項樹上方有白底搜尋欄，輸入時放大鏡與提示文字一起消失。搜尋欄右側的 Toolbar 支援滑入展開，展開後與測項樹同寬。四個群組在同一列均分寬度，標題和命令靠左。Delete 位於 Sort 下方。
- Repository 根目錄顯示 BMC，Plan 根目錄顯示 Plan 名稱，資料夾名稱使用粗體。右側預覽窗右上顯示 Case Version 與 Feature ID，Case 名稱下方以 Edit Name Suffix 編輯硬體等識別後綴。
- 對話框、Task Info 與 Case 浮窗共有 31 個確認／執行按鈕位置，其中 17 個顯示 Save。一般狀態為深綠框、白底、深綠字。可用時滑入為深綠框、深綠底、白字。深綠色為 `#176341`。移出後恢復原色，鍵盤聚焦時顯示相同反白與焦點外框，停用時保留停用外觀。[逐項確認表](../dialog-button-review.md)
- 配色集中於 `web_ui/static/dialog_buttons.css` 的視窗頁尾主要按鈕樣式。頁面表單、取消／關閉及刪除類按鈕各自沿用其規格。[共用設計規格](../../DESIGN.md)

## 驗證與已知問題

發佈前在獨立工作目錄用 Chrome 與臨時 Flask／SQLite 執行 `dialog_buttons.test.cjs`、`dialog_palette.test.cjs`，合計 12 項全數通過。涵蓋一般、滑入、移出、鍵盤聚焦與停用外觀，也檢查頁面樣式隔離、按鈕尺寸及鍵盤順序。

先前完整回歸有 16 項前端、8 項後端測試未通過，這些項目也在修改前的 `36bcd54` 重現。這次發佈驗證範圍為上述兩組對話框測試。

## 工作目錄

日常執行目錄為 `D:\Codex\bmc_auto_test\BMCAgent`，保有既有未提交工作及執行資料。發佈工作目錄為 `D:\Codex\bmc_auto_test\bmca-runtime\publish-20261207-execution`，使用 `publish/case-pickers-20261210` 分支推送到 `bmcauto/main`。下次接續時，先在兩處分別核對分支、工作樹與遠端版本。

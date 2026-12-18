# Plan 頁面設計決議與交接

2026-12-15，台北時間。接續 [Execution v0.50 → Plan](2026-12-15-execution-to-plan.md)。本輪完成設計討論及隔離環境的畫面比較，尚未實作、遷移資料或發佈。正式基準仍為 v0.50。

## 使用流程

- Plan 保持獨立功能頁。Project 管理 SKU 與 Configuration。每個 Project 可有多個 SKU，每個 SKU 可以尚無 Plan，最多一份。建立 Plan 後才能加入 Case，加入後才能調整 Plan 專用的 Parameters。
- 同一 SKU 的 EVT、DVT、PVT、Regression 等測試共用同一份 Plan、測項版本及參數。各 Task 透過 Scope 選擇測項。
- 頁首沿用 Execution 的無框線選單與標題。先選 Project，再選該專案的 SKU，保留 Project 搜尋。選定 SKU 後直接載入 Plan，顯示名稱與編輯鉛筆，不另設 Plan 選單。
- 尚無 Plan 時，頁首顯示「＋ Create Plan」，沿用選定的 Project、SKU，只需填 Plan Name。此時隱藏測項工作區。已有 Plan 時，Edit Plan 可改名，也可更正為同專案下尚無 Plan 的 SKU。Project 唯讀。

## 版面決議

- 左側首列為搜尋欄及 Import Case。選定單一資料夾或根目錄才能匯入，沿用既有鎖定規則。Plan Activity Log 移至頁首右側。
- 移除 Toolbar 下拉選單。搜尋下方依序直接顯示 New Folder、Rename、Sort、Copy Case、Check Version、Case History、Delete。七個按鈕在所有欄寬都保留圖示及文字。寬欄單列，窄欄依可用空間分行。Rename 對應 Rename Folder，Check Version 對應 Check Case Version。Delete 獨立用紅色，停用命令用灰色。
- 測項每列 28px，名稱單行省略，保留自動化圖示、Case ID 與 10px 淡灰藍後綴。完整名稱可由滑鼠提示及右側預覽查看。所有欄寬的 Update 都用靠右的橘色圖示，保留提示、無障礙名稱與更新確認。Update 是測項列內的操作，與上方七個文字按鈕分開。
- 預覽列使用淡藍底及粗體名稱。單擊資料夾只反白該列，保留 Ctrl、Shift 多選和拖曳，Plan 主清單不加執行勾選框。
- 右側採方案 B。Case ID、Version 和有值的 Feature ID 同列。名稱旁可編輯 Name Suffix，有後綴時以較小的灰藍文字顯示，旁邊只留鉛筆。Test Step、Python Code 以頁籤切換。Parameters 位於頁籤列右側，未宣告參數時隱藏。

## 預覽與後續

隔離的 Chrome、Playwright 與臨時 Flask 使用示例資料及瀏覽器內的排版調整。最新截圖在工作區 `bmca-runtime/plan-discussion-050/`。以 `labeled-main.png` 為 1366px 基準，另見 `labeled-800.png`、`labeled-1024.png`、`labeled-1920.png` 和拖窄後的 `labeled-smallest.png`。這些畫面中七個按鈕文字均未截斷。空白 SKU 狀態可參考 `sku-empty.png`。部分後綴、更新提示及長名稱為模擬內容。畫面比較未驗證資料約束或按鈕功能。

實作前依工作區指引重新讀取私有庫 main 的 system-design.html 相關章節及當下 SHA。先盤點既有 Plan 的 SKU 關聯，確認是否有未指定或重複對應，並釐清更正 SKU 時既有 Task、執行證據與歷程如何保留及標示。這些處理細節尚未定案。實作時另驗證選取、鍵盤操作、執行鎖、匯入與更新確認，以及共用元件對其他頁面的影響。

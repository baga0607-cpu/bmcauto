# Repository 測項列表基本型試用（2026-12-10）

## 兩個 Scope 共用 Task Info 的無格線樣式

Execution → Settings → Scope 已套用 Task Info Scope 的單行無格線列表、固定工具列與獨立捲動。All／Clear 為 56 × 20px 藏青色文字膠囊，旁邊顯示選取數量。Execution 頁尾沿用 Save、Cancel。[私有設計書 v0.7 文件 commit](https://github.com/baga0607-cpu/bmcagent-design/commit/de4e3d3d3fe667dd120f23e16de034ac886d0242)

亮色 Chrome 比對兩個 Scope 的表頭數、儲存格四邊框寬（0px）、文字不換行、按鈕尺寸與色彩、選取數量位置及捲動設定。50 筆測項情境驗證收合根目錄時仍能清空與全選、鍵盤操作、捲動時工具列與頁尾固定，以及儲存後的測項清單。相關瀏覽器測試 3 項通過。

## 六個畫面採用 Repository 現行列表格式

清單型的 Repository、Plan，以及挑選型的 Import Test Cases（目標與來源兩欄）、Task Info Scope、Execution 主頁、Execution Scope 共用原測項庫的字型、圖示、縮排、展開範圍及列反白。Execution 保留時間與結果欄。Check Version、Replace Test Case 與 Task Matrix 各沿用既有格式。[私有設計書 v0.6 文件 commit](https://github.com/baga0607-cpu/bmcagent-design/commit/2fc14ee50a96c9db5c0ad6cd367d653f6fefc05f)

亮色 Chrome 從實際入口比對七份列表，匯入來源另涵蓋 Repository 與其他 Plan。檢查資料夾、根目錄數量、測項編號與名稱的字型和字色，逐層縮排、單行列高、圖示形狀與尺寸，以及滑鼠移入與選取的底色。逐一測試點擊資料夾圖示左側收折與鍵盤 Enter 展開。

舊的 `hierarchical_selection.test.cjs` 模擬伺服器缺少 Plan 測項定義 API。在修改前正式版與本次工作區執行均於相同請求中止。

## 先前決議：結束試用

Repository 已還原原有文字樣式。亮色 Chrome 實測資料夾為 Segoe UI 14px 粗體，根目錄總數為 Segoe UI 11.2px 一般字重，測項編號為 Consolas 12.74px，名稱為 Segoe UI 14px。資料夾與名稱的字色為 `#203448`，總數與編號為 `#4E6475`。滑鼠收折與鍵盤展開均已驗證。六個畫面的清單型與挑選型分類繼續適用。[私有設計書 v0.5 文件 commit](https://github.com/baga0607-cpu/bmcagent-design/commit/954f619b994decb115cb95b8d2219e01a8df3d1c)

## 先前試用紀錄

Repository 與 Plan 為清單型。Import Test Cases、Task Info Scope、Execution 主頁、Execution Scope 為挑選型。先在 Repository 試用，其他五個畫面待審閱。Check Version、Replace Test Case 與 Task Matrix 在本次設計範圍之外。

Repository 資料夾名稱採 Arial 14px，測項編號與名稱採 Arial 12px，均為字重 400、藏青色 `#456489`。根目錄的全庫總數採 Arial 11px、字重 400、灰藍色 `#4E6475`。資料夾圖示、自動化圖示及展開控制沿用測項庫原有設計。

亮色 Chrome 經由 Repository 正常入口驗證根目錄、子資料夾、有編號和無編號的測項，量測字型、字級、字重與顏色。比對套用字型前後的圖示造型、顏色與尺寸，並實測點名稱選取、點箭頭收折、鍵盤 Enter 展開。展開箭頭按鈕的點擊區為 16 × 18px。

[私有設計書 v0.4 文件 commit](https://github.com/baga0607-cpu/bmcagent-design/commit/e35b7cabb8f17445d6cf1664ea2614adee0bcfc6)

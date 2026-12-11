# 2026-12-11 Plan 頁首與名稱後綴

變更基於平台 `02acb42`。私有設計書已更新為 [v0.14](https://github.com/baga0607-cpu/bmcagent-design/commit/480b2668b7de9bb0d668fa25b9e897e2b1a1ba25)。

Plan 頁首提供可搜尋的 Project 切換、關聯 SKU 和 Plan 選單。Project 導覽入口保留，案件切換移至頁首。SKU 使用現有 Task options 的關聯；未綁定的 Plan 顯示「—」。切換至尚無 Plan 的案件時可使用 Add Plan。

Toolbar 支援滑入展開、移出延遲收合、Tab、Esc 和點選。選單覆蓋在雙欄上方。Import Case 和 Check Version 在 Test Case 群組內，前者要求單選目的資料夾，後者執行全 Plan 版本檢查。單筆 Parameters、Copy Case、Case History 與 View Code 使用預覽對象，Delete 使用選取集合。多選時按鈕標示數量。

預覽窗右上依序顯示 Case Version 與 Feature ID。名稱下一列保留現有後綴，鉛筆按鈕 Edit Name Suffix 開啟編輯，空值也可編輯。沿用 case_note、settings_revision、原有名稱組合及執行鎖。

## Toolbar 四組等寬

選單扣除欄距後平均分配給四欄，每欄的標題與按鈕文字靠左對齊。正式頁面在 668、1024、1440、1920 px 視窗均已量測欄寬、文字左緣及測項樹邊界。Toolbar 回歸測試通過。[設計書 v0.23](https://github.com/baga0607-cpu/bmcagent-design/commit/49a3464c703bd0f582662aeecfbbb584e947b4ac)。

## Toolbar 四組固定同列

群組間距依選單寬度縮放（4 至 14 px），命令文字可在各自欄內換行。正式頁面以 668、1024、1440、1920 px 視窗驗證四個群組同列、選單與測項樹同寬，且 Delete 可見。[設計書 v0.22](https://github.com/baga0607-cpu/bmcagent-design/commit/ff9fe139d5320c9ee61c7583d43fe5efb6377c26)。

## 四組 Toolbar 與粗體資料夾

Plan 測項樹根目錄及子資料夾名稱使用 700 字重。Toolbar 包含 Plan、Organize、Test Case、Version & view。Delete 緊接 Organize 的 Sort，仍作用於左側選取範圍。已在正式頁面確認順序、群組數與字重。[設計書 v0.21](https://github.com/baga0607-cpu/bmcagent-design/commit/9513e6b7084208812f9a9a9315605e7faf2b25bd)。

## 展開選單使用測項樹全寬

選單在 Toolbar 按鈕下方展開，左右邊界與測項樹對齊。五個命令群組橫向排列，空間不足時換行。已在正式頁面使用 668、1024、1440 及 1920 px 視窗量測寬度、邊界，並確認最後一個命令可見、Esc 可收合。[設計書 v0.20](https://github.com/baga0607-cpu/bmcagent-design/commit/a5e2bbcd8a299194bbcb5d0a0fb6652cef90ecb0)。

## Toolbar 位置與資料夾字重

Toolbar 與搜尋框同列，右緣對齊預覽窗左緣。命令選單在同一寬度內向下展開，超出高度可捲動。Plan 主樹的根目錄與子資料夾名稱改用 400 字重。已在正式頁以 668、1024、1440 px 寬度確認邊界、字重、最後一個命令與 Esc 收合。頁首、共用列表與 Plan 命令對話框三項回歸測試通過。[設計書 v0.19](https://github.com/baga0607-cpu/bmcagent-design/commit/f753b8942d2303976041844e2301f74bd96e2dec)。

## 搜尋列寬度與外框

正式頁面在 1024 px 與 1440 px 視窗的搜尋輸入框皆靠左，占列內可用寬度的三分之二。外層四邊為 0 px，輸入框保留 1 px 邊線。輸入和清空時的圖示切換及 Plan 頁首回歸測試通過。[設計書 v0.18](https://github.com/baga0607-cpu/bmcagent-design/commit/d44a11f06c3559950c8484270a4b02d6430c05c3)。

## B 版正式套用

Toolbar 保留五組靠左命令，以 32 px 留白分隔。搜尋欄固定在左側測項樹上方，白底，輸入後放大鏡與提示文字一起隱藏，清空後恢復。已在正式 FWA-6084 Plan 頁以 1024 × 530 與 1440 × 900 的桌面視窗確認間距與搜尋狀態，並在較矮視窗實際捲動驗證固定位置。變更已同步至日常與發佈工作目錄。[私有設計書 v0.17](https://github.com/baga0607-cpu/bmcagent-design/commit/e44a9ca4512d50239416b3c02f42a6d159e556a3)。

## Toolbar 名稱與對齊

英文顯示 Toolbar，繁體中文顯示「工具列」。群組靠左排列，空間不足時換行，每個命令與群組標題的文字左緣一致。Chrome 回歸測試比對各項文字的實際座標，並已在正式 FWA-6084_GPU 頁面重新載入、滑入展開驗證。[私有設計書 v0.16](https://github.com/baga0607-cpu/bmcagent-design/commit/bea929a7c1b11ddd9fa1321f92037e71e173c54e)。

## 根目錄命名

Repository 根目錄為 `BMC`。Plan、Task Info Scope、Execution 與 Execution Scope 的根目錄顯示所屬 Plan 名稱，匯入時來源與目的各自使用所屬名稱。Plan 改名只產生一筆 Plan 變更，歷史紀錄保留操作當時的路徑。[私有設計書 v0.15](https://github.com/baga0607-cpu/bmcagent-design/commit/d312cff9e56ac6cbd6fab761bb99273e905d3335)。

發佈工作目錄已通過 64 項隔離後端測試與 12 項 Chrome 測試，涵蓋 Repository 與跨 Plan 匯入、衝突、移動、改名與 Scope。根目錄變更已同步至日常執行目錄。其後正式服務完成重啟，24 張資料表比對一致。

## 頁首與工具列的隔離驗證

- 臨時 Flask／SQLite 與 Chromium 執行 dialog_buttons、dialog_palette、import_picker 和 plan_batch_update，14 項通過。新增案例涵蓋案件與 SKU 對應、空案件、工具列展開不移動列表、收合、匯入範圍與儲存名稱後綴。
- scope_picker、execution_picker 和 activity_log_rows 共 15 項通過。workbench.js、zh.js 語法與發佈目錄 git diff --check 通過。
- 以 1024px 與 1440px 桌面視窗檢視工具列。驗證使用隔離工作區，無正式 DB 遷移或 DUT 操作。

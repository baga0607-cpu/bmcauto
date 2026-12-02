# Plan 與 Repository 測項列表交接（2026-12-02）

## 新對話從這裡開始

第 101 項已完成。截至交接，已提出且等待使用者決定的項目有 **0 項**。盤點沒有預設總數。若要繼續，先比對兩頁現行行為；找到具體差異時，附上重現方式、使用者看見的結果與建議，再從第 102 項逐一確認。使用者答覆後才改動。若差異屬於 Repository 專屬操作，先確認方案。

## 已定案的介面與操作

- Repository 以 Plan 測項列表為外觀與操作基準。左側導覽使用倉庫圖示，頁面標籤與導覽名稱皆為 Repository。標籤下方為搜尋欄與 Action 選單；Plan 對應的選單稱為 Manage。
- 資料夾與測項使用相同的 28px 列高。BMC 根資料夾可選取，兩頁新增資料夾後會自動選取並捲動至新資料夾。主列表已移除 Select All 及 Include deleted。
- 兩頁都有測項預覽與 View Code／View Step。Repository 的 Parameters 用於查看，與 Case History 採同類按鈕。Plan 的參數可編輯。排序操作與 Activity Log 的排序紀錄統一稱為 Sort。
- 兩頁刪除確認使用 Delete 和 Cancel 文字按鈕。有附屬測項時，先選擇隨資料夾刪除或移到父目錄，再顯示刪除總數、各類數量及所有名稱。最後才決定是否要求原因。只要實際刪除任何測項，必須輸入非空白原因。

| 項次 | 最後確認的行為 |
| --- | --- |
| 97 | 需填原因時自動聚焦。刪除名稱分組列出，明細最多約八行，過長可單獨捲動；摘要、原因欄與按鈕保持可見。 |
| 98 | Repository 實際刪除測項時顯示 `Existing copies in Plans will be kept.`。 |
| 99 | Plan 刪除測項且沒有 Task 受影響時顯示 `No Tasks are affected.`。有受影響的 Task 時，顯示數量並說明會移除結果與紀錄。 |
| 100 | 依待刪測項 ID 比對範圍。集合改變時清空原因；仍有待刪測項就重新聚焦，維持相同集合則保留輸入。 |
| 101 | Plan 與 Repository 的資料夾名稱都顯示完整路徑提示，例如 `BMC/Network/IPv6`。 |

## 程式入口與驗證

- [workbench.js](../../web_ui/static/workbench.js) 的 `planCaseTable`、`repositoryMainTable` 建立兩頁主列表。`refreshPlanSelection`、`refreshRepoSelection` 更新選取與預覽，`deleteSelectionDialog` 處理共用刪除流程。[workbench.css](../../web_ui/static/workbench.css) 管理列高、選取狀態及彈窗配置。
- 本次交接前，以 Node 檢查 `workbench.js` 語法，並從 `web_ui/tests` 執行 `python -m unittest test_case_history test_mixed_case_selection test_plan_history test_repository_tree test_repository_removal`，29 個測試通過。
- 先前以 Chrome 合成資料驗證刪除清單的捲動、原因焦點、範圍切換與 Task 提示；以 Node 驗證同名資料夾、特殊字元、搜尋與收折後的路徑。各項驗證條件見[本輪紀錄](2026-12-02-repository-ui-handoff.md)。
- 舊的 `repository_multi_import.test.cjs` 仍假設資料夾刪除選單預選 `keep`，與第 97 項定案不符。這是後續維護瀏覽器測試的事項，產品行為已定案。此次交接未宣告整套瀏覽器測試通過。

## 發佈與工作區

程式來源在工作區的 `BMCAgent`。發佈庫是 `baga0607-cpu/bmcauto` 的 `main`。本輪沿用 `bmca-runtime/publish-20261130-case-history` 發佈工作區，提交前已確認遠端基線為 `d6b5265`。本次交付為 Git 程式碼與文件，正式服務尚未部署。

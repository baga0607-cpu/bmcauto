# 測項庫 UI 調整交接（2026-12-02）

**最新進度**已整理於[第 101 項後的新對話交接](2026-12-02-plan-repository-next-chat.md)。以下前半部記錄本輪開始前的畫面，後半部補記本輪完成的項目。

下一輪從 BMCAgent 的 **Test Case Repository**（`#/repository`）開始。Plan 的工具列與預覽按鈕已定案。測項庫的新版面、要調整的控制項及排列方式，留待新對話依使用者需求決定。

## 測項庫目前的畫面

- 搜尋欄可比對測項現名、舊名與 Repository ID。旁邊的 **Include deleted** 可列出已刪除的 Case，供查閱歷史。
- 工具列依序提供 New folder、Add Test Case、Replace Test Case、Delete selected、Select all、Rename folder、Sort Test Cases 與 Activity Log。Activity Log 查看全庫操作紀錄。
- 各測項的 Actions 提供 Python 來源、Case History 時鐘，以及有宣告參數時的 Parameters。時鐘開啟該 Repository ID 的完整 Release Notes，依版本由新到舊排列，Diff 在原列下方展開。
- Import 建立新 Repository ID，Replace 沿用原 ID 並以作者的 `modified_at` 識別改版。Plan 預覽裡的 Case History 只列到該副本採用的版本，Update 則預設列出尚未採用的改動。[Case History 規格與驗證](2026-11-30-case-history.md)

## 可參考的 Plan 設計

頂端只放 Add Plan、Edit Plan、Activity Log，均為 28px 高膠囊按鈕。搜尋欄旁的 Manage 是字重 600 的無框膠囊，清單項目使用一般文字，Delete 為紅字。View Code／View Step 位於 Delete 下方，切換時選單維持開啟。預覽區的 Parameters 採橘框、Case History 採黑框，兩者皆為膠囊形。Plan 匯入視窗已移除全選按鈕，測項庫主頁仍提供 Select all。[Plan 控制項與視窗細節](2026-12-01-plan-controls.md)

## 程式入口與驗證

- [workbench.js](../../web_ui/static/workbench.js) 的 `repositoryPage` 組合頁面，`repositoryTools` 建立工具列，`repositoryTable` 建立樹狀清單、列操作和已刪除列，`repositoryOperation` 處理選取項目的操作。
- [workbench.css](../../web_ui/static/workbench.css) 的 `body.repository-page` 可限定測項庫主頁。Plan 也使用 `#repository-table`、`.repository-hierarchy` 及部分對話框樣式。變更共用樣式時，可一併檢查 Plan 的測項列表與 Import Case 視窗。
- 可用隔離資料檢查一般測項、有參數測項、已刪除測項，再驗證搜尋、時鐘、Activity Log 和鍵盤焦點。歷史與資料夾行為的既有測試在 [test_case_history.py](../../web_ui/tests/test_case_history.py) 與 [test_repository_tree.py](../../web_ui/tests/test_repository_tree.py)。
- 上次發佈時，`hierarchical_selection.test.cjs` 的 mock 缺少 Case definition API，在前一版也會失敗。這是既有的測試限制。

發佈庫為 `baga0607-cpu/bmcauto` 的 `main`。本輪從 `0ab7871` 接續，在既有發佈工作區 `bmca-runtime/publish-20261130-case-history` 提交。這次工作範圍為程式與文件推送，正式服務部署另行處理。

## 後續本機變更：刪除明細

Plan 與 Repository 共用刪除明細版面。選定資料夾內測項的處理方式後，摘要列出總數、資料夾數與測項數。名稱依類型分組，清單最高約八行，可用滑鼠或鍵盤捲動。原因欄與操作按鈕位於清單下方。

已執行 Node `--check web_ui/static/workbench.js`。另以獨立 Chrome 暫存設定檔載入實際對話框函式與工作台 CSS，驗證兩頁各選 1 個測項或含 100 個測項的資料夾。在 1000×720、540×400、375×550 與 700×320 四種尺寸下，16 組檢查皆通過，涵蓋摘要計數、最後一個名稱可見、捲動時按鈕位置及切換為保留測項後的顯示。驗證使用合成資料，此項變更尚未部署。

第 98 項已在本機完成。Repository 的刪除清單包含測項時，明細下方顯示 `Existing copies in Plans will be kept.`。已用上述四種視窗尺寸確認，直接刪除測項或選擇隨資料夾刪除均會顯示，尚未選擇或保留全部測項時隱藏。Plan 仍顯示受影響的 Task 數量。

第 99 項已在本機完成。Plan 確認刪除測項且受影響的 Task 數為 0 時，顯示 `No Tasks are affected.`。有受影響的 Task 時，列出數量並說明會移除結果與紀錄。已用 Chrome 合成資料驗證 0、1、2 個受影響 Task 的文字，包含同一 Task 內有多個待刪測項的情境。

第 100 項已在本機完成。兩頁會比對實際刪除的測項 ID；範圍改變時清空原因。仍有測項要刪除時，焦點回到原因欄，填入非空白原因才啟用 Delete。Chrome 已驗證兩頁的單選資料夾與混合選取，涵蓋擴大、縮小、維持相同範圍與保留全部測項。

第 101 項已在本機完成。Plan 的資料夾名稱與 Repository 一樣使用原生路徑提示，例如 `BMC/Network/IPv6`。已用 Node 檢查語法並驗證列表產生的提示內容，涵蓋根目錄、同名子資料夾、名稱含特殊字元、搜尋與收折後再展開。

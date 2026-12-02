# 測項庫 UI 調整交接（2026-12-02）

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

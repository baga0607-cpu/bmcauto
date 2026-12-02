# Plan 操作與資料夾排序

頂端工具列的 Add Plan、Edit Plan 與 Activity Log 依序排在 Plan 選單旁，與選單相隔 12px。三顆按鈕採膠囊形，高度 28px、字級 13px、左右內距 10px，按鈕間隔 6px。Activity Log、Check Version、Case History 與 Import Case 來源區的 Close 按鈕右緣對齊下方表格，與表頭至少相隔 12px。已在 Chromium 的 1024px 與 1600px 視窗寬度驗證短表格及需垂直捲動的長表格。

Import Case 的來源工具列已移除全選按鈕。Edit Name Note、Copy Case、New Folder、Rename Folder、Delete 和 Update Test Case 的底部操作改為文字，左側顯示動作名稱，右側為 Cancel。Plan 的 Parameters 視窗只在底部提供 Cancel，Esc 也可關閉；有未儲存的修改時會先詢問是否捨棄。已在隔離 Plan 用 Chromium 驗證上述八個視窗，並通過測項註記、Case History 與參數的 8 項回歸測試。

測項列內的 Update 按鈕高度為 24px。Chromium 在淺色與深色主題下量測，有無 Update 的單行測項列高均為 28.5px。

將 Plan 資料夾拖到另一個資料夾上方或下方時，目標資料夾保留原有的收折狀態。拖入目標資料夾後才自動展開。已在隔離 Plan 用 Chromium 驗證三種落點的排序、父層及重載後的收折狀態，`node web_ui/tests/case_order_drag.test.cjs` 的 7 項測試均通過。

滑鼠移入 Plan 測項列表的資料夾時，從箭頭、圖示、名稱到右側空白都會顯示整列底色。點擊圖示左側可展開或收折，點擊圖示、名稱或右側空白則選取資料夾。已在隔離 Plan 用 Chromium 驗證淺色與深色主題的整列提示與點擊範圍。

Check Version 找到新版時，測項列的 Update 顯示橘框、白底、橘字，滑鼠移入時變為橘底白字。Manage 選單的 Delete 使用刪除操作的紅色字。已以 Playwright 在 Chromium 載入工作區樣式表，驗證淺色與深色主題的按鈕配色及 Update 的滑鼠移入效果。

搜尋欄旁的 Manage 採透明底、黑字、字重 600 的無框膠囊按鈕，保留展開箭頭。滑鼠移入時變為黑底白字；展開選單後，即使滑鼠移開也會維持黑底白字，關閉後恢復一般的滑鼠移入與移出配色。展開的選單外框為 6px 圓角。已用 Chromium 驗證淺色與深色主題下的四角與開合狀態。

Plan 預覽的 Case History 以目前測項來源的 `modified_at` 為上限，顯示同一 Repository ID 截至該版的摘要與 Diff，由新到舊排列。無日期的舊測項只查無日期紀錄。測項庫保留完整歷史，Plan 的 Update 視窗預設顯示尚未採用的改動。已用 Chromium 驗證 Plan 採用第二次收錄的來源時，Case History 只有前兩筆，Update 列出第三筆。

Plan 頁面滑鼠移入 Add Plan 時顯示較淺的藍底、白字與陰影。移開後恢復各按鈕原有配色。資料夾名稱與展開／收折箭頭使用原有的資料夾樣式，其餘可用按鈕在滑鼠移入時交換底色與字色。

右側預覽第一列左側為案例編號。Parameters 與 Case History 採膠囊形，和版本資訊整組靠右；兩個按鈕垂直置中，最右欄上半部顯示 Case Version，下半部顯示 Feature ID。無參數時隱藏 Parameters 並保留空位。第二列的名稱與第三列的選填 Name Note 使用完整寬度。

PLAN 標籤為無底色的藍字，右側獨立顯示 Plan 名稱的原生下拉選單。Add Plan 採藍底白字。Edit Plan、Parameters、Update 採白底橘框橘字。Activity Log 與 Case History 採白底黑框黑字。Manage 選單採緊密排列的無框文字清單，Delete 採紅字。View Code／View Step 使用一般選單項目的配色與移入效果。

已在隔離 Plan 用 Chromium 驗證淺色與深色主題下的工具列、Manage 選單、預覽區，以及新增、編輯 Plan 與複製測項的對話框配色。

Manage 依序提供 Import Case、Sort Case、Edit Name Note、Copy Case、New Folder、Rename Folder、Check Version、Delete、View Code／View Step。點選或按 Enter 可切換預覽，選單維持開啟。已以 Chromium 驗證淺色與深色主題。選取測項後，Case History 位於右側預覽的 Modified_at 上方。在列表選取測項或資料夾後，可從 Manage > Delete 確認刪除，支援多選。只選 BMC 根目錄時停用 Delete。列表按右鍵不會開啟選單。

Plan 資料夾使用實心黃色圖示，自動化類別圖示以原有藍色填滿。主搜尋欄與 Manage 的操作區域維持 33px 高。主搜尋欄占工具列內容寬度的三分之二，與 Manage 按鈕上下對齊；較窄時會縮短以保留 Manage 的空間。Chromium 已量測主畫面、Manage、Activity Log 對話框與匯入視窗內可見的按鈕。隔離 Plan 在淺色與深色主題均通過實心圖示及雙向切換驗證。

Sort Case 在選取的資料夾內逐層排序子資料夾與測項。每層先列資料夾，再列測項，各自依名稱中的數字自然排序。BMC 代表整個 Plan。排序會清除範圍內的手動測項順序。

Plan 右側預覽以原名顯示測項，Name Note 有值時在名稱下方另列 `_註記`。選取的測項若無註記，第三列仍預留一行，內容留白。未選取測項時隱藏該列。

驗證使用 `bmca-runtime/plan-1201-qa` 隔離工作區與腳本目錄。在 `web_ui/tests` 執行 `python -m unittest test_case_ordering test_plan_current_state test_plan_case_note test_plan_history`，34 項通過，1 項因缺少歷史資料庫跳過。Node 語法檢查通過。Chromium 透過 Flask 測試客戶端驗證 Manage 選單、註記與複製視窗、Activity Log、Case History、View 切換、根目錄排序與按鈕樣式。隔離資料庫通過 SQLite 完整性及外鍵檢查。

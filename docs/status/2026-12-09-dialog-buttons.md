# 跳出視窗按鈕與表頭（2026-12-09）

### 2026-12-10 盤點決議

Plan 版本清單的 Preview（P09-03）、Task Info 與獨立 Connection 頁尾及未儲存確認的 Discard（T09-20、T10-05、T11-02）、Report 的 Download（E04-07）已在[逐窗盤點表](../dialog-button-review.md)標為已定案。

待討論的是匯入工作區與 Execution Scope 的測項列表設計。雙欄匯入工作區在盤點表編為 I02，I01 是它前面的獨立來源選擇表單。I02-01 至 I02-03 與 E01-01 至 E01-03 保留待確認，等測項列表的設計確定後，再決定資料夾展開、目標選取及全選／清除控制的呈現。

私有設計庫的 `system-design.html` 已升至 v0.3，新增「彈跳視窗按鈕名稱與布局」章節，並更新報告下載說明與修訂紀錄。[設計文件 commit e237095](https://github.com/baga0607-cpu/bmcagent-design/commit/e2370954e671bed01fccc15395c9525e419e7758)

發佈前以正式庫 `main` 的 `fb311e8` 為基準，執行彈窗配色與布局、Activity Log、批次更新與取代、Execution 控制和報告下載共 27 項測試，全部通過。Execution Scope 的測試依畫面順序量測左側 Save 右緣至右側取消按鈕左緣的 8px 間距。另以 Chrome 確認設計書 v0.3 的目錄可跳至新章節。

指定的 Task、Plan、Repository、Execution 與報告視窗已採用[逐窗盤點表](../dialog-button-review.md)中的簡短名稱。未儲存變更確認的 Back 位於左下並預設聚焦，Save 與 Discard 位於右下。Check Version 的批次確認依指定拼法顯示 Update · N Cases 或 Replacen · N Cases，單筆確認使用 Update 或 Replace。報告編排頁尾以 Download 下載 HTML 與日誌整包，已移除獨立日誌下載按鈕。

隔離 Chrome 執行 dialog_palette、dialog_buttons、plan_batch_update、repository_batch_replace 與 report_downloads，共 13 項通過。另以臨時 Task 實測 Back 保留草稿、Save 儲存後繼續、Discard 放棄變更，以及 Download 取得含 BMC_Report.html 的 ZIP。

Task Info 的 Connection 分頁與獨立 Connection 視窗共用 Remove LAN Port 行為。點擊 × 立即移除草稿列，Save Changes 才寫入設定。隔離 Chrome 以兩個既有連線埠驗證移除時沒有提示，Discard Changes 可還原，儲存後只保留另一個連線埠。

Task Info → Overview 的 FW Package 與一般欄位共用欄位配置。Version 輸入框左緣對齊一般輸入框左緣，24px 移除按鈕的右緣對齊一般輸入框右緣；兩者之間保留 12px。

Task Info 置中視窗的寬度上限從 600px 調為 690px，增加 15%。可用寬度不足時，左右各保留 12px。

Task Info 的 FW Package 與 BMC IP 清單共用 24 × 24px 紅色圓形 × 移除按鈕。Add FW Item 與 Add LAN Port 維持整列寬，現在與輸入列同高（30px），相鄰項目以及最後一項到新增按鈕的空隙均為 7.5px。亮色 Chrome 已量測預設 FW 列與新增 LAN 列。

Task Info → Connection 的 Add LAN Port 橫跨整列 BMC 欄位。在 600px 寬的 Task Info 視窗，隔離 Chrome 量得它與 Overview 的 Add FW Item 均為 434 × 36px。BMC IP 列右側的移除按鈕由 36 × 36px 縮為 24 × 24px，按鈕置中於 30px 高的輸入列。移除 LAN 列表上方額外的 6px 留白後，BMC Password 到 BMC IP 的輸入框間距由 16.5px 降為 7.5px，與 BMC User 到 BMC Password 一致。

Task Info 側欄最左側的 1px 邊線已改用與側欄相同的藏青色。以隔離 Chrome 截圖取樣，導覽區左緣由 `#CBD8E2` 改為 `#456489`，標題與頁尾左緣仍為 `#CBD8E2`。Task Info Scope 回歸測試通過。

Task Info 左側整片側欄試用原型中調亮兩階的藏青色 `#456489`。文字連結共用主頁導覽的外觀與互動樣式。隔離 Chrome 的 Task Info Scope 情境已驗證側欄底色、連結無框線與陰影、目前區段反白、滑鼠移入、鍵盤焦點及列表捲動。

Task Info 最新定案將桌面寬度上限從 1200px 對半縮至 600px。左側沿用主頁側欄入口的列高、字體、配色、滑鼠移入、目前區段與鍵盤焦點樣式，使用純文字導覽。Scope 的 All／Clear 與選取數量固定在列表上方，列表可上下及水平捲動。

以亮色 Chrome 與臨時 Flask、SQLite 執行 `dialog_palette.test.cjs` 的 Task Info Scope 與 Task fields 情境，兩項通過。瀏覽器比對了主頁與 Task Info 入口的四種狀態，並以長清單在可編輯及執行鎖定狀態實際捲動，確認按鈕列座標固定、內容區沒有垂直溢位。

Task Info 的 Scope 改用 Plan 的樹狀排序、資料夾圖示、自動化圖示與測項名稱格式。省略表頭與按鈕下方說明。全部可用測項已選時顯示 Clear，否則顯示 All；批次操作包含收合的子項，移除既有成員仍須在儲存時確認。

亮色 Chrome 在 1280px 視窗量得 Task Info 外寬由 480px 增至 1200px，標題上下內距由 16px 改為 6.4px，單列頁尾由 97px 改為 48.5px。原本按鈕與統計數量上方分別留有 36px 與 31.5px，合併後同列對齊、上方留 8px。All／Clear 寬 56px、高 20px，與數量文字等高。長名稱保持單行並可在列表內水平捲動。

新增的 `Task Info Scope` 瀏覽器情境自 Task List 開啟視窗，比對實際 Plan 的列順序、縮排、字重與圖示位置，並檢查單行名稱、按鈕四種互動狀態、資料夾收合、全選／清空、鍵盤修改、儲存結果與執行鎖定。測試使用隔離 Flask 服務與臨時 SQLite。

Task Info 與新增 Task 改用置中模態視窗。左側區段採導覽連結，右側日期與狀態以欄位開啟既有編輯器。頁尾移除閒置時的 Saved，編輯及儲存期間仍顯示狀態。隔離 Chrome 的 Task fields 測試通過，涵蓋 Task List 實際入口、視窗置中與雙欄、欄位鍵盤操作、未儲存離開確認、新增 Task 及獨立 Connection。

報告編排的跨區按鈕改為等寬的 Reference 與 Report，沿用藏青色膠囊與 Move Up／Move Down 箭頭。以隔離 Chrome 執行 dialog_palette 的 Task fields 與 Execution, reports 兩個情境，確認 Retry／Refresh 配色及雙向移動後按鈕等寬，兩項通過。

Add FW Item、Add LAN Port 與 Keep Editing 已定案為藏青色膠囊，Keep Editing 歸入取消類。Connection 保留原生分組標題。Activity Log 的 Case 名稱僅在 Plan 採用新版本或 Repository 取代版本時連至該次版本的 Case History。名稱同步、備註、參數、匯入與刪除等紀錄顯示純文字。歷史列單元測試 13 項、隔離 Chrome 的 Task 欄位與 Plan／Repository 批次更新情境 3 項通過。

亮色視窗的單行表頭已縮減三分之一。Chrome 量測一般表頭約從 40px 降至 26.7px，抽屜與緊湊目錄表頭約從 28px 降至 18.7px。使用報告樣板在預覽 iframe 比對，含表格框線的表頭約從 23.3px 降至 15.7px。已通過 `dialog_palette.test.cjs` 的 Plan source import 情境，包含 Check Version 表頭列高及全選框位置。

本次設計以[六色按鈕原型](../../web_ui/static/prototypes/dialog-pill-buttons-prototype.html)為依據。色碼、鍵盤與滑鼠效果見[設計規格](../../DESIGN.md)，各視窗的按鈕編號與用途見[逐窗盤點](../dialog-button-review.md)。

- 頁尾先放執行動作，再放取消、略過或關閉。視覺順序使用 DOM 順序，窄視窗與鍵盤走訪沿用相同排列。刪除確認仍提供安全的初始焦點。
- 確定與執行使用綠色，取消、關閉、略過及 Show Diff／Hide Diff 使用藏青色，移除與既有破壞性操作使用紅色。Retry 與 Refresh 統一使用藏青色。版本檢查的 Preview Updates 與報告下載按執行動作處理。
- 欄位列指表格最上方的標題列，使用藏青底白字。報告預覽內嵌文件的表頭只在預覽時套色。
- 此次變更在工作區完成。五個修改的前端 JavaScript 檔通過語法檢查。亮色 Chrome 測試使用本機臨時 Flask 與獨立 SQLite，涵蓋一般、hover、移出與鍵盤焦點配色、頁尾順序、頁面隔離、版本更新與 Repository 取代流程。另以唯讀 HTML 測試資料檢查內嵌報告表頭。

執行 `node --test --test-timeout=90000 web_ui/tests/dialog_palette.test.cjs web_ui/tests/dialog_buttons.test.cjs web_ui/tests/plan_batch_update.test.cjs web_ui/tests/repository_batch_replace.test.cjs`，11 項通過。補上 LAN 移除按鈕的框線及按鈕尺寸後，再以 `--test-name-pattern="Task fields"` 執行 Task、Schedule 與抽屜情境，1 項通過。

# Plan 與 Repository 測項列表交接（2026-12-02）

## 2026-12-03 更新

第 105 項已在本機完成。Plan 的 Manage → Import Case 來源清單依照所選 Repository 或 Plan 的儲存順序，在每一層混排資料夾與 Case。搜尋後保留可見項目的相對順序。

驗證使用合成資料。Node 語法檢查通過，並透過實際的載入與列表函式檢查兩種來源的根層、子層、收折、搜尋和缺少排序資料時的顯示。另以獨立無頭 Chrome 確認兩種來源在搜尋前後的列順序。

第 106 項已在本機完成。匯入來源清單搜尋時可收合或展開結果，清除搜尋後還原一般瀏覽的收合狀態。Node 語法檢查通過，已用無頭 Chrome 合成資料驗證兩種來源的切換、變更搜尋詞、還原原先展開或收合的資料夾，以及瀏覽器儲存的設定。

第 107 項已在本機完成。匯入來源清單與主列表共用資料夾搜尋判斷，固定根目錄的名稱不參與比對。Node 語法檢查通過，無頭 Chrome 以兩種來源驗證共 10 組搜尋：`BMC`、大小寫變化、一般 Case 名稱、無結果及清除搜尋。搜尋 `BMC` 會保留 `BMC Reset` 和 `BMC Tools` 的子項目，並排除 `Network/Probe`。

第 108 項已在本機完成。匯入 Case 到目標 Plan 的一般資料夾時，上緣和下緣分別把副本排在同層的前、後，中間則匯入該資料夾。BMC 根目錄只接受放入。後端與手動移動共用混排插入邏輯，僅排列新增的副本。已用無頭 Chrome 驗證三個區域的原生拖放請求。Node 語法檢查及 10 個拖曳測試通過，以隔離 SQLite 和腳本目錄執行批次匯入、排序、混合選取測試，共 22 個通過。

第 109 項已在本機完成。從 Repository 或另一個 Plan 匯入整個資料夾時，依每層來源清單的顯示順序排列新增的副本。同名目的資料夾保留既有項目的相對順序，新項目依來源順序接在後方。以隔離 SQLite 和腳本目錄執行排序、批次匯入、Repository 資料夾、Plan 歷史、混合選取及 Repository 樹的 42 個測試，全數通過。回歸案例涵蓋兩層混排、空資料夾、同名合併與重複匯入。

第 110 項已在本機完成。從來源拖資料夾到目標 Case 上、下緣，新資料夾副本分別排在該 Case 的同層前、後。合併到同名資料夾時保留既有位置。無頭 Chrome 已驗證兩種邊緣的拖放請求，11 個 JavaScript 拖放測試與 43 個隔離 Python 測試全數通過，涵蓋 Repository 和 Plan 來源、空資料夾、子項目及同名合併。

第 111 項已在本機完成。在 Import Case 將來源資料夾拖到一般資料夾，上緣、下緣分別把副本排在目標資料夾同層的前、後，中間匯入其內。目的層的同名資料夾合併後保留原位，BMC 根目錄只接受放入。隔離 Python 測試 44 個、JavaScript 拖放測試 13 個全數通過，另以無頭 Chrome 驗證一般資料夾與根目錄共五個落點。

第 112 項已在本機完成。批次選取 Case 和資料夾後拖到目標上緣或下緣，新增的副本依來源清單由上到下的順序連續排列。同名合併的既有資料夾保留原位。隔離 Python 測試 49 個與 JavaScript 拖放測試 13 個全數通過。另以 Chrome 連到隔離測試服務，先選 Network 再以 Ctrl 選 Probe，拖到 Suite 上緣後核對順序為 Probe、Network、Suite。

第 113 項已在本機完成。匯入結果逐行顯示有發生的動作：Folders created、Folders merged、Cases imported、Cases updated、Cases skipped。已用 Chrome 連接隔離測試服務驗證空資料夾、合併並匯入兩個 Case，以及更新一個、略過一個 Case 時的文字與分行。49 個 Python 測試與 13 個 JavaScript 拖放測試全數通過。

第 114 項已在本機完成。搜尋時匯入到資料夾中間，會展開搜尋結果中的目標資料夾；拖到上、下緣則維持收合狀態。清除搜尋後還原原本的設定。Plan 測項列表的 Manage 同步更名為 Action。14 個拖放測試與 JavaScript 語法檢查通過，另以 Chrome 和隔離測試服務操作 Action → Import Case，核對三種落點及清除搜尋後的狀態。

第 115 項已在本機完成。成功載入新來源時清除舊的匯入提示，來源載入失敗時保留原列表及結果。Chrome 已驗證 Repository 與 Plan 雙向切換、模擬服務回傳 503，以及新來源再次匯入時的提示。JavaScript 語法檢查及 14 個拖放測試通過。

第 116 項已在本機完成。匯入來源清單的空資料夾只保留縮排，有可顯示的子項目才提供展開箭頭。Chrome 已驗證兩種來源的同層名稱對齊、含 Case 或子資料夾時可展開、搜尋後清除能還原原本的收合狀態。JavaScript 語法檢查與關鍵字搜尋測試通過。

第 117 項已在本機完成。匯入來源清單重繪後，鍵盤焦點回到同一資料夾的箭頭。已用 Chrome 驗證兩種來源在一般清單與搜尋結果中，都可用 Tab 移到箭頭，再連續以 Enter 或空白鍵收合及展開。JavaScript 語法檢查通過。

第 118 項已在本機完成。來源 Plan 的 BMC 根目錄有可顯示的子項目時可展開或收合，空 Plan 或搜尋無結果時只保留縮排。每個來源 Plan 各自記住一般瀏覽的收合狀態。已用 Chrome 驗證鍵盤操作、搜尋與清除搜尋、切換來源後還原及空目錄；語法檢查、關鍵字搜尋測試與 14 個拖放測試通過。

第 119 項已在本機完成。匯入來源清單的資料夾名稱提供從 BMC 開始的完整路徑提示。已用 Chrome 驗證 Repository 與 Plan 來源的根目錄、不同父層的同名資料夾、引號與 & 字元，以及搜尋和收合後再展開的提示。JavaScript 語法檢查及關鍵字搜尋測試通過。

第 120 項已在本機完成。Repository 匯入來源與主頁共用名稱、日期及 Repository ID 的搜尋文字。已用隔離測試服務與 Chrome 比對完整 ID、大寫、部分 ID、名稱加 ID、日期及無結果的搜尋，並驗證來源切換到 Plan 後的搜尋範圍。JavaScript 語法檢查及關鍵字搜尋測試通過。

第 121 項已在本機完成。匯入來源選 Repository 時，以目前 Case 的 Repository ID 比對歷史名稱。Chrome 已驗證輸入舊名與部分 ID 會列出目前名稱，並實際匯入後讀回目前名稱與版本；已刪除的 Case 未列入，Plan 來源維持原有搜尋範圍。JavaScript 語法檢查及關鍵字搜尋測試通過。

第 122 項已在本機完成。批次匯入到資料夾中間時，新增副本依來源列表順序接在既有項目後方。Chrome 反向點選 Empty 和 Probe 後拖入空資料夾，確認目的列表仍是 Probe 在前、Empty 在後。後端回歸測試涵蓋 Repository 與 Plan 來源、空目標與已有混排項目的目標。相關測試共 50 個通過。

第 123 項已定案。匯入來源選單只顯示 Plan 名稱。Plan 通常依案件 SKU 命名，使用者可從 Plan 名稱辨識案件，因此維持原設計。

第 124 項已在本機完成。從另一個 Plan 匯入資料夾時，每一層只複製單檔 Case，保留只有退役 Case 的空資料夾。Chrome 實際拖放建立三個資料夾並匯入一個單檔 Case。新增回歸測試涵蓋批次選取父子資料夾、保留空子資料夾及來源資料。以隔離 SQLite 與腳本目錄執行排序、批次匯入、混合選取、Plan 備註與歷程、Repository 樹與資料夾測試，共 51 個通過。Node 語法檢查通過。

第 125 項已在本機完成。Repository 與 Plan 匯入來源共用空結果的畫面。清單為空或搜尋無結果時顯示 BMC 根目錄，下一列顯示 No Test Cases，根目錄省略展開箭頭。以隔離 Chrome 驗證兩種來源的空清單、搜尋有無結果、清除搜尋後還原收合狀態，以及搜到空子資料夾時的顯示。JavaScript 語法檢查與關鍵字搜尋測試通過。

第 126 項已在本機完成。Import Case 的來源根目錄顯示可匯入的 Case 總數。以隔離 Chrome 驗證空 Repository 和只有退役 Case 的 Plan 顯示 (0)，含兩個 Case 的 Repository 顯示 (2)，包含一個單檔 Case 和一個退役 Case 的 Plan 顯示 (1)。搜尋、清除搜尋及收合時總數一致。JavaScript 語法檢查及 15 個搜尋與拖放測試通過。

第 127 項的排序已在本機完成。匯入的新增副本依來源樹的顯示順序排列，上緣、下緣及放入資料夾共用同一規則。從不同來源路徑合併到同名目的資料夾時，各分支新加入的子項目也依來源順序接續。Chrome 已驗證跨資料夾的純 Case 多選。73 個 Python 測試和 15 個 JavaScript 測試通過。

第 127 項的樹狀架構已定案。每一支從選取範圍中最靠近根的資料夾開始，在指定落點延伸其下的原有結構。已驗證同時選取 Outer/Network、其子資料夾 IPv6 與內含的 Probe，放入 Suite 時只建立一次 Suite/Network/IPv6/Probe，並保留 Network 內的混排順序。跨資料夾僅選 Case 時，直接複製到指定落點。例如只選 A/Probe 和 B/Trace，放入 Suite 後依序為 Suite/Probe、Suite/Trace。

## 2026-12-04 更新

第 128 項已在本機完成。Import Case 視窗加高一列（28 px）。右側顯示直接選取的 Folder 和 Case 數，搜尋隱藏的選取仍計入。左側在成功放開後顯示該次結果，Folder 計新增及合併，Case 計新增及更新，略過的 Case 只列在明細。取消保留上次成功結果，切換來源後清空。以隔離 Chrome 驗證兩欄對齊、視窗高度、兩種來源、混合選取、搜尋、子資料夾、合併、略過、覆寫及取消。JavaScript 語法檢查與 15 個搜尋及拖放測試通過。

第 129 項已在本機完成。從未選取的 Folder 或 Case 開始拖曳時，右側選取及計數立即切換到該列。從已選列拖曳時，保留整批選取。左側開啟或切換來源時顯示 Imported · Folders: 0 · Cases: 0，成功匯入後顯示該次數量，取消保留上次結果。已用隔離 Chrome 驗證，JavaScript 語法檢查及 15 個搜尋與拖放測試通過。

第 130 項已在本機完成。匯入成功後保留右側來源清單的垂直捲動位置。Chrome 實測 Repository 來源維持在 782 px，Plan 來源維持在 922 px，切換來源後從頂端開始。左右兩側工具列到數量列的間距均由 9 px 縮為 4.5 px。JavaScript 語法檢查與 15 個搜尋及拖放測試通過。

第 131 項已在本機完成。成功匯入後左右清單各自保留垂直捲動位置。Chrome 測得左側維持 1062 px，右側維持 950 px。左側 Test Plan 標題依可見字形與搜尋欄實際高度調整字級及基線。過長的名稱以單行省略，滑鼠停留可讀取全名。以短名稱及長 SKU 名稱擷取 Chrome 畫面，兩者可見文字皆從 32 px 搜尋欄的第 0 至 31 像素列。JavaScript 語法檢查與 15 個搜尋及拖曳測試通過。

第 132 項及補充已在本機完成。展開或收合右側來源資料夾時還原捲動位置，在清單縮短時由瀏覽器限制於可捲動範圍。左側 Test Plan 名稱字級縮為前版的三分之二，保持垂直置中。選取來源資料夾時，所有層級的子資料夾及 Case 均以選取底色呈現。Selected 與 Imported 在有資料夾時使用「Folders: 1, include Folder 0 & Case 1 · Cases: 0」顯示直接項目與內含項目。重疊選取只計一次，拖曳內含列會帶著整批選取。Imported 採實際新增、合併或更新的數量，略過的 Case 只列在結果明細。Chrome 已驗證兩種來源、搜尋下的選取、子項目底色、拖放、衝突處理、長短標題及來源捲動。49 個 Python 測試與 15 個 JavaScript 測試通過。

第 133 項已在本機完成。左側目的清單與右側來源清單在展開與收合時共用保留捲動位置的處理，已以 Chrome 驗證滑鼠收合及鍵盤展開。另以同名資料夾驗證匯入規則：拖到同名列上、下緣時合併到該列；拖到中間時在下一層建立同名子資料夾，再拖一次則合併到該子資料夾。Case 衝突仍由使用者選擇，資料夾合併本身不另要求確認。

第 134 項已在本機完成。Repository 主頁與 Plan 共用展開、收合時保留列表捲動位置的邏輯。Chrome 已驗證一般及搜尋清單、滑鼠收合與鍵盤展開。收合後若原位置超出清單底部，則停在可捲動範圍內。JavaScript 語法檢查與 15 個搜尋及拖曳測試通過。

第 135 項已在本機完成。匯入資料夾時，指向同名目的資料夾的上緣、中間或下緣都會直接合併。混合選取中的其他項目依原落點放置。Chrome 已驗證三個落點，後端測試涵蓋混合選取與名稱大小寫。

第 136 項已在本機完成。在 Import Case 右側拖曳來源 Plan 或 Repository 的 BMC 根列，可一次匯入其內容。目的端沿用既有根目錄，保留來源的空資料夾、子樹與 Folder／Case 混排。兩側計數均以實際內容計算。已用 Chrome 從另一個案件的 Plan 拖入新案件的空 Plan，並在重新載入後驗證子資料夾與 Case。75 個相關後端測試通過。

第 137 項已在本機完成。切換右側來源時保留左側目的清單的捲動位置。Chrome 實測 Repository 切到 Plan 時左側維持 600 px，切回 Repository 時維持 744 px，從底部切換也停在底部。右側清單從頂端開始，兩側計數歸零。JavaScript 語法檢查及 15 個搜尋與拖放測試通過。

第 138 項已在本機完成。切換右側來源成功後，焦點回到來源選單，按一次 Tab 進入來源搜尋欄。Chrome 已驗證 Repository 與 Plan 雙向切換，輸入關鍵字後只篩選右側，左側維持原捲動位置。JavaScript 語法檢查及 15 個搜尋與拖放測試通過。

第 139 項已在本機完成。以 Esc、滑鼠點擊關閉按鈕或鍵盤啟動關閉按鈕離開 Import Case，焦點都會回到目前 Plan 的 Action。Chrome 已驗證三種方式，關閉後按 Enter 可展開 Action，再按 Tab 可到 Import Case。JavaScript 語法檢查及 15 個搜尋與拖放測試通過。

第 140 項已在本機完成。開啟 Import Case 時記住 Plan 主列表的位置，關閉回到同一個 Plan 時還原到可捲動範圍內，焦點回到 Action。Chrome 實測直接按 Esc 還原到 650 px、切換來源後關閉還原到底部 796 px、匯入後關閉還原到 370 px，並確認切換 Plan 後使用新 Plan 自己的位置。JavaScript 語法檢查與 15 個搜尋及拖放測試通過。

第 141 項已在本機完成。Import Case 左側初始沿用 Plan 主列表的搜尋詞與搜尋結果收合狀態，開啟後兩者各自保留。Chrome 已驗證原本無搜尋及已有搜尋詞兩種情境，也驗證切換來源、匯入與關閉後，主列表恢復原搜尋結果、收合狀態及捲動位置，焦點回到 Action。JavaScript 語法檢查與 15 個搜尋及拖放測試通過。

第 142 項已在本機完成。Import Case 左側起始沿用主列表的選取與 Shift 範圍起點，後續選取獨立。關閉回到同一個 Plan 時保留仍存在的原選取項目與 Case 預覽。Chrome 已驗證單選、混合批次選取、切換來源、完成匯入，以及外部刪除已選 Case 和資料夾後僅保留其餘項目。JavaScript 語法檢查與 15 個搜尋及拖放測試通過。

第 143 項已在本機完成。Import Case 左側開啟時複製主列表的資料夾展開狀態。手動展開或收合 BMC 與子資料夾、拖入資料夾後自動展開，都只影響匯入視窗。Chrome 已驗證切換來源、搜尋與清除搜尋、實際拖放、關閉與重新載入後的狀態。JavaScript 語法檢查和 16 個搜尋及拖放測試通過。

第 144 項已在本機完成。開啟 Import Case 時，左側以主列表第一個可見的 Folder 或 Case 定位，部分露出的列也計入，右側來源清單從頂端開始。Chrome 已驗證 Case、資料夾、搜尋結果、收合的 BMC 及清單底部。另在測試中將目的 Case 列由 28 px 加高至 42 px，確認仍定位到同一列。關閉後主列表回到原位置，焦點回到 Action。JavaScript 語法檢查與 16 個搜尋及拖放測試通過。

第 145 項已在本機完成。Import Case 左側目的清單與右側來源清單各自搜尋，沒有匹配項目時只顯示 No Test Case，隱藏 BMC 根列。匹配空資料夾時保留該資料夾及其路徑。Chrome 已驗證無結果時無法從右側拖出或向左側放入，清除搜尋後兩側恢復根列。由 Plan 整本匯入 55 個資料夾與 2 個 Case，由 Repository 匯入 3 個資料夾與 72 個 Case。JavaScript 語法檢查與 16 個搜尋及拖放測試通過。

第 146 項已在本機完成。Plan 和 Repository 主列表搜尋無匹配時均只顯示 No Test Case。清除搜尋後恢復 BMC 根列、原本的收合狀態與對應項目。Chrome 已驗證兩頁皆可搜尋到 Case 或空資料夾，亦已回歸驗證 Import Case 左右清單與兩種來源的整本匯入。JavaScript 語法檢查與 16 個搜尋及拖放測試通過。

第 147 項已在本機完成。Plan 與 Repository 主列表搜尋無結果時停用 Delete，保留原有選取。Chrome 已驗證單選 Case、混選 Case 與資料夾，清除搜尋後的反白和刪除確認名單均與搜尋前一致。JavaScript 語法檢查與 16 個搜尋及拖放測試通過。

第 148 項已在本機完成。Plan 與 Repository 主列表在搜尋期間共用相同判斷：只要有已選項目未顯示，就停用 Delete 並保留選取。Chrome 已驗證部分、全部與無選取項目被隱藏的情況，清除搜尋可恢復原選取，重新點選可見項目後的刪除確認也只列出新選取。JavaScript 語法檢查與 16 個搜尋及拖放測試通過。

第 149 項已依使用者確認的共通規則完成。Plan 與 Repository 主列表允許直接選取後使用 Action。要搜尋時，點選搜尋欄或用鍵盤移入即清除該列表的選取與 Shift 範圍起點。搜尋後重新選取，再使用 Action；清除搜尋詞也不恢復舊選取。此規則取代第 147、148 項中「搜尋時保留原選取」的決策。

Import Case 左右兩側各自套用同一規則。右側重設選取時同步重設 Selected 數量；左側搜尋不影響右側選取與上次 Imported 結果。開啟或重繪視窗時的自動聚焦保留既有選取，主列表與匯入目的清單仍各自獨立。這也取代先選來源再搜尋仍可沿用該批次的舊流程。

Chrome 已驗證兩個主列表直接操作、滑鼠與鍵盤進入搜尋、清空查詢、重新選取後的刪除確認與實際搬移。原本同時選取 Probe 與 Empty，搜尋後重新選取 Probe 拖到 BMC，兩頁都只移動 Probe。也以 Repository 與 Plan 來源驗證匯入兩側的選取、數量及實際匯入內容。JavaScript 語法檢查與 16 個搜尋及拖放測試通過。

版本採用流程已用 Chrome 與隔離資料驗證。兩個 Plan 從同一版本開始，Repository 連續 Replace 兩次。Plan A 的 Check Version 顯示兩筆待採用變更，Update 可檢視逐版摘要、Diff 與完整歷史。取消保留舊版，確認後重新載入顯示 Up to date，Case History 由一版增加到三版。已讀回核對程式內容、相容的自訂參數、Name Note，以及仍在原版的 Plan B。相關後端測試共 39 個通過。

第 150 項已在本機修正。Replace 從外部檔案更新 Repository，Update 從 Repository 更新指定的 Plan 副本，採用時同步來源名稱、程式與版本，保留 Name Note 與相容的 Plan 參數。確認視窗顯示名稱變更；若新名稱、Name Note 與版本組合已存在，會拒絕整筆更新。對已採用相同程式及版本、顯示名稱仍舊的副本，Check Version 會顯示 Repository name update available，可透過 Update 單獨補正名稱。

隔離 Chrome 已驗證兩次 Replace、採用前取消與確認、重載後列表與預覽顯示新名稱、搜尋、Case History、舊副本名稱補正及另一個 Plan 維持舊版。64 個相關後端測試通過，含新名稱衝突時保留原程式與舊名稱，以及補正名稱時保留參數與歷史版本。JavaScript 語法檢查通過。

Plan 配置流程已用隔離 Chrome 驗證。Copy Case 在同一資料夾建立獨立 ID 的副本，帶入來源程式、採用版本與當下的自訂參數。兩筆的 Name Note 與參數可獨立修改，取消會保留原值，重複註記會提示衝突，重新載入後仍能讀回各自的設定。35 個相關後端測試通過。

第 151 項已在本機完成。Copy Case 成功後，列表單獨選取新副本並將焦點移到該列，預覽、Parameters、Edit Case Note 和 Delete 都指向新副本。若目前搜尋條件仍能找到副本，保留搜尋；若新註記使副本不符合條件，會清除搜尋並展開到副本所在位置。

測項列表的搜尋一律只比對 Case。Plan、Repository 與 Import Case 左右清單都只顯示符合條件的 Case 及其上層路徑。只符合資料夾名稱時顯示 `No Test Case`，清除搜尋後恢復原樹狀清單。介面名稱統一為 `Case Note`，Action 選項為 `Edit Case Note`，既有註記沿用原資料欄位。

第 152 項已在本機完成。Repository 的 Add Test Case 在目的資料夾內比對現存 Case 的完整來源文字。相同時沿用既有 ID，該檔顯示 Already exists 並計入 skipped，其餘檔案繼續處理。隔離 Chrome 驗證 A、B、C 第一次只有 B 失敗，修正後重選三檔，只新增 B；再次重送三檔全數略過。重載後 Repository 與 Plan 匯入來源各只有一筆 A。另以 API 驗證跨資料夾及同名不同內容仍可新增。

已接續驗證 Plan 測項異動對既有 Task 的影響。兩個 Task 引用同一 Case，一個已有 PASS 和 Log，另一個尚未執行。修改參數、採用 Repository 新版後，已執行者保留原結果及 Log，重測原因依序累積 Parameter Modified 和 Case Modified；未執行者維持 TBD。Execution 可讀取重測原因，完成重測後提示清除。同一 Plan 有其他 Case 正在執行時，實測其參數唯讀，未執行中的 Case 仍可儲存參數，刪除與版本採用受到執行鎖保護。刪除前確認視窗列出兩個受影響的 Task，取消保留資料，確認後兩個 Task 均保留，只移除該 Case 的範圍成員與當前結果，另一筆 Case 的 Log 仍可讀取。本流程沒有新增待決項目。下一個大方向為沿批次與跨頁操作核對 Activity Log。

第 153 項已在本機完成。Repository 或另一個 Plan 匯入至 Plan 時，每筆實際寫入的 Case 以 Add Case 或 Overwrite Case 記錄當時的來源與目的完整路徑。批次內先新增再覆寫同一個 Case 會留下兩筆明細；略過、取消及失敗的項目不產生寫入紀錄。Activity Log 保留操作時間、operator 與參數變更。舊紀錄依原有資料呈現。

隔離 Chrome 已驗證從 Repository 的 BMC/Incoming/Probe 新增到 Plan A 的 BMC/Suite/Probe，再將 Plan B 的 BMC/Lab/Probe 拖到 Plan A 的 BMC/Archive 並覆寫。紀錄的目的地為實際更新的 BMC/Suite/Probe，limit 從 30 變成 60。已核對 Repository 與 Plan 的批次搬移、Sort 與刪除紀錄。本輪測項列表盤點沒有待決項目。

第 154 項已在本機完成。Import Case 的 Case Conflicts 視窗於確認前顯示來源與實際覆寫目標的完整路徑，涵蓋 Repository 與 Plan 來源。多候選選單同時列出版本日期與完整路徑，切換時同步更新覆寫目標。候選在確認前移動或更名導致路徑改變，會重新顯示衝突。批次內尚待建立的候選依實際落點、合併規則與目的資料夾名稱顯示。

以隔離 Chrome 驗證 Plan B 的 BMC/Lab/Probe 拖到 Archive，確認前顯示 Plan A 的 BMC/Suite/Probe，覆寫後該處 limit 從 30 變成 60；取消及略過保留原資料與紀錄。另以 Repository 的兩個候選版本驗證選擇 Suite 或 Archive 時的日期與路徑、實際寫入位置，並以 API 驗證巢狀同名資料夾合併時的路徑。沒有待決項目。

## 原交接起點（第 101 項）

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

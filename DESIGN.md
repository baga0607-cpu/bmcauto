---
name: BMC Agent
description: A file navigator workbench for local BMC test engineering.
colors:
  ground: "#f5f7fa"
  surface: "#ffffff"
  info-bg: "#e9ecf1"
  info-divider: "#b5c1cf"
  layer: "#edf1f6"
  heading-ink: "#1e3652"
  ink: "#203448"
  muted: "#4e6475"
  time-ink: "#5f7286"
  action-ink: "#456489"
  line: "#d7dfe8"
  accent: "#2358b8"
  selected: "#e8effc"
  good: "#176341"
  good-bg: "#eaf5ed"
  bad: "#a32632"
  bad-bg: "#fceef0"
  warn: "#77520a"
  warn-bg: "#fff4d9"
  dark-ground: "#15202d"
  dark-surface: "#1b2939"
  dark-layer: "#233448"
  dark-ink: "#e8eff8"
  dark-muted: "#b1c0d2"
  dark-line: "#3a4d64"
  dark-accent: "#a6c5ff"
  dark-selected: "#294365"
  dark-good: "#9cd8b0"
  dark-good-bg: "#203c31"
  dark-bad: "#ffacb5"
  dark-bad-bg: "#482c37"
  dark-warn: "#f6d081"
  dark-warn-bg: "#403825"
  dark-primary-text: "#142030"
typography:
  headline:
    fontFamily: "Segoe UI, Arial, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-.02em"
  title:
    fontFamily: "Segoe UI, Arial, sans-serif"
    fontSize: "1.2rem"
    fontWeight: 600
  body:
    fontFamily: "Segoe UI, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Segoe UI, Arial, sans-serif"
    fontSize: ".9rem"
    fontWeight: 600
  code:
    fontFamily: "Consolas, Courier New, monospace"
    fontSize: ".86rem"
    lineHeight: 1.6
rounded:
  control: "6px"
  compact: "4px"
spacing:
  control-gap: "8px"
  field-gap: "18px"
  section-gap: "24px"
  desktop-inset: "32px"
  mobile-inset: "16px"
components:
  button-primary:
    backgroundColor: "{colors.action-ink}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
    padding: "8px 12px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.action-ink}"
    rounded: "{rounded.control}"
    padding: "8px 12px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "9px 10px"
  navigation-selected:
    backgroundColor: "{colors.selected}"
    textColor: "{colors.accent}"
    rounded: "{rounded.control}"
    padding: "9px 10px"
  status-passed:
    backgroundColor: "{colors.good-bg}"
    textColor: "{colors.good}"
    rounded: "{rounded.compact}"
    padding: "3px 7px"
  container:
    backgroundColor: "{colors.ground}"
    rounded: "{rounded.control}"
    padding: "20px"
---

# Design System: BMC Agent

## Overview

**Creative North Star: "File navigator workbench"**

Cool navigation ground and a clear working surface support dense engineering tasks. Restrained blue selections and thin separators make ownership and current location visible.

Compact labelled controls, searchable lists and progressive detail define the visual character. The operating system font stack is intentional under the established Operate direction.

**Key Characteristics:**
- Persistent ownership and location
- Compact labelled controls
- Paired light and dark semantic colors
- Flat panes with restrained selected states

## Colors

**深色代表操作、淺色代表資訊、白色承載內容。**

工作台各頁、側欄、對話框、浮窗及新匯出的獨立 HTML 報告和 Test Log 都把焦點框畫在元件邊界內。工作台使用 2px 內框，保留鍵盤焦點提示。緊貼分欄邊界的搜尋欄聚焦後四邊完整，按鈕與勾選框使用對比色，元件尺寸不變。

| 角色 | 桌面亮色 | 用法 |
| --- | --- | --- |
| 操作 | 藏青 `#456489` | 主要操作採藏青底白字。次要操作以藏青色文字或框線標示。 |
| 資訊 | 淡藏青 `#E9ECF1` | 表頭、分組標題、摘要、版本與計數資訊。色值來自藏青色 12% 與白色 88%。 |
| 內容 | 白色 `#FFFFFF` | 工作區、表格資料、測項清單、預覽、Log 與表單。 |

Dashboard 與 Task 使用淡藏青表頭，Project 與 Connection 用於分區標題，測項庫用於 Toolbar 分組與版本資訊，Scope 與 Import 用於選取數量。Report 以淡藏青區隔展開的 Plan 摘要、報告摘要與表頭。特定操作、選取狀態、測試判定、警示及深色模式沿用各自的語意配色。

Action Ink identifies text actions and links. Workbench Blue marks focus and filled primary controls. Selection Wash identifies selected navigation, the active case, running status and informational surfaces.

Working Surface supports the workspace, forms and logs. Information backgrounds distinguish summaries and table headings from content. Layer supplies hover and pending states. Ink, Muted Ink and Separator distinguish content, supporting text and boundaries.

Navigation Ground supports navigation, forms, table headings and logs. Working Surface supports the main pane and controls. Layer supplies hover and pending states. Ink, Muted Ink and Separator distinguish content, supporting text and boundaries.

### Semantic states

Good, bad and warn foreground/background pairs accompany Passed, Failed and stale/caution labels. Dark counterparts retain the same semantic roles. Dark primary buttons use the dedicated dark-primary-text foreground. Frontmatter is normative; CSS properties select the active theme.

**The Selection Coherence Rule.** The highlighted source or evidence row always describes the adjacent detail pane. Scope checkboxes remain a separate selection.

## Typography

Segoe UI with Arial and sans-serif fallbacks is the shared interface face. Consolas with Courier New and monospace fallbacks is reserved for Python source and logs. System interface typography is permitted for this Operate surface.

Headline identifies pages, title identifies sections and label identifies editable fields. Mobile page headlines become 1.55rem. Supporting text uses .9rem and 1.55 line height. Status labels use .82rem and table headings .86rem. Prose is capped at 72ch. Numeric tables and counts use tabular figures. There is no separate display treatment.

### 全平台字色與字重（2026-12-15）

| 亮色介面文字 | 色碼 | 用途 |
| --- | --- | --- |
| 標題 | `#1E3652` | 頁面、視窗與預覽標題。Plan、Execution 頁首使用 `#102A43` |
| 主要文字 | `#203448` | 測項名稱、資料夾、表格內容、選單項目 |
| 次要文字 | `#4E6475` | 測項編號、欄位說明、Project 群組 |
| 輔助資訊 | `#5F7286` | 修改時間、耗時、Log 時間 |
| 操作文字 | `#456489` | 一般文字按鈕。Plan、Execution 主頁使用 `#004280` |

一般測項、時間和說明用 400。下拉選單選項用 500。標題、資料夾、按鈕、群組名稱、正在預覽的測項名稱和統計數字用 600。700 留給 Final Result 等重要結果。取消 650。預覽標題內連續顯示的編號和名稱共用標題樣式。列表中的編號維持 400。

工作台共用 workbench.css 的字色及字重變數。報告與 Log 的獨立 HTML 內嵌同一組色值及字重。深色模式依背景調整對比，反白、停用、確認與危險操作保留專用配色。判定色與 Log 紅橘提示色維持原規則。

## Layout

A sticky global bar (62px) precedes a two-pane shell on Project routes, with navigation (260px) and a flexible workspace. Projects, global Tasks and Test Case Repository use a full-width workspace without that sidebar. Navigation scrolls independently. Desktop workspace padding is 26px 32px 50px. Breadcrumb/path navigation is deferred across all routes by the 2026-10-16 user decision.

Detail panes split a case browser (minimum 240px, 36%) from an editor. Two-column fields use the field-gap token. At 1100px navigation becomes 230px, workspace padding becomes 24px and fields become one column. At 760px the shell stacks, navigation becomes a toggled 280px overlay and workspace padding is 20px 16px 40px. Headings stack and case lists are capped at 240px. Tables scroll horizontally. Standard controls have minimum heights of 36px desktop and 40px mobile; compact controls use 30px and 36px.

## Elevation & Depth

Resting work surfaces use tonal differences and single-pixel separators. Toasts, dialogs and the mobile navigator share the overlay shadow in the sidecar. Dialog backdrops dim the workspace. Button and link color transitions run for .16s with ease-out only without a reduced-motion preference.

**The Flat Workspace Rule.** Resting work panes use tone and thin separators; shadows identify transient overlays.

## Shapes

Controls, split panes, notices and overlays share the control radius. Status badges and the brand tile use compact rounding. Table and tab boundaries remain straight. Inline SVG line icons complement visible labels or accessible names.

## Components

### BMCAgent 主側欄、Plan 與 Execution 配色（2026-12-16）

主側欄採深藍底（#00335F），BMCAgent 以白色 B 和橘色電路節點為標誌。點擊標誌可切換展開與收合。滑鼠進入導覽區或鍵盤聚焦連結時，側欄從 58px 覆蓋展開至 192px，顯示品牌與入口名稱，保留工作區位置。Esc 可收合。一般連結移入採中藍底（#1567A6），目前入口維持橘底白字、加粗圖示與 aria-current。

Plan 亮色模式使用研華藍（#004280）及深藍標題（#102A43）。一般操作與 Parameters 白底藍字，移入時藍底白字。Create Plan、Import Case 藍底白字，移入時白底藍框藍字。Delete 用紅色（#AE2838）反色。鍵盤焦點顯示內框。停用操作維持灰色。

Test Step、Python Code、Parameters 和 Edit Name Suffix 均高 24px。Test Step 和 Python Code 無框及無底線，亮色模式下未選取時採白底藍字，滑鼠移入或選取後為研華橘（#F39800）底白字。移入另一個按鈕不切換內容，兩者可同時顯示橘底，以字重及 aria-pressed 區分目前檢視。Parameters 保留藍框及反色。橘白對比約 2.26:1，低於一般文字 4.5:1。根目錄預設與一般資料夾同底色。資料列移入用 #F2F8FC，已選列維持 #C6E1F5。Update 橘色圖示移入時轉藍底白圖示。深色模式以深色表面與淺色操作文字反色。共用對話框和 Task Info 內部導覽沿用原設計。

Execution 的一般操作採白底研華藍字（#004280）。移入或鍵盤聚焦 Clear selection、Settings、選單命令、Resume monitoring、Retry、Parameters、Report 或 Export Log 時，改為藍底白字。Run 和 Submit response 平時藍底白字，Stop 平時紅底（#AE2838）白字。移入或鍵盤聚焦這三個按鈕時，改為白底，文字、圖示與框線沿用原底色。停用時維持灰色。鍵盤焦點框位於內側。

支援自訂原生選單時，Task 和測項篩選選單的選項至少高 34px。未選取的選項在移入或鍵盤聚焦時採藍底白字，目前選項維持淺藍底（#C6E1F5）、深色文字與右側勾號。

根目錄預設與一般資料夾同底色。一般測項與資料夾移入時採 #F2F8FC。FAIL、C-PASS 和 Block 列移入時保留原判定底色的 80%，混入 20% 移入色。目前預覽列固定使用 #C6E1F5，執行勾選本身不另加底色。判定圖示按鈕移入或鍵盤聚焦時，以判定色為底，圖示同步反白。深色模式使用對應的深色底與淺色文字反色。

### Plan 與 Repository 工作區（2026-12-15）

Plan 保留獨立入口。先搜尋或選取 Project，再選 SKU。每個 Project 可有多個 SKU，每個 SKU 最多一份 Plan。各 Project 記住上次選取。已有 Plan 時顯示名稱、Edit Plan 鉛筆及 Plan Activity Log。尚無 Plan 時只需透過 Create Plan 填寫名稱，建好後才能匯入測項，再編輯該 Plan 的 Parameters。EVT、DVT、PVT 和 Regression 共用一份 Plan，各 Test Task 透過 Scope 選擇執行範圍。

Plan 頁首 Project 和 SKU 等寬、同高 28px。滑鼠點擊時無框，鍵盤操作顯示內側焦點框。選單至少與欄位等寬，遇長名稱可延伸到 32rem 或視窗寬度 54% 的較小值。每列 34px，過長時省略並提供完整名稱提示。已選項目採淡藍底深色字與右側勾號，滑鼠移入其他項目時採研華藍底白字。Project 保留搜尋、方向鍵、Enter 選取與 Esc 還原，Tab 移到 SKU。左欄測項搜尋框的 2px 焦點框畫在欄位內側，縮窄左欄時四邊仍完整。

沿用 PlanSKU，以 Project 和 SKU ID 一起檢查占用。新建 Plan 須指定已儲存的 SKU。舊 Plan 缺少有效關聯時，透過 Unassigned 選項開啟，由使用者補綁。禁止依名稱自動配對。Edit Plan 可改名，或在確認後更正到同專案的空缺 SKU。其他人已變更原關聯或占用目標時回傳 409。已關聯的 SKU 禁止移除。更正時保留 Plan ID、測項、參數、Task 名稱、Scope 與歷史執行證據，Test Task 依目前關聯顯示 SKU，保留原有名稱預約。Plan Activity Log 記錄 SKU 異動，執行鎖仍生效。

左側搜尋欄右方是 Import Case。選取根目錄或單一資料夾才能匯入。匯入圖示的箭頭向下進入框內，Execution 匯出 Log 的箭頭向上離開框內。工具列內容寬度不足 270px 時，Import Case 縮為純圖示。

搜尋欄下方的 New Folder、Rename、Sort、Copy Case、Check Version、Case History、Delete 固定單列。寬度足夠時顯示圖示及文字，否則七顆一起改成純圖示。調整視窗、拖曳分隔線或改變複選數量時重新判斷。純圖示按鈕保留無障礙名稱及滑鼠提示。Check Version 檢查整份 Plan，Case History 對應預覽測項，Delete 複選時在文字或提示中顯示數量。右側以 Test Step 及 Python Code 頁籤切換內容。Case ID、Version 與有值的 Feature ID 同列。

Repository 保留搜尋框與 Toolbar。按鈕右側實心三角形為 16 × 16 px，收合朝右，展開朝下。浮動選單各組等寬，左緣對齊測項樹，最多 800 px，右側至少留 16 px。工具列命令不顯示滑鼠停留提示。

| 群組 | Repository |
| --- | --- |
| Organize | New Folder、Rename Folder、Sort、Delete |
| Test Case | Add Test Case、Replace Test Case |
| Version & View | Show Python Code、Show Test Step |
| History | Repository Activity Log、Case History |

Plan 頁首的 SKU 選單和 Execution 頁首的 Task 選單共用字級。目前選值為 15px、字重 600，SKU 選項為 14px、字重 500。Execution 選單展開後 Project 與 Task 皆採 14px。Project 群組名稱為灰藍色（#4E6475）、字重 600，Task 選項縮排顯示，採深藍灰（#203448）、字重 500。支援自訂原生選單時，過長的 Task 名稱收合時以省略號結尾，展開時完整換行。Execution 標題採深藍色（#102A43）、22px、字重 600，右方以 1px 細直線與 Task 選單分隔。Task 選單下方顯示 Project、SKU 與 1BMC/BMConf。依 Task Info 的 FW Package 元件名稱讀取版本，缺少的值顯示「—」。選單右側緊接無框圖釘 Add to List，空心表示未釘選，實心表示已釘選，移入時維持原樣。頁首右側為 Settings 下拉選單，依序提供 Scope、Connection、DUT Config。

頁首下方為全寬多任務監控區（Task Results）。第一列固定顯示目前 Task，採淡藍底 #E4F0F9。其餘列按釘選順序排列，最後暫列未釘選的 Waiting 和 Interrupted 任務，同一 Task 只出現一次。取消釘選後，當前列保留到切換為止。點 Task Name 可切換任務。Task 選單和釘選清單共用本機瀏覽器的儲存空間，重開仍保留，已移除的 Task 不再顯示。

等待人工輸入時顯示 Waiting 和鈴鐺，Sidebar 的 Execution 紅色徽章只統計待回覆任務。點 Waiting 才切換 Task 並定位輸入框。Sidebar 的 Notifications 分別設定桌面通知、提示音與重複間隔。頁面重新載入後沿用後端正在執行的工作。

同一 Plan 的 Task 可在資源未重疊時並行。衝突視窗列出被占用的 BMC LAN、DUT OS 或 Console Server 與連接埠，可點選占用資源的 Task。執行時顯示啟動快照的參數。Stop 的確認視窗顯示當前 Task 名稱，只停止該 Task。

服務中斷後顯示 Interrupted，保留資源。Resume 視窗提供 Connection、從 Checkpoint 接續、重跑目前 Case 及略過並判為 Block。無法從 Checkpoint 接續時停用該項。複檢失敗保持中斷並提供 Retry。Connection 只開放連線驗證欄位，資源識別欄位保持唯讀。

監控列高 32px，依序顯示 Task Name、狀態、完成數／總數、百分比、PASS、C-PASS、FAIL、Block、NR 圖示與數量及 Total Duration。省略欄位標題列和進度條。數字預留四位等寬空間，按鈕和數字底色透明，無底線。圖示沿用測項判定底色和移入反白，零筆時相同。窄視窗可省略時間標籤並在監控區內捲動。

以整個 Task 範圍內各測項的最新結果統計。PASS、C-PASS、FAIL 和 Block 計為完成，執行中、等待輸入或中斷中的 Case 均不計入完成或 NR。Task 執行時顯示 Running、Waiting 或 Interrupted，結束後非空且全部完成顯示 Complete，其餘顯示 Stop。百分比四捨五入至整數，空範圍為 0%。Total Duration 沿用各測項有效耗時加總，含執行中的已用時間，無資料顯示 --:--:--。部分重跑、篩選、勾選與收折均不縮小統計範圍。

點 C-PASS、FAIL、Block 或 NR 開啟清單。NR 列出尚未執行的測項。頁首為「判定．任務名稱」，每列為 Case ID 和 Case Name，頁尾為 Close。點 Case Name 才切換至對應 Task，必要時清除阻擋該測項的篩選、展開上層資料夾，定位後在右側顯示該 Case 的 Test Log。此操作保留執行勾選。

Execution 主頁的測項列從左緣起算的 32px 為方塊區，涵蓋完整列高（26px）。方塊維持 17 × 17px，採 1px 細框、4px 圓角，區內留白也能切換單項勾選。點測項名稱或方塊區外的列空白只預覽，鍵盤聚焦也會切換預覽。預覽列用淡藍底（#C6E1F5），名稱字重 600，編號維持 400，不加左框線。

Execution 主頁採用方案 2B。測項名稱後以「 - 」接上 10px、字重 400 的淡灰藍色（#71879F）Name Suffix，無值時省略分隔符。單行空間不足時優先縮短名稱，後綴最多占標題區的 46%。滑鼠停留或右側預覽可查看完整名稱。右側標題的後綴為 13px、字重 400，Test Log 說明列附目前測項的判定文字。

Duration 欄寬 60px，採 11px 等寬數字靠右對齊。Judgement 欄寬 38px，17px 圖示置於 28 × 26px 按鈕內，可用滑鼠或鍵盤開啟 Result Annotation。PASS 用綠勾，NR 用灰色短橫，兩者維持白底。FAIL 用紅色圈叉及淡紅底 #FFE9E9，C-PASS 用橘色警告三角及淡橘底 #FFF0DC，Block 用灰藍禁止符號及淡灰底 #EBEDF1。預覽時以淡藍底優先，保留原判定圖示。Running 用藍紫色時鐘，閒置秒數另列於名稱區尾端。深色模式調整圖示與底色對比。

Execution 主頁、Execution Settings 的 Scope 和 Task Info 的 Scope 共用三態勾選規則。根目錄和資料夾的方塊依所有可選後代測項即時更新，含收折項目。全選為勾號，部分勾選為橫線，未選為空框，無可選測項時停用。點空框或半選方塊會全選，點全選方塊會全部取消。Execution 主頁只計算及操作目前篩選內的測項。兩個 Scope 重開時依已存測項還原三態。Plan 匯入仍允許獨立勾選資料夾以複製結構。

Execution 的 Scope 儲存期間保持視窗開啟，暫停編輯及重複送出。就地更新清單、Run 數量、統計與預覽後關閉視窗，焦點回到原本的 Settings 按鈕，可立即重開選單。寫入失敗時保留勾選。若寫入成功但資料更新失敗，顯示已儲存的訊息及 Retry refresh、Close，重試只讀取資料。

左側工具列上排依序為白底、灰藍細框的測項篩選選單、Clear selection 和 Run。Case 篩選選項字重 500、靠左，支援自訂原生選單時，文字距選項左側 10px，勾號置右。其餘瀏覽器沿用系統原生選單。Clear selection 附清除勾選圖示，較窄或篩選文字較長時縮為 Clear。頁首的 Settings 用兩個上下排列、圓點左右錯開的開關圖示，保留文字及下拉箭頭，與全自動測項齒輪和 Parameters 水平滑桿區分。Run 靠右，空間不足時篩選選單可獨占一行。Run 以半透明底數字顯示目前篩選內的已勾選數，包含收折項目，零筆時停用。

Execution 左欄占 44%，兩欄以一條垂直細線分隔。上排白底，至少 46px，左側 Clear selection 為無框文字按鈕，Run 為研華藍實底，Stop 為紅色。右側測項編號與名稱共用同一段標題，字級 17px、字重 600、行高 24px，無獨立編號標籤。左側清單和右側 Test Log 工具列在同一高度開始。

Test Log 顯示 Live 或實際事件數，無事件時省略數量，超過 100 筆才標示 Latest 100 events。即時與已存預覽維持白底、無內框線。事件文字 13px，時間 12px、灰藍色（#5F7286），兩欄行高均為 20px。FAIL 和 ERROR 用深紅字、淡紅底，C-PASS、Block 和 WARNING 用深橘字、淡橘底。PASS 和 INFO 用一般文字，無底色。Step 標題用原色、字重 600，除首列外每個 Step 上方增加 9px 留白。Final Result 摘要採字重 700並在上方加細線，底色依判定。訊息等級不改變測項結果。讀取失敗顯示錯誤與 Retry。

測項庫的 Parameters 位於預覽窗測項名稱右方，Plan 則置於預覽頁籤列右側。右側 Test Log 工具列在事件筆數或 Live 後顯示目前判定。右端依序為 Report、Export Log。Report 只開啟目前預覽 Task 和 Case 的報告，未預覽時停用。Parameters 留在上方的 Case 標題右側。

三頁只在預覽測項有宣告參數時顯示 Parameters，不附數量或狀態。測項庫提供唯讀預設值，Plan 與 Execution 開啟 Plan 共用設定，Execution 執行中僅可查閱。Parameters、Report 與 Export Log 採白底。Plan 和 Execution 以研華藍（#004280）顯示文字和框線，測項庫使用藏青色（#456489）。滑鼠移入可用按鈕時改為同色底、白字。Export 沿用原有停用規則。

Parameters 視窗的標題為「Parameters · 測項名稱」。依來源宣告順序垂直排列，以細線分隔各參數。參數鍵的底線換成空格，各字首大寫。名稱用粗體，下方依序為用途（description）、輸入欄和較小的灰藍色取值提示（reference）。省略空白說明與欄位標題，畫面不列原始鍵名和型別。測項庫只提供 Close，Plan 與 Execution 沿用 Save 和 Cancel。Save 的提示說明修改適用於該 Plan 使用此測項的所有 Task。

Plan 和 Repository 共用可拖曳的分隔線。扣除 12 px 拖曳區後，左右欄預設為 42 比 58。聚焦分隔線後可用左右方向鍵每次調整 2 個百分點，右欄可調範圍為 25% 至 70%。切換頁面時各自保留比例，重新整理後恢復預設。Repository 保留原有資料夾連動反白。

右側預覽窗和分隔線上緣對齊左側搜尋框，下緣對齊測項樹。搜尋框最寬 360 px，與 Plan 的 Import Case 或 Repository 的 Toolbar 相隔 8 px。空間不足時縮短搜尋框，窄於 220 px 時空欄只顯示放大鏡。Repository 工具列內容寬度不足 195 px 時，Toolbar 從 120 px 縮到 84 px。

Plan 主頁每列 28px，預覽列為淡藍底、粗體名稱，保留自動化圖示、Case ID 與 10px 淡灰藍後綴。點選資料夾只反白該列，保留 Ctrl、Shift 多選及拖曳。右側預覽名稱旁的後綴為空時顯示鉛筆和 Edit Name Suffix，有值時只顯示鉛筆。兩種狀態都保留按鈕的無障礙名稱，滑鼠移入時不顯示提示文字。測項列的 Update 使用靠右的橘色圖示。更新確認視窗仍採用共用頁尾按鈕規格。

### Buttons

Compact labelled controls use separator borders and semibold type. Primary uses accent and surface, with the dedicated dark foreground. Secondary hover uses layer; danger actions use bad text. Disabled controls have .55 opacity. Keyboard focus uses a two-pixel accent outline with three-pixel offset.

#### 頁面按鈕與跳出視窗（2026-12-08）

頁面按鈕依該頁的版面、位置與功能逐項決定。Dashboard 的建立入口、Project Information 的編輯入口及 Plan 工具列的討論均屬各頁設計。Repository 的 Action 已指定為白底黑字、1px 黑框膠囊；展開後使用靠左、整列可點的選單項目，Delete 用危險色文字。

**跳出視窗按鈕與表頭（2026-12-09）。** 對話框、Task Info 彈跳視窗與 Case 浮窗的文字操作鈕採 36px 膠囊，水平內距 14px、間距 8px。英文指令每個單字字首大寫（Show Diff、Add LAN Port），保留 LAN、ZIP 等縮寫及 Case 名稱的原始拼寫。

| 用途 | 平常（底色／字色／框線） | 滑鼠移入或鍵盤聚焦 |
|---|---|---|
| 確定／執行（桌面亮色） | 白底、深綠字與深綠框 `#176341` | 深綠框、深綠底 `#176341`、白字 |
| 取消、關閉、略過、返回及本文輔助操作，如 Show Diff／Hide Diff | 白／藏青 `#456489`／藏青 | 藏青底、白字 |
| 移除、刪除、覆寫或捨棄，如 Remove、Delete、Replace | 白／紅 `#B52C3C`／紅 | 紅底、白字 |

鍵盤聚焦時在按鈕內側顯示 2px 文字色框線，停用操作透明度 55%。分頁、欄位與樹狀圖示保留各自的形狀。視窗內表格的欄位標題列使用淡藏青底 `#E9ECF1`、深藍灰字 `#203448`。單行表頭列高縮為原本的三分之二，一般表頭約 27px，緊湊表頭約 19px。換行時依內容增高。

工作台各頁面與視窗的勾選框共用 17 × 17px、1px 細框和 4px 圓角。亮色模式下，未勾選為白底灰藍框（`#8395A9`），已勾選為藏青底（`#456489`）白勾，半選為同色底白色短橫。鍵盤聚焦時顯示內側焦點框，停用時降低不透明度。系統強制配色時使用原生勾選框。各頁原有的可點範圍與選取規則維持不變。

Add FW Item 與 Add LAN Port 是新增草稿列的藏青色膠囊。未儲存變更視窗的 Back 屬於取消類，使用藏青色膠囊。Connection 的 BMC、Console Server、DUT OS 分組標題使用原生 `<summary>` 展開與收合。

視窗的 Retry 與 Refresh 都採藏青色膠囊。報告編排視窗在每一列保留 Move Up／Move Down 箭頭；跨區按鈕以目的地命名，Reference 與 Report 採等寬藏青色膠囊。

Plan 與 Repository 的 Activity Log 只在 Case 版本更新時將 Case 名稱顯示為藏青色膠囊，開啟截至該次版本的 Case History。僅同步名稱及其他操作以文字顯示。

Task Info（含新增 Task）採置中模態視窗。左側為無圖示的主頁式文字導覽，保留原有的列高、字體、滑鼠移入、目前區段及鍵盤焦點樣式。整片側欄試用原型調亮兩階的藏青色（#456489），一般入口為無框文字連結。右側日期與狀態依表單欄位呈現，既有 Task 透過欄位開啟編輯器並記錄變更原因。頁尾僅在有變更或儲存中顯示狀態。Task Info 寬度上限為 690px。標題上下內距為 6.4px，單列頁尾高約 48.5px。

Task Info 與 Execution 的 Scope 共用無格線、無表頭的列表及全選工具列。兩者沿用測項庫的資料夾縮排、展開箭頭、自動化圖示、測項編號與名稱字型，測項名稱保持單行，批次按鈕與選取數量固定在上方。測項列表在剩餘高度內獨立捲動，長名稱可水平捲動。清單上方保留 8px 留白，單一藏青色文字膠囊寬 56px、高 20px，與選取數量等高。全部可選測項均已選取時顯示 Clear，其餘顯示 All。滑鼠移入或鍵盤焦點時為藏青底白字。

**操作列布局。** 由左至右放執行動作，再放取消或關閉。唯讀視窗可只放 Close。長內容在中段捲動，頁尾持續可見。

| 情境 | 由左至右 |
|---|---|
| 建立或儲存 | Create 或 Save、Cancel |
| 離開有未儲存變更的 Task Info 或 Connection | Back（左下）、Save、Discard |
| 報告下載 | Download（HTML 報告與日誌 ZIP）、Close |
| 版本更新預覽 | Back（左側）、Update · N Cases 或 Replacen · N Cases、Close |
| 刪除確認 | Delete、Cancel；共用確認視窗預設焦點在 Cancel |
| 多筆匯入衝突 | Keep（允許時）、Overwrite、Skip、Cancel |

窄視窗容不下整列文字時改為單欄滿寬。順序依桌面由左至右轉為由上而下，Tab 順序與畫面相同。主要或危險動作即使移到下一列也保留完整文字。

**自動化等級圖示。** Full-Auto 用實心齒輪，Auto 用空心齒輪，Semi-Auto 用實心扳手，Manual 用實心人頭。圖形表示 Case 等級；若所在控制項可點擊，套用對應的按鈕效果，保持實心或空心的區別。

**測項列表（2026-12-15）。** Repository 與 Plan 是清單型；Import Test Cases 的單一來源樹、Task Info Scope、Execution 及 Execution Scope 是挑選型。六個畫面以 Repository 為基準。資料夾為 Segoe UI 14px、字重 600，測項名稱為 Segoe UI 14px、字重 400，測項庫、Plan 與 Execution 預覽中的名稱為 600，皆使用 `#203448`。根目錄總數為 Segoe UI 11.2px，編號為 Consolas 約 12.74px，皆為一般字重、`#4E6475`。編號與名稱相隔 9px，一般列高 28px，Execution 主頁為 26px，每層縮排 9px。六個畫面共用灰藍色（`#587691`）線條資料夾與同色 15 × 15px 自動化等級圖示。各列表沿用實心三角形，資料夾圖示左側可控制收折，圖示與名稱可用於原本的選取操作。見[列表交接紀錄](docs/status/2026-12-10-repository-case-list.md)。 挑選型列表的方塊區及圖示至列尾區切換勾選，兩者之間的縮排與箭頭區控制收折；各區涵蓋完整列高。Import 與兩個 Scope 的測項整列可切換勾選，選取只以方塊表示，列底色僅回應滑鼠移入或鍵盤焦點。Execution 主頁的測項列另依下方預覽規則。Import Test Cases 的來源測項修改時間在清單右側對齊，亮色模式採淡灰藍色（`#5F7286`）與等寬數字。名稱與時間至少相隔 16px，長名稱可換行，時間保持單行。Import 先在 Plan 選目的資料夾，開啟後只顯示來源樹；複製時僅保留勾選的資料夾結構。

### Inputs / Fields

Working surface, separator border and control radius frame inputs. Placeholders use muted and the caret uses accent. Visible labels precede fields, with help after them. Source fields use code typography and horizontal scrolling. Inputs share the keyboard focus outline.

### Navigation

Global links, tree rows and case rows use tonal selection. Tree ownership is indented in 14px increments. Tabs identify selection with accent underline. Tree nodes expose current-page state and case rows expose pressed state. Mobile navigation opens above the workspace.

Project navigation amendment (2026-10-15): the global labels are Projects, Tasks and Test Case Repository. Inside a Project, an inline Project: [dropdown] control precedes Project information, Test Plan, Test Report and Bug List in that order. Selected sections retain the existing tonal selection and current-page state. The default Project view opens Project information; /plans shows the existing Plan list. The /info, /reports and /bugs pages use the existing empty-state treatment pending later design. The Test Plan list omits breadcrumbs, page heading, description and Rename Project / Delete Project controls; Add Test Plan is the sole footer button below the list, including its empty state. Existing Plan detail remains unchanged. Project switching preserves the selected section. Existing Plan and Task deep links remain reachable. This ordinary desktop navigation extension adds no visual tokens or new visual identity.

### Chips

Status badges pair semantic foreground/background colors with compact rounding and semibold type. Pending uses layer and muted; running uses selection and accent; stale uses caution. These indicate state rather than filtering.

### Cards / Containers

Inline forms, empty states and logs use navigation ground and control rounding. Detail panes use separator outlines and an internal divider. Resting containers have no ambient shadow.

### Plan Matrix

The desktop Test Plan list uses columns Plan, total, completed/total, PASS, FAIL, Block, NR and Task count. Task count is an inline expansion control: it reveals a Test Case-by-Task table with a Final column directly below the Plan row. Retain readable status labels, existing semantic styles and table scrolling; missing scope uses a dash. Final and completion follow the current-membership rules in CONTEXT.md, with Block counted as completed. Add Test Plan remains below the list. This increment preserves the existing visual tokens and desktop support scope.

### Plan workspace tree

Plan detail begins with Test Plan: <name>, no description, and Rename / Delete at the right. Below it, the Repository-style tree shares folder/case, Parameters and Actions column alignment and existing controls. Folder collapse and search support navigation; plus opens the Repository copy picker for the selected Plan folder, folder-plus opens a name dialog, and trash requires confirmation. Parameters and source use a resizable side editor with existing Plan locks. Former Plan tabs and top Add / New Task controls are removed; Tasks remain accessible from global Tasks and Matrix columns. Breadcrumbs are deferred throughout the UI. Preserve the incumbent visual tokens.

### Plan source import

Import Test Case in the toolbar replaces folder Add Case icons and the previous Plan .py picker. The dialog selects Repository or a source Project/Plan and presents the target tree left, read-only source tree right. Case and complete-folder drops travel right-to-left only; reverse drops are rejected. Display versions in both lists. Conflict decisions use explicit overwrite/skip or overwrite-update/coexist/skip choices according to identity and version; cancellation makes no changes. Coexisting cases retain their names. Preserve existing tokens, desktop tree styling and clear source/target labels. This supersedes the earlier folder-plus copy-picker guidance.

### Source and evidence split

A searchable case list and adjacent detail pane form the signature component. Its selected row and detail heading identify the same Test Case. Source uses monospace; evidence wraps long lines and scrolls within a bounded region.

## Do's and Don'ts

### Do:

- Do pair foreground and background status colors and retain readable state labels.
- Do preserve visible keyboard focus and reduce motion when requested.
- Do keep selected navigation, selected detail and breadcrumbs coherent.

### Don't:

- Don't use status color as the sole indication of a result.
- Don't add decorative shadows to resting work panes.
- Don't replace labelled engineering controls with unexplained icons.

Task workspace amendment (2026-10-14): global navigation contains Projects and Test Case Repository. Connection settings uses the existing form tokens inside a Task tab, with a disabled fieldset while that Task executes. Other Task environments stay independent.

Desktop-only support amendment (2026-10-14): the user explicitly deferred mobile support. Current design/review targets desktop browser layouts. Historical mobile typography, overlay and breakpoint descriptions above document existing CSS only; they are not current acceptance requirements. Review desktop at 1440x900 and 1920x900. Do not remove existing narrow-width CSS merely to reflect this scope decision.

Task management increment (2026-10-14): global navigation is Projects, Task management and Test Case Repository. The Task information page uses an existing-token table and planned-date Gantt below it. CRUD appears as a labelled form above the list; deletion uses the existing confirmation dialog. Desktop-only; other workbench layout is unchanged.

Repository exclusive function page (2026-10-14): entering Test Case Repository shows its full-width list without the Project navigator. Add imports one .py, View shows metadata/defaults/source read-only, and Remove confirms the selected source version. Removing a Repository row does not change independent Plan copies, source generations, parameters, Task scope or evidence. Returning to the function resets an old preview so the list is the default view.


Home / Projects navigation (2026-10-16): BMCAgent brand links to #/dashboard, which owns the existing all-project list without a sidebar. Projects links to the last valid project ID stored as bmc-last-project in browser localStorage and opens its default information page. Visiting a project or switching the dropdown updates that memory. No selection or deleted remembered project falls back to Dashboard. #/projects resolves the Projects entry for bookmarks. Tasks/Repository unchanged; breadcrumbs and deleted-project fallback use Dashboard. Read-only browser checks passed Home, selection, dropdown, reload persistence, missing-project fallback and global routes.

Test Case ordering (2026-10-19): all case-list views use folder-local natural numeric name ordering by default. A manual before/after drag stores a folder-specific custom order; folder Actions > Resorting restores automatic numbering for direct cases. Repository case-only batches and Plan case/source-case insertion support before/after anchors. Dashed allowed-area frames and active inside/upper/lower-half boxes show placement; self/cycle/locked/reverse-source targets are rejected. Source panes remain read-only. Persistent overrides are additive case_list_orders records, independent of definitions and Task evidence. See docs/status/2026-10-19-case-ordering.md.


2026-10-19 Plan import: hide the left Project navigator for the duration of import mode and give its width to the target/source workspace. Restore it whenever import mode ends, including source Close and current Case View.

2026-10-19: Case-list Actions and folder toggles scale within their existing layout boxes; preserve row/column dimensions and Parameter controls. See docs/status/2026-10-19-case-list-buttons.md.

2026-10-19: Top-level Tasks uses Schedule (default, timeline) and My Task (all-task list pending ownership) tabs. See docs/status/2026-10-19-task-workspace-tabs.md.


## Navigation update — 2026-10-20

Use a persistent 260px left sidebar and flexible right workspace on desktop. No top global navigation. Sidebar contains non-linked BMCAgent brand, Dashboard children (Project list, Task timeline), searchable Project selector with information link and Plan/Execution/Report/bug children, then Case Repository. Language and theme controls remain at the bottom. This supersedes earlier contextual sidebar visibility and import hiding rules. See docs/status/2026-10-20-sidebar-layout.md.


## Project Information — 2026-10-21

Four local sections: Basic information, Product specifications, SKU comparison, Source document. Use category selection rather than a single long form for 28 requirement categories. Keep source wording and user-entered values intact. SKU values are independent and blank means unspecified. Project information is reference data, not Task connection or executable test settings. Future import boundary and source mapping: docs/status/2026-10-21-project-information.md.

Task List / My Task refinement (2026-10-27): use Schedule-density tabs, compact 6px/12px table cell padding and tight secondary text. Keep ten fixed column ratios and a 1100px horizontal-scroll minimum; sticky 40px headings sit inside a viewport-filling scroll surface ending 24px above the viewport bottom. Visible/total count sits beside search. Preserve theme tokens, variable height for long content, keyboard access and Status menu containment.

Task Info unification (2026-10-27): Plan and Test types share the Plan-style information grid, Notes, Edit and History under the global Task function only. Schedule names enter that page; execution routes retain their operational tabs without the Task Info wrapper.

Task table editing (2026-10-27): fixed ten-column table now shows Task, Type, Status, Assignee, Project/SKU, two Plan dates, two Actual dates and Working days. Inline-looking keyboard-focusable controls open field dialogs on double-click or Enter/Space/F2. Keep compact styling, native dialog focus, visible errors and original execution locks. Removed Scope/Execution/Actions columns.

Task references and firmware (2026-10-27): Task table ten-column order is Task, Status, Assignee, iDesign ID, FW Package, four Plan/Actual date fields, Days (Actual/Plan). Request ID is the link text; separate pencil controls edit references and Test-only firmware lists. Task Info includes the same widgets. Component/Version draft rows can be added/removed; native dialog/form focus and errors remain.

Task metadata interaction correction (2026-10-27): remove pencil controls; Task Info uses its full Edit mode, table uses double-click fields. Default FW editor rows are BL/1BMC/BMConf. Table renders two-line 1BMC/BMConf summary with complete native hover text; Task Info shows full details. Empty preset versions are optional placeholders, without data migration.

Task row height (2026-10-27): all Task List/My Task data rows use 61px, matching the pre-change Test Task rows. Header layout is unchanged; firmware keeps two lines, bounded long text uses ellipsis/full tooltips, and Status may wrap within the fixed row.

Task column refinement (2026-10-27): follow Schedule with primary Task Name and secondary Assignee / Status text. Remove separate assignment/status columns and Status filter entirely. Eight fixed columns remain; 61px data rows persist. Secondary assignment/status text retains inline double-click/keyboard editing without visual button chrome.

Report presentation (2026-10-28): Project Report uses the same Plan overview, result counts and expandable Task matrix as the Plan page, replacing the old report tables. Existing Plan navigation remains.


## Report tree (2026-10-28)

Report shows compact expandable Plan rows with indented Task rows and overview statistics; the Task matrix remains available. No Create action. Select Report reveals checkboxes, Cancel resets them, Generate Report downloads the selected scope. Selection supports multiple Plans; whole-Plan selection checks/disables children and partial selection uses an indeterminate parent. Export errors preserve selection. Keep existing light/dark tokens and table overflow behavior. Plan editing remains on Plan. See docs/status/2026-10-28-report-tree-export.md.


## Report / Reference dialog (2026-10-28)

Generate Report opens a protected native dialog with vertically stacked Report Area and Reference Area lists. Keep the workbench surface/ground, thin separators, compact draggable rows and light/dark tokens. A drag grip, before/after placement cues, empty drop target, up/down buttons and move-to-area controls support ordering and keyboard operation. Show Plan context beneath Task names and All Tasks beneath selected Plans. Report Area cannot be empty. Preserve the arrangement on export failure; show errors only in the dialog. Group same-Plan Tasks per area using Task Matrix rules, independent of drag order. See docs/status/2026-10-28-report-reference.md.


## Test Case PDF block (2026-10-28)

Match the user's Worksheet 1: Case Name/Result header; Description; Detail Test Method with three columns Step/Criteria/Result; Task Name, FW Package, DUT Configuration, Tester, Execution Date below. Missing values use —; DUT Configuration has no value. Keep manual/rerun notes and attachment hints below the fields. Long tables repeat headings and can split inside rows without truncation. Report/Reference selection UI unchanged.


## Source creation timestamp (2026-10-28)

Keep existing compact secondary timestamps under Test Case names, but render source_created_at rather than the internal import generation. Task scope header is Created at. Unknown time is —. Preserve existing local date/precision treatment and themes; import-source and conflict choices follow the same rule.


## Task Info sections (2026-10-28)

Task Info nests Content, Scope, Connection, DUT Config, Note & History tabs below the Task identity. Scope/Connection/DUT Config appear only for Test Tasks; Plan Tasks have Content and Note & History. Preserve the existing understated underline tab system. Content owns setup metadata; Note & History owns notes and the history table. Shared metadata editing keeps its draft when switching those two tabs and reveals the appropriate panel on validation. Scope/Connection are read-only until Edit, use their existing APIs, and retain execution locks. DUT Config shares its view with Execution Settings. Get DUT Config reads the saved Task Connection and appends a timestamped inventory with 18 summary fields, sources, warnings and expandable details. Earlier captures remain available. A Plan execution lock allows viewing only. Case reports remain independent of Task captures. Tabs use keyboard arrows/Home/End and labeled panels.

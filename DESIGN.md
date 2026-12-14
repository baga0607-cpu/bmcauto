---
name: BMC Agent
description: A file navigator workbench for local BMC test engineering.
colors:
  ground: "#f5f7fa"
  surface: "#ffffff"
  layer: "#edf1f6"
  ink: "#162537"
  muted: "#526477"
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
    fontWeight: 650
    lineHeight: 1.25
    letterSpacing: "-.02em"
  title:
    fontFamily: "Segoe UI, Arial, sans-serif"
    fontSize: "1.2rem"
    fontWeight: 650
  body:
    fontFamily: "Segoe UI, Arial, sans-serif"
    fontSize: "14px"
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
    backgroundColor: "{colors.accent}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
    padding: "8px 12px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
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

### Primary

Workbench Blue identifies actions, links and focus. Selection Wash identifies selected navigation, the active case, running status and informational surfaces.

### Neutral

Navigation Ground supports navigation, forms, table headings and logs. Working Surface supports the main pane and controls. Layer supplies hover and pending states. Ink, Muted Ink and Separator distinguish content, supporting text and boundaries.

### Semantic states

Good, bad and warn foreground/background pairs accompany Passed, Failed and stale/caution labels. Dark counterparts retain the same semantic roles. Dark primary buttons use the dedicated dark-primary-text foreground. Frontmatter is normative; CSS properties select the active theme.

**The Selection Coherence Rule.** The highlighted source or evidence row always describes the adjacent detail pane. Scope checkboxes remain a separate selection.

## Typography

Segoe UI with Arial and sans-serif fallbacks is the shared interface face. Consolas with Courier New and monospace fallbacks is reserved for Python source and logs. System interface typography is permitted for this Operate surface.

Headline identifies pages, title identifies sections and label identifies editable fields. Mobile page headlines become 1.55rem. Supporting text uses .9rem and 1.55 line height; status labels use .82rem and table headings .86rem. Prose is capped at 72ch. Numeric tables and counts use tabular figures. There is no separate display treatment.

## Layout

A sticky global bar (62px) precedes a two-pane shell on Project routes, with navigation (260px) and a flexible workspace. Projects, global Tasks and Test Case Repository use a full-width workspace without that sidebar. Navigation scrolls independently. Desktop workspace padding is 26px 32px 50px. Breadcrumb/path navigation is deferred across all routes by the 2026-10-16 user decision.

Detail panes split a case browser (minimum 240px, 36%) from an editor. Two-column fields use the field-gap token. At 1100px navigation becomes 230px, workspace padding becomes 24px and fields become one column. At 760px the shell stacks, navigation becomes a toggled 280px overlay and workspace padding is 20px 16px 40px. Headings stack and case lists are capped at 240px. Tables scroll horizontally. Standard controls have minimum heights of 36px desktop and 40px mobile; compact controls use 30px and 36px.

## Elevation & Depth

Resting work surfaces use tonal differences and single-pixel separators. Toasts, dialogs and the mobile navigator share the overlay shadow in the sidecar. Dialog backdrops dim the workspace. Button and link color transitions run for .16s with ease-out only without a reduced-motion preference.

**The Flat Workspace Rule.** Resting work panes use tone and thin separators; shadows identify transient overlays.

## Shapes

Controls, split panes, notices and overlays share the control radius. Status badges and the brand tile use compact rounding. Table and tab boundaries remain straight. Inline SVG line icons complement visible labels or accessible names.

## Components

### Plan 與 Repository 工作區（2026-12-14）

兩頁 Toolbar 右側與資料夾共用 16 × 16 px 的實心三角形。收合時朝右，展開時朝下。窄欄保留右側三角形。

兩頁使用白底、搜尋框與 Toolbar。工具列命令不顯示滑鼠停留提示。浮動選單各組等寬，左緣對齊測項樹，最多 800 px，右側至少留 16 px。兩顆預覽按鈕名稱固定，重複點選維持該檢視。無可預覽測項時停用。Parameters 依目前預覽測項的參數顯示。

| 群組 | Plan | Repository |
| --- | --- | --- |
| Plan | Add Plan、Edit Plan | 無此群組 |
| Organize | New Folder、Rename Folder、Sort、Delete | New Folder、Rename Folder、Sort、Delete |
| Test Case | Import Case、Parameters、Copy Case | Add Test Case、Replace Test Case、Parameters |
| Version & View | Check Case Version、Show Python Code、Show Test Step | Show Python Code、Show Test Step |
| History | Plan Activity Log、Case History | Repository Activity Log、Case History |

Plan 和 Repository 共用可拖曳的分隔線。扣除 12 px 拖曳區後，左右欄預設為 42 比 58。聚焦分隔線後可用左右方向鍵每次調整 2 個百分點，右欄可調範圍為 25% 至 70%。切換頁面時各自保留比例，重新整理後恢復預設。Repository 保留原有資料夾連動反白。

右側預覽窗和分隔線上緣對齊左側搜尋框及 Toolbar，下緣對齊測項樹。搜尋框最寬 360 px，與 120 px 的 Toolbar 按鈕相隔 8 px。空間不足時縮短搜尋框，窄於 220 px 時空欄只顯示放大鏡。兩頁工具列內容寬度不足 195 px 時，Toolbar 縮到 84 px。

Plan 主頁點選資料夾只反白該列，保留 Ctrl 與 Shift 多選。預覽的名稱後綴為空時顯示鉛筆和 Edit Name Suffix，有值時只顯示鉛筆，按鈕保留提示與無障礙名稱。測項列的 Update 為無框線淺橘色膠囊，滑入時深淺色互換。更新確認視窗仍採用共用頁尾按鈕規格。

### Buttons

Compact labelled controls use separator borders and semibold type. Primary uses accent and surface, with the dedicated dark foreground. Secondary hover uses layer; danger actions use bad text. Disabled controls have .55 opacity. Keyboard focus uses a two-pixel accent outline with three-pixel offset.

#### 頁面按鈕與跳出視窗（2026-12-08）

頁面按鈕依該頁的版面、位置與功能逐項決定。Dashboard 的建立入口、Project Information 的編輯入口及 Plan 工具列的討論均屬各頁設計。Plan／Repository 的 Action 與 Execution 的 Settings 已指定為白底黑字、1px 黑框膠囊；展開後使用靠左、整列可點的選單項目，Delete 用危險色文字。

**跳出視窗按鈕與表頭（2026-12-09）。** 對話框、Task Info 彈跳視窗與 Case 浮窗的文字操作鈕採 36px 膠囊，水平內距 14px、間距 8px。英文指令每個單字字首大寫（Show Diff、Add LAN Port），保留 LAN、ZIP 等縮寫及 Case 名稱的原始拼寫。

| 用途 | 平常（底色／字色／框線） | 滑鼠移入或鍵盤聚焦 |
|---|---|---|
| 確定／執行（桌面亮色） | 白底、深綠字與深綠框 `#176341` | 深綠框、深綠底 `#176341`、白字 |
| 取消、關閉、略過、返回及本文輔助操作，如 Show Diff／Hide Diff | 白／藏青 `#456489`／藏青 | 藏青底、白字 |
| 移除、刪除、覆寫或捨棄，如 Remove、Delete、Replace | 白／紅 `#B52C3C`／紅 | 紅底、白字 |

鍵盤焦點另加 2px 同色外框；停用操作透明度 55%。分頁、欄位與樹狀圖示保留各自的形狀。視窗內表格的欄位標題列使用藏青底 `#456489`、白字。單行表頭列高縮為原本的三分之二，一般表頭約 27px，緊湊表頭約 19px。換行時依內容增高。

Add FW Item 與 Add LAN Port 是新增草稿列的藏青色膠囊。未儲存變更視窗的 Back 屬於取消類，使用藏青色膠囊。Connection 的 BMC、Console Server、DUT OS 分組標題使用原生 `<summary>` 展開與收合。

視窗的 Retry 與 Refresh 都採藏青色膠囊。報告編排視窗在每一列保留 Move Up／Move Down 箭頭；跨區按鈕以目的地命名，Reference 與 Report 採等寬藏青色膠囊。

Plan 與 Repository 的 Activity Log 只在 Case 版本更新時將 Case 名稱顯示為藏青色膠囊，開啟截至該次版本的 Case History。僅同步名稱及其他操作以文字顯示。

Task Info（含新增 Task）採置中模態視窗。左側為無圖示的主頁式文字導覽，沿用主頁入口的列高、字體、滑鼠移入、目前區段及鍵盤焦點樣式。整片側欄試用原型調亮兩階的藏青色（#456489），一般入口為無框文字連結。右側日期與狀態依表單欄位呈現，既有 Task 透過欄位開啟編輯器並記錄變更原因。頁尾僅在有變更或儲存中顯示狀態。Task Info 寬度上限為 690px。標題上下內距為 6.4px，單列頁尾高約 48.5px。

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

**測項列表（2026-12-10）。** Repository 與 Plan 是清單型；Import Test Cases 的單一來源樹、Task Info Scope、Execution 及 Execution Scope 是挑選型。六個畫面以 Repository 為基準。資料夾為 Segoe UI 14px 粗體，測項名稱為 Segoe UI 14px 一般字重，皆使用 `#203448`。根目錄總數為 Segoe UI 11.2px，編號為 Consolas 約 12.74px，皆為一般字重、`#4E6475`。編號與名稱相隔 9px，一般列高 28px，每層縮排 9px。資料夾圖示、實心三角形與自動化等級圖示沿用 Repository；資料夾圖示左側可控制收折，圖示與名稱可用於原本的選取操作。見[列表交接紀錄](docs/status/2026-12-10-repository-case-list.md)。 挑選型列表的方塊區及圖示至列尾區切換勾選，兩者之間的縮排與箭頭區控制收折；各區涵蓋完整列高。測項整列可切換勾選，獨立的結果操作除外。選取只以方塊表示，列底色僅回應滑鼠移入或鍵盤焦點。Import 先在 Plan 選目的資料夾，開啟後只顯示來源樹；複製時僅保留勾選的資料夾結構。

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

Task Info nests Content, Scope, Connection, DUT Config, Note & History tabs below the Task identity. Scope/Connection/DUT Config appear only for Test Tasks; Plan Tasks have Content and Note & History. Preserve the existing understated underline tab system. Content owns setup metadata; Note & History owns notes and the history table. Shared metadata editing keeps its draft when switching those two tabs and reveals the appropriate panel on validation. Scope/Connection are read-only until Edit, use their existing APIs, and retain execution locks. DUT Config is a heading only until future design. Tabs use keyboard arrows/Home/End and labeled panels.

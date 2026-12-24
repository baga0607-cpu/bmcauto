# BMCAgent 最新交接

2026-12-24　**下一次討論 Test Report**　[複製新對話接續指令](docs/status/2026-12-24-v0.67-next-chat-prompt.md) · [v0.67 M1～M5 與正式發佈完整交接](docs/status/2026-12-24-v0.67-m1-m5-release-handoff.md)

2026-12-24　**v0.67 正式版**　[發佈與驗收](docs/status/2026-12-24-v0.67-release.md) · [操作指南](docs/status/2026-12-24-v0.67-execution-test-log-guide.md) · [M5 候選版驗收](docs/status/2026-12-24-v0.67-m5-release-candidate.md) · [規格](docs/status/2026-12-24-v0.67-design-and-acceptance.md) · [P0～P16 計畫](docs/status/2026-12-24-v0.67-implementation-plan.md)。Test Report 改版另案討論。

2026-12-22　[複製 v0.66 新對話標準接續指令](docs/status/2026-12-22-v0.66-next-chat-prompt.md) · [Step 與 Checkpoint M1～M7 完整交接](docs/status/2026-12-22-step-checkpoint-m1-m7-handoff.md)。已完成部署驗收。AC-S06 雙實機並行暫緩。

2026-12-22　**歷史驗收紀錄**　[Issue #1](https://github.com/baga0607-cpu/bmcauto/issues/1) 已關閉（Closed · Not planned）。[RF-01-012](docs/status/2026-12-22-fw-rf-01-012.md) 保留原始 Failed，韌體修復與重測不列入 BMCAgent 待辦。

2026-12-22 [M7 · v0.66 正式版](docs/status/2026-12-22-step-checkpoint-m7.md)。已完成 M4 的環境維持原資料。雙實機並行暫緩。

2026-12-22 [M5 · v0.66-rc.1 候選版](docs/status/2026-12-22-step-checkpoint-m5.md)。本機候選版已整合 Step、Checkpoint、執行安全與回歸修正。未發佈至遠端，實機驗收等待確認。

2026-12-21 [接續討論 Step 與 Checkpoint 的管理權責](docs/status/2026-12-21-step-checkpoint-handoff.md)。本機 v0.62 已切換至 `run(ctx)`。當時重現的 RF-01-012 Resume 漏判已於 M1 修正。

2026-12-18 [接續 Execution UI，再修正 DUT Config](docs/status/2026-12-18-execution-ui-and-dut-config.md)。v0.51 至 v0.57 平台基準為 [dd58897](https://github.com/baga0607-cpu/bmcauto/commit/dd588979598d015f59cc8efe3a4043a8b2541fdb)。下一輪先看全寬進度列、Task 狀態與單一 Case 報告。Console Server 優先與 KCS 順序仍待確認。

2026-12-15 [Execution v0.50 完成，下一輪調整 Plan](docs/status/2026-12-15-execution-to-plan.md)。v0.32 至 v0.50 已整合至 [bmcauto 平台程式 d1edfa7](https://github.com/baga0607-cpu/bmcauto/commit/d1edfa7447e0bd098a0d9b38d4afd3565ed426c9)，私有設計書已同步。下一步檢視 Plan 頁首選單、搜尋欄與 Toolbar，以及右側預覽上方留白。

2026-12-14 [Plan 與 Repository 分隔線及預設欄寬](docs/status/2026-12-14-case-toolbars.md) · [設計書 v0.31](https://github.com/baga0607-cpu/bmcagent-design/commit/af7e52484604f89be22e0eefdfd8cfc89462a28d)。兩頁預設左 42%、右 58%，可各自調整。v0.26 至 v0.31 已在發佈目錄通過 94 項測試，本次一併提交至 `bmcauto/main`。

## 先前各階段紀錄（發佈狀態以最上方為準）

2026-12-14 [Plan 與 Repository 工具列三角形](docs/status/2026-12-14-case-toolbars.md) · [設計書 v0.30](https://github.com/baga0607-cpu/bmcagent-design/commit/2d85a79f79b0a66664579cbb33e7c06982817ba8)。已在日常目錄驗證，平台尚未發佈。

2026-12-14 [Plan 與 Repository 工具列](docs/status/2026-12-14-case-toolbars.md) · [設計書 v0.29](https://github.com/baga0607-cpu/bmcagent-design/commit/488d1e092a5635094504129cd1c3cca57e2d3671)。Plan 五組、測項庫白底四組，已在日常目錄完成驗證，平台尚未發佈。

2026-12-14 [Plan 預覽窗與工具列上緣對齊](docs/status/2026-12-14-plan-workspace.md) · [設計書 v0.28](https://github.com/baga0607-cpu/bmcagent-design/commit/aff1523c232286087f0604b32e8da15a882bd7ef)。日常目錄已驗證，平台尚未發佈。

2026-12-14 [Plan Toolbar 預覽命令與驗證](docs/status/2026-12-14-plan-workspace.md) · [設計書 v0.27](https://github.com/baga0607-cpu/bmcagent-design/commit/bc4928b343a78815911e479be04f49c32fd5830f)。移除按鈕提示，拆分 Show Python Code 和 Show Test Step。平台變更仍在日常目錄。

2026-12-14 Plan 主頁已在日常目錄完成獨立工具列、資料夾單列選取、名稱後綴與 Update 按鈕調整。[驗證與接續紀錄](docs/status/2026-12-14-plan-workspace.md) · [設計書 v0.26](https://github.com/baga0607-cpu/bmcagent-design/commit/cb5607fd4db40a7029e9c10dcaead0c425d80fae)。平台尚未發佈。

本次發佈的版本、驗證及接續入口見 [2026-12-14 桌面亮色介面交接](docs/status/2026-12-14-dialog-buttons-handoff.md)。

2026-12-14 對話框、Task Info 與 Case 浮窗的 31 個確定／執行按鈕已統一亮色配色。一般為深綠框、白底、深綠字，滑入與鍵盤聚焦為深綠框、深綠底、白字。[按鈕清單](docs/dialog-button-review.md)與[設計書 v0.25](https://github.com/baga0607-cpu/bmcagent-design/commit/008ecc28458bb40e358beb789d834f5d61c7bb96)。

2026-12-14 桌面亮色介面的 Plan、Name Suffix 與 Parameters 編輯視窗中，Save 滑入時顯示深綠底白字，移出後恢復白底深綠字。已驗證一般對話框、Execution 的參數入口與 Case 浮窗。[設計書 v0.24](https://github.com/baga0607-cpu/bmcagent-design/commit/91a0089f7e9802285506a8744c2e3234e393786d)。

2026-12-11 Plan Toolbar 四組均分等寬欄位，標題與按鈕文字左對齊。[驗證紀錄](docs/status/2026-12-11-plan-toolbar.md)與[設計書 v0.23](https://github.com/baga0607-cpu/bmcagent-design/commit/49a3464c703bd0f582662aeecfbbb584e947b4ac)。

2026-12-11 Plan Toolbar 四組固定排成一列，選單維持測項樹全寬。[驗證紀錄](docs/status/2026-12-11-plan-toolbar.md)與[設計書 v0.22](https://github.com/baga0607-cpu/bmcagent-design/commit/ff9fe139d5320c9ee61c7583d43fe5efb6377c26)。

2026-12-11 Plan 資料夾名稱恢復粗體，Toolbar 改為四組，Delete 移至 Organize 的 Sort 下方。[驗證紀錄](docs/status/2026-12-11-plan-toolbar.md)與[設計書 v0.21](https://github.com/baga0607-cpu/bmcagent-design/commit/9513e6b7084208812f9a9a9315605e7faf2b25bd)。

2026-12-11 Toolbar 按鈕位於搜尋框右側，展開選單與左側測項樹同寬。[驗證紀錄](docs/status/2026-12-11-plan-toolbar.md)與[設計書 v0.20](https://github.com/baga0607-cpu/bmcagent-design/commit/a5e2bbcd8a299194bbcb5d0a0fb6652cef90ecb0)。

2026-12-11 Toolbar 移至 Plan 搜尋框右側，資料夾名稱改成一般字重。[驗證紀錄](docs/status/2026-12-11-plan-toolbar.md)與[設計書 v0.19](https://github.com/baga0607-cpu/bmcagent-design/commit/f753b8942d2303976041844e2301f74bd96e2dec)。

2026-12-11 Plan 搜尋列已移除外框，輸入框靠左並縮至列內可用寬度的三分之二。[驗證紀錄](docs/status/2026-12-11-plan-toolbar.md)與[設計書 v0.18](https://github.com/baga0607-cpu/bmcagent-design/commit/d44a11f06c3559950c8484270a4b02d6430c05c3)。

2026-12-11 正式 Plan 頁採用 B 版 Toolbar 與白底固定搜尋欄。[驗證紀錄](docs/status/2026-12-11-plan-toolbar.md)及[私有設計書 v0.17](https://github.com/baga0607-cpu/bmcagent-design/commit/e44a9ca4512d50239416b3c02f42a6d159e556a3)。

2026-12-11 Plan 頁首顯示 Toolbar，各群組與命令靠左對齊。詳見[頁首交接](docs/status/2026-12-11-plan-toolbar.md)與[私有設計書 v0.16](https://github.com/baga0607-cpu/bmcagent-design/commit/bea929a7c1b11ddd9fa1321f92037e71e173c54e)。

2026-12-11 Repository 的根目錄為 BMC，Plan 測項樹顯示所屬 Plan 名稱。匯入路徑與改名歷程的驗證見[交接紀錄](docs/status/2026-12-11-plan-toolbar.md)。[私有設計書 v0.15](https://github.com/baga0607-cpu/bmcagent-design/commit/d312cff9e56ac6cbd6fab761bb99273e905d3335)。

2026-12-11 Plan 頁首、滑入工具列及 Edit Name Suffix 的實作與驗證見[本次交接](docs/status/2026-12-11-plan-toolbar.md)。對應[私有設計書 v0.14](https://github.com/baga0607-cpu/bmcagent-design/commit/480b2668b7de9bb0d668fa25b9e897e2b1a1ba25)。

2026-12-10 平台實作與設計書發佈連結、驗證結果及限制見[當日發佈紀錄](docs/status/2026-12-10-publication.md)。[平台 commit a923be4](https://github.com/baga0607-cpu/bmcauto/commit/a923be4c4b4043f924e562594fb97248e6a39fba)，[私有設計書 v0.13](https://github.com/baga0607-cpu/bmcagent-design/commit/e364bd1d13b7935fce67ac7bc36caedf959d49af)。

Execution 主頁已採用與兩個 Scope 相同的挑選式列表，並驗證勾選範圍、Run、預覽、結果操作及執行鎖。[操作與驗證紀錄](docs/status/2026-12-10-execution-picker.md)，[設計書 v0.13 commit](https://github.com/baga0607-cpu/bmcagent-design/commit/e364bd1d13b7935fce67ac7bc36caedf959d49af)。

兩個 Scope 已改為可見方塊的挑選列表，使用完整列高的三區段事件及單擊切換。[操作與驗證紀錄](docs/status/2026-12-10-scope-picker.md)，[設計書 v0.12 commit](https://github.com/baga0607-cpu/bmcagent-design/commit/fd9772d6a4cfb33ed53d47eead71d458425c2a76)。

已修復使用中服務仍載入舊後端造成 picked 匯入失敗，備份重啟後確認 24 張表資料一致。通知改為頂層短暫跳出訊息。見[匯入交接最新修復](docs/status/2026-12-10-plan-import-picker.md)及[設計書 v0.11 commit](https://github.com/baga0607-cpu/bmcagent-design/commit/e86b8957db8bfa780dfc642f718a189710f6e655)。

Import 開啟與取消已保留底層 Plan，錯誤提示改在 Import 視窗內。原因與測試見[匯入交接](docs/status/2026-12-10-plan-import-picker.md)，[設計書 v0.10 commit](https://github.com/baga0607-cpu/bmcagent-design/commit/120e0fcb3b9f01f583f5ecb7907fdc0cabfa38e1)。

挑選列表已改用整列高度的三區段事件，修正測項上下留白點擊無反應。見[匯入交接的列區段修訂](docs/status/2026-12-10-plan-import-picker.md)及[設計書 v0.9 commit](https://github.com/baga0607-cpu/bmcagent-design/commit/dfa0e6eacd2d2131d528ea3f72bcea400847b288)。

Plan Import Case 已改為單一來源樹勾選複製。規則、驗證及一項執行器測試失敗詳見[匯入交接](docs/status/2026-12-10-plan-import-picker.md)。[私有設計書 v0.8 commit](https://github.com/baga0607-cpu/bmcagent-design/commit/312325454251ba820869fa691053b26619084618)。

Task Info 與 Execution 的 Scope 已統一為無格線列表，並共用 All／Clear 與選取數量。見[操作與驗證紀錄](docs/status/2026-12-10-repository-case-list.md)及[私有設計書 v0.7](https://github.com/baga0607-cpu/bmcagent-design/commit/de4e3d3d3fe667dd120f23e16de034ac886d0242)。

2026-12-10 已將 Repository 現行測項列表格式套用到六個畫面。適用入口、操作差異與瀏覽器驗證見[列表交接紀錄](docs/status/2026-12-10-repository-case-list.md)與[私有設計書 v0.6](https://github.com/baga0607-cpu/bmcagent-design/commit/2fc14ee50a96c9db5c0ad6cd367d653f6fefc05f)。

2026-12-09 的 Task Info、彈跳視窗按鈕與報告下載定案見[操作與驗證紀錄](docs/status/2026-12-09-dialog-buttons.md)。對應的私有系統設計書為 [v0.3 文件 commit e237095](https://github.com/baga0607-cpu/bmcagent-design/commit/e2370954e671bed01fccc15395c9525e419e7758)。

最新工作與接手驗證見 [2026-12-08 Execution 交接](docs/status/2026-12-08-execution-next-chat.md)。測項庫與 Plan 的先前決策見 [2026-12-02 測項庫 UI 交接](docs/status/2026-12-02-repository-ui-handoff.md)和 [2026-11-25 Plan、Task Execution 與 Connection 交接](docs/status/2026-11-25-plan-task-ui-handoff.md)。

先讀 [2026-11-11 三個開發對話統合交接](docs/status/2026-11-11-consolidated-handoff.md)，再讀 AGENTS.md、CONTEXT.md 及適用 repository skill。

各階段實作與驗證紀錄收錄於 [docs/status](docs/status/)。

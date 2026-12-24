2026-12-24　**下一次討論 Test Report**　[複製新對話接續指令](2026-12-24-v0.67-next-chat-prompt.md) · [v0.67 M1～M5 與正式發佈完整交接](2026-12-24-v0.67-m1-m5-release-handoff.md)

2026-12-24　**v0.67 正式版**　[發佈與驗收](2026-12-24-v0.67-release.md) · [操作指南](2026-12-24-v0.67-execution-test-log-guide.md) · [M5 候選版驗收](2026-12-24-v0.67-m5-release-candidate.md) · [規格](2026-12-24-v0.67-design-and-acceptance.md) · [P0～P16 計畫](2026-12-24-v0.67-implementation-plan.md)。Test Report 改版另案討論。

2026-12-22　[複製 v0.66 新對話標準接續指令](2026-12-22-v0.66-next-chat-prompt.md) · [Step 與 Checkpoint M1～M7 完整交接](2026-12-22-step-checkpoint-m1-m7-handoff.md)。已完成部署驗收。AC-S06 雙實機並行暫緩。

2026-12-22　**歷史驗收紀錄**　[Issue #1](https://github.com/baga0607-cpu/bmcauto/issues/1) 已關閉（Closed · Not planned）。[RF-01-012](2026-12-22-fw-rf-01-012.md) 保留原始 Failed，韌體修復與重測不列入 BMCAgent 待辦。

2026-12-22 [M7 · v0.66 正式版](2026-12-22-step-checkpoint-m7.md)。已完成 M4 的環境維持原資料。雙實機並行暫緩。

2026-12-22 [M5 · v0.66-rc.1 候選版](2026-12-22-step-checkpoint-m5.md)。本機候選版已整合 Step、Checkpoint、執行安全與回歸修正。未發佈至遠端，實機驗收等待確認。

2026-12-22 [M4 後續完整回歸修正](2026-12-22-regression-fixes.md)。Python 529/529、Node／Chrome 87+2 項全數通過，無略過。舊版啟動以合成資料驗證，未取得原始快照。只更新測試與交接，正式資料和平台未變。

2026-12-22 [Step 與 Checkpoint M4 · P7 至 P8](2026-12-22-step-checkpoint-m4.md)。本機 5000 已切換，13 支 Repository 與 39 份 Plan 副本更新，原歷史與結果保留。設計書 v0.66-M4 已同步。回歸仍有既有失敗，程式未推送發佈庫。

2026-12-22 [Step 與 Checkpoint M3 · P5 至 P6](2026-12-22-step-checkpoint-m3.md)。作者指南、13 支 RF-01 來源、工作台安全處置與報表已更新，設計書已同步。正式資料維持 v0.62。等待使用者確認後才進入 M4。

2026-12-22 [Step 與 Checkpoint M2 · P4](2026-12-22-step-checkpoint-m2.md)。Cleanup、持久化資源鎖與執行安全後端已完成隔離驗證，私有設計書已同步。正式資料仍為 v0.62。等待使用者確認後再開始 M3。

2026-12-22 [Step 與 Checkpoint M1 · P0 至 P3](2026-12-22-step-checkpoint-m1.md)。本機核心和隔離驗證已完成，設計書已同步，正式資料仍為 v0.62。等待使用者確認後再開始 M2。

2026-12-21 [接續討論 Step 與 Checkpoint 的管理權責](2026-12-21-step-checkpoint-handoff.md)。本機 v0.62 已切換至 `run(ctx)`。當時重現的 RF-01-012 Resume 漏判已於 M1 修正。

2026-12-21 [單檔測項全面遷移至 run(ctx) v0.62](2026-12-21-run-ctx.md)。本機 5000 已更新，接續 Result Annotation 與 Execution Activity Log 討論。

2026-12-21 [單檔入口與預覽修復 v0.61](2026-12-21-case-entry-preview.md)。5000 已更新並完成正式頁面唯讀驗證。開發期遇到世代差異，優先評估全面遷移到單一新介面，正式發佈後再考慮向下相容。

2026-12-21 [Execution 多任務並行與中斷復原 v0.60](2026-12-21-parallel-execution.md)。已完成本機實作、隔離驗證及設計書同步。本機 5000 已備份並重啟，資料與 API 驗證通過。並行上限留待壓力測試，Unknown 人工判定留待 Result Annotation。

2026-12-18 [Execution 多任務監控與 Case Report v0.59](2026-12-18-execution-monitor.md)。本機已實作並驗證，設計書已同步。保留單一執行鎖，DUT Config 採集路徑待討論。

2026-12-18 [Execution 多任務監控與單一 Case 報告位置定案紀錄](2026-12-18-execution-monitor-decisions.md)。

2026-12-18 [Plan 與 Execution 根目錄底色 v0.58](2026-12-18-root-folder.md)。本機已套用，設計書已同步。接續討論多任務布局。

2026-12-18 [接續 Execution UI，再修正 DUT Config](2026-12-18-execution-ui-and-dut-config.md)。v0.51 至 v0.57 平台基準為 [dd58897](https://github.com/baga0607-cpu/bmcauto/commit/dd588979598d015f59cc8efe3a4043a8b2541fdb)。下一輪先看全寬進度列、Task 狀態與單一 Case 報告。Console Server 優先與 KCS 順序仍待確認。

2026-12-18 [DUT Config 採集與歷史 v0.57](2026-12-18-dut-config.md)。已完成 Task Info 和 Execution 共用入口與隔離驗證。私有設計書已同步，本機 5000 已重啟，查詢 API 與原有資料驗證通過。尚未發佈或實機採集。多任務布局討論暫停。

2026-12-16 [Execution 主頁配色與反色操作 v0.56](2026-12-16-execution-brand.md)。沿用 Plan 研華藍與移入規則，保留判定和 Log 提示色。已驗證並同步私有設計書，本機 5000 已提供新版樣式。平台程式尚未發佈。

2026-12-16 [Plan 選單與全工作台內側焦點框 v0.55](2026-12-16-plan-pickers-focus.md)。已統一 Project、SKU 選單並保留搜尋。工作台及新匯出 HTML 的焦點框移至內側。已驗證並同步私有設計書，本機 5000 已提供新版靜態檔。平台程式尚未發佈。

2026-12-16 [Plan 編輯後綴按鈕 v0.54](2026-12-16-plan-suffix-hover.md)。移除 Edit Name Suffix 滑鼠提示，保留無障礙名稱。已比對 Project 及 SKU 選單，尚未調整兩者。設計書已同步，平台程式尚未發佈。

2026-12-16 [Plan 單列工具列與預覽按鈕 v0.53](2026-12-16-plan-commands.md)。Plan 依寬度切換圖文及純圖示，四顆預覽按鈕等高，區分匯入與匯出圖示。已驗證並同步私有設計書，本機 5000 已提供新版。平台程式尚未發佈。

2026-12-16 [Plan 與 BMCAgent 主側欄 v0.52](2026-12-16-plan-brand.md)。主側欄與 Logo 共用，反色按鈕與橘色預覽頁籤先套用 Plan。已完成隔離驗證和私有設計書同步，本機 5000 已提供新版靜態檔。平台程式尚未發佈。

2026-12-15 [Plan v0.51 已在本機實作及驗證](2026-12-15-plan-sku-workspace.md)。7 份 Plan 中 3 份已有有效 SKU，4 份保留 Unassigned，未改正式資料。私有設計書已同步。平台尚未發佈。

2026-12-15 [Plan 頁面設計決議與交接](2026-12-15-plan-design-decisions.md)。每個 SKU 最多一份 Plan。頁首採 Project、SKU 連動選單，Toolbar 拆成七個保留文字的按鈕，右側採方案 B。已完成排版預覽，平台尚未實作。

2026-12-15 [Execution v0.50 完成，下一輪調整 Plan](2026-12-15-execution-to-plan.md)。v0.32 至 v0.50 已整合至 [bmcauto 平台程式 d1edfa7](https://github.com/baga0607-cpu/bmcauto/commit/d1edfa7447e0bd098a0d9b38d4afd3565ed426c9)，私有設計書已同步。下一步檢視 Plan 頁首選單、搜尋欄與 Toolbar，以及右側預覽上方留白。

Execution 採用方案 2B，名稱後綴、時間與判定圖示維持單行，見 [2026-12-15 Execution 測項列與判定圖示 v0.50](2026-12-15-execution-judgement.md)。以下為各階段紀錄，發佈狀態以最新交接為準。

全平台配色已統一，Execution 統計列標題縮為 Results，各判定預留四位數且不換行，見 [2026-12-15 全平台配色與 Results v0.49](2026-12-15-platform-colors-results.md)。

前一版 Execution 白底篩選選單、淺藍統計列與白底數字見 [2026-12-15 Execution 統計列配色 v0.48](2026-12-15-execution-results-palette.md)。

全平台字色與字重已定案並套用，Execution 統計列分隔線兩側等距，見 [2026-12-15 全平台字色與字重 v0.47](2026-12-15-platform-typography.md)。

Execution 選單字重、測項篩選對齊與預覽標題見 [2026-12-15 Execution 選單與標題 v0.46](2026-12-15-execution-typography.md)。

Execution 已修正儲存 Scope 後立即重開 Settings 的選單消失問題，見 [2026-12-15 Scope 儲存 v0.45](2026-12-15-execution-scope-save.md)。

Execution 左側工具列的新排列、Settings 雙開關圖示及統計列見 [2026-12-15 Execution 工具列 v0.44](2026-12-15-execution-toolbar.md)。

Import Test Cases 修改時間改為淡灰藍色並靠右對齊，見 [2026-12-15 匯入測項修改時間 v0.43](2026-12-15-import-modified-time.md)。

Import Test Cases 也採用共用圖示，工作台各頁面與視窗同步使用 Execution 的勾選框，見 [2026-12-15 匯入圖示與勾選框 v0.42](2026-12-15-import-icons-checkboxes.md)。

測項庫、Plan、Execution 及兩個 Scope 共用灰藍線條資料夾和 15px 自動化等級圖示，見 [2026-12-15 清單圖示 v0.41](2026-12-15-case-list-icons.md)。

Execution 頁首、測項清單和 Test Log 樣式見 [2026-12-15 Execution 版面調整 v0.40](2026-12-15-execution-polish.md)。

Execution 右側預覽採用 v0.37 的測項標題，白底且標題與 Test Log 說明列均無下框線，見 [2026-12-15 Execution 右側預覽 v0.39](2026-12-15-execution-preview.md)。

Execution 左側工具列與左右欄對齊規則見 [2026-12-15 Execution 標題列 v0.38](2026-12-15-execution-header.md)。

Execution Log 預覽統一紅橘提示色，調整 Step 與 Final Result，見 [2026-12-14 Log 提示色 v0.37](2026-12-14-execution-log-colors.md)。

Execution 主頁及兩個 Scope 改為依可選測項顯示三態，Plan 匯入規則不變，見 [2026-12-14 資料夾三態勾選 v0.36](2026-12-14-folder-checkboxes.md)。

Execution 預覽列僅用底色，放寬勾選區並縮小 Plan、Execution 頁首選單字級，見 [2026-12-14 勾選與頁首 v0.35](2026-12-14-execution-selection.md)。

Execution 主頁的 Run 數量、Task Results 與 Log 規則見 [2026-12-14 Execution 工作區 v0.34](2026-12-14-execution-workspace.md)。

Parameters 說明、作者指南 v1 與 RF-01-005 修訂見 [2026-12-14 參數說明 v0.33](2026-12-14-parameter-help.md)。設計書已提交。平台未發佈，正式測項庫和 Plan 尚未套用新版。

三頁 Parameters 入口、Execution 的 Export 與調亮兩階的藏青色見 [2026-12-14 預覽窗按鈕 v0.32](2026-12-14-preview-parameters.md)。私有設計書已提交，平台變更在日常目錄，尚未發佈。

Plan 與 Repository 前次進度見 [2026-12-14 分隔線與預設欄寬 v0.31](2026-12-14-case-toolbars.md)。v0.26 至 v0.31 於發佈目錄通過 94 項測試，已一併提交至 `bmcauto/main`。

視窗按鈕實作與驗證見[2026-12-09 跳出視窗按鈕與表頭](2026-12-09-dialog-buttons.md)。

較早的 [2026-12-08 Execution 交接](2026-12-08-execution-next-chat.md) 包含工具列、列表、預覽、匯出與測試入口。

2026-12-08 Execution 的兩欄事件預覽、Outcome／Header／Section 的時間、HTML 匯出工具列與異常定位見[Execution 即時事件與 Test log 匯出](2026-12-08-execution-log-export.md)。

2026-12-07 Execution 的列表、工具列報告入口與右側 Log 預覽見[操作與驗證紀錄](2026-12-07-execution-log-pane.md)。

2026-12-07 Execution 按鈕與判定配色見[Execution 操作與 Judgement](2026-12-07-execution-judgement.md)。

2026-12-07 Plan 的 Check Version 批次 Update 操作與驗證見[Plan 批次 Update 交接](2026-12-07-plan-batch-update.md)。

2026-12-07 Repository 批次 Replace 已載入正式服務。RF-01 的 13 支 Case 待手動驗證，見[批次 Replace 交接](2026-12-07-repository-batch-replace.md)。

2026-12-07 Execution 耗時顯示與 RF-01 手動更新流程見[本次交接](2026-12-04-named-case-parameters.md#2026-12-07-更新)。

2026-11-16 最新：已正式導入核准的 Nessus 風格報告並重啟服務，驗證與備份見 [部署紀錄](2026-11-16-nessus-report.md)。RF-01-011 已由使用者手動同步；Note 修正已生效。Checkpoint 摘要仍待確認。以下較早的待部署描述已被本次紀錄取代。

2026-11-13 新對話入口：[完整交接文件](2026-11-13-next-chat-handoff.md)。包含已推送內容、部署/同步待辦與尚待確認的 Checkpoint 摘要方案。

2026-11-12 最新：其餘 RF-01 已依確認版本整理 11 支、26 個 Checkpoint；Result 與判定邏輯不變。Repository 11 筆、既有 Plan 的 002 已同步，設定與歷史證據保留。見 [全系列 Checkpoint 交接](2026-11-12-rf01-checkpoints.md)。

2026-11-12 最新：RF-01-008 Checkpoint 已依確認版本分行條列，Result 與判定邏輯不變；正式 Repository／Plan 各一筆同步，設定與歷史證據保留。見 [Checkpoint 整理交接](2026-11-12-rf008-checkpoint.md)。

2026-11-12 最新：RF-01 全系列完成 Spec Ref. 查核，005／008／009／011／012／013 的專案政策移至 Checkpoint；實際原因仍記在 Note。正式 Repository／Plan 已同步，設定與歷史證據保留。見 [引用與政策分離交接](2026-11-12-rf01-spec-ref.md)。

2026-11-12 最新實例更新：既有 Repository 與 Plan 的 RF-01-001／002／008 已更新最新來源，原設定與歷史證據保留並備份，3 筆既有結果標記需重測，可直接重新執行；其餘 RF-01 無既有副本，未新增。詳見 [既有測項更新紀錄](2026-11-12-rf01-installed-update.md)。

2026-11-12 最新：RF-01-001～013 已全部套用 Command／Action／Checkpoint／Record、C-PASS／Skip 與 Note 規則；新 Log 移除 [n] 區段前綴。正式服務 16:48 重啟，資料不變；獨立 Repository／Plan 副本仍需更新來源。詳見 [全系列查核交接](2026-11-12-rf01-series-c-pass.md)。下方舊 CP 等記載為歷史狀態。

2026-11-12 latest report: Case Name is the only disclosure; Test Data and Test Information expand together. Result Summary and standalone Note removed, method table retained under Test Data. Formal service updated at 16:17. See [report hierarchy](2026-11-12-report-hierarchy.md).

2026-11-12 latest deployment: Desktop launcher now offers Restart service and recognizes the Windows Python parent/child chain. Formal service restarted at 15:40; CP migration enabled, all 21 tables preserved. Existing saved FAIL results remain unchanged. See [restart handoff](2026-11-12-desktop-restart-cp.md).

2026-11-12 latest: RF-01-008 and shared Log / Execution / preview / HTML / PDF now support CP + mandatory Note, Skip + Reason, and Record COMPLETED. Standalone report Note removed; historical notes retained in table. Formal service restart / independent Plan source update pending. See [2026-11-12-rf008-conditional-pass.md](2026-11-12-rf008-conditional-pass.md).

**最新功能（2026-11-12）**：Execution 新增單一 Test Case 報告預覽；本機按鈕在 Log 右側，彈窗共用正式報告渲染並支援 Refresh。驗證、遠端舊版接點與精確本機 patch 見 [報告預覽交接](2026-11-12-execution-report-preview.md)。

**最新規則（2026-11-12）**：取消 S/C/R ID；採 Step／Type／Description／Result／Judgement 五欄，Type 僅 Command／Action／Checkpoint／Record。RF-01-001／002、Log 與報告同步更新，見 [編號與 Type 交接](2026-11-12-numbered-method-types.md)。

**最新報告更新（2026-11-12）**：HTML／PDF 加入 Step、Checkpoint、Record 關聯 ID 與結果表，採緊湊列距；驗證與發佈範圍見 [報告交接](2026-11-12-report-method-results.md)。

**最新測項更新（2026-11-11）**：RF-01-001／002 已採 Step／Checkpoint／Record 與關聯 ID，Log 同步更新；其他測項及正式 Repository／Plan 副本未改。見 [S/C/R 交接](2026-11-11-rf01-method-items.md)。

**同日後續：Connection UI** 已改為 BMC／Console Server／DUT OS 三個可收折區塊與九欄；Console Port 儲存使用 telnet 0，cpc 僅記錄為待實作連線規格，未修改 case.py。見 [Connection 更新](2026-11-11-connection-groups.md)。

**最新統合交接（2026-11-11）**：[三個開發對話統合交接](2026-11-11-consolidated-handoff.md)。已整合55回合需求與結論、未完成事項、驗證限制與子代理人接手方式；下方為歷史紀錄。此次發布限文件，本機產品程式仍有未提交差異。

# 最新本機更新 — 2026-11-11

同日後續：Task Info 卡片縮至560px，移除Overview底部說明；點選計畫／實際日期或Status直接開啟Task List共用編輯視窗，在同一視窗填寫必填Note並儲存。隔離操作與正式唯讀檢查通過。

[Task Info 緊湊排版與 Scope 樹狀結構](2026-11-11-task-info-compact-scope.md)：Overview 欄位寬度減半、列間距與上下內距縮減25%，iDesign 兩欄提升至主層級。Scope 採 Plan 資料夾樹狀表格，移除 Folder 欄位，支援資料夾勾選及收折。隔離瀏覽器及正式唯讀比例檢查通過。

# 最新本機更新 — 2026-11-10

[New Task 卡片／任務軟刪除與緊湊欄位](2026-11-10-task-create-soft-delete.md) 已套用：刪除必填原因寫入 Note，狀態 Deleted，保留資料並從一般列表隱藏。Overview／Connection 每列標籤與欄位；Note 新到舊不收折；FW Component／Version 改欄內提示。78 項任務測試、13 項報告測試及隔離／正式唯讀瀏覽器通過，正式服務已重啟且資料比對未變。Status 篩選 UI 與 DUT Config 欄位仍待後續需求。

[Task Info 右側卡片與英文介面](2026-11-10-task-info-drawer.md) 已套用。Test Task 五頁籤、Plan Task Overview／Note 兩頁籤，直接編輯及未儲存提示；Task Info History 文字統一為 Note。Connection 七欄映射至既有 context，保留其餘連線設定。Task List 的 Assignee／Status 改為獨立欄位，My Task 頁面移除。36 項後端測試、隔離瀏覽器及正式唯讀檢查通過。DUT Config 尚待欄位定義，未測實體 DUT。

# 最新本機更新 — 2026-11-02

[RF-01-008／013 與結果 Note](2026-11-02-result-note.md) 已完成並套用。報告格式另議，HTML/PDF 渲染未變。

# 最新交接 — 2026-10-30

先讀[最新handoff](2026-10-30-handoff.md)與[發布驗證](2026-10-30-release-verification.md)。BMCAgent已啟動，Task/Report/Plan/Execution更新已推送baga0607-cpu/bmcauto main。Viewer/Editor僅右側面板，獨立視窗取消。Plan依序為名稱+Project、頁籤、搜尋/Import/Rename/Delete、Case列表；點Case只切換已開啟工具。下方「尚未發布」屬歷史狀態。依使用者下一指示繼續。
# 最新本機更新 — 2026-10-28 Task Info 頁籤

[Task Info 分頁](2026-10-28-task-info-tabs.md) 已套用。Test：Content／Scope／Connection／DUT Config／Note & History；Plan：Content／Note & History。DUT Config 僅名稱，編輯草稿／History／執行鎖定已驗證。僅前端變更，正式資料未異動，尚未發布 GitHub。

# 最新本機更新 — 2026-10-28 既有測項與建立時間

[RF-01-001～006 逐步輸出與建立時間](2026-10-28-existing-source-step-output.md) 已套用工作檔與 6 個 Repository 新版本。使用者在工作期間清空 Plan 測項，未還原任何刪除內容。時戳改為來源 .py 建立時間，未知為 —。456 組行為比對、61 項平台測試及 32 組 RF 測試通過；尚未發布 GitHub。

# 最新本機更新 — 2026-10-28 測項報告格式

[依工作表1調整報告](2026-10-28-report-case-layout.md) 已套用；[Step／Criteria／Result 輸出規範](../agents/report-step-output.md) 與可執行範例已建立。DUT Configuration 僅名稱；同 Plan 矩陣與 Reference 規則維持。38 項相關測試通過，正式資料未異動，尚未發布 GitHub。

# 最新本機更新 — 2026-10-28 Reference

[Report／Reference 分類與合併](2026-10-28-report-reference.md) 已套用。可跨 Plan 選取、兩區拖曳排序；同 Plan Task 仍依矩陣規則整合。取代以下「跨 Plan 留待討論」描述。尚未發布 GitHub。

# 最新本機更新 — 2026-10-28 Report 匯出

先讀 [最新交接](2026-10-28-handoff.md)。[Report 樹狀選取與 PDF 匯出](2026-10-28-report-tree-export.md) 已套用本機；跨 Plan 的 Reference 留待討論，尚未發布 GitHub。

# 最新本機更新 — 2026-10-28

[Report 使用 Plan 頁面](2026-10-28-report-plan-view.md) 已套用，尚未發布 GitHub。先前 Task 決定仍見 2026-10-27 handoff 與後續補充。

# 最新本機更新 — 2026-10-27

Task 新增日期推導的 Not Scheduled，詳見 [功能紀錄](2026-10-27-not-scheduled.md)。已套用本機，尚未發布 GitHub。

# 最新交接 — 2026-10-27

新對話先讀 [2026-10-27 handoff](2026-10-27-handoff.md)。包含Status、Assignee、多關鍵字搜尋、固定欄寬與目前本機啟動模式。

# Current handoff

先讀 [2026-10-22 handoff](2026-10-22-handoff.md)。目前最終決定、內網/本機啟動規則與發布注意事項均以該文件為準。

# Earlier updates

2026-10-22: [Owner History and hover navigation](2026-10-22-owner-history.md) deployed; 86 related tests and formal data-preservation checks passed.

2026-10-21: [Test Plan SKU naming](2026-10-21-plan-sku-naming.md): SKU selection or Project-name fallback fills an editable Plan name; duplicate names require correction.

2026-10-21: See [Project view/edit and workbook import](2026-10-21-project-import.md). New Project workbook import is now implemented; this supersedes earlier notes describing it as future work.

# BMC Agent next steps

Last updated: 2026-10-21

Project Information framework: [delivery and future import mapping](2026-10-21-project-information.md). Workbook upload/automatic Project creation remains future work.

Latest navigation update: [persistent sidebar](2026-10-20-sidebar-layout.md), superseding earlier navigation and sidebar visibility rules.

Start here: [latest handoff](2026-10-16-handoff.md). Its current UI and import rules supersede older descriptions below.

The current local checkout implements the single-file Repository and English file navigator workbench. The user approved complete removal of step/block editing and execution, replacing the earlier compatibility decision.

- Current UI and verification: [workbench delivery](2026-10-07-workbench-ui.md).
- Ownership and single-file contract: [approved design](../superpowers/specs/2026-10-07-single-file-case-design.md).
- Prior facet evidence: [single-file delivery](2026-10-07-single-file-case-delivery.md).

Continue case by case with environment injection and the agreed result states. Test Plan documents, report formats and Final Report aggregation remain pending discussion. Do not add placeholder controls for undecided functions.

This change is local; it has not been committed or pushed. Historical 2026-09-30 deployment/publishing permissions and counts belong to that earlier delivery and do not describe the current checkout. Preserve current work and use disposable databases/scripts for verification. The offline checks do not validate real BMC behavior.

Task-owned connection environment delivered locally: [Task connection settings](2026-10-14-task-connection-settings.md).

Desktop-only UI scope and current layout findings: [desktop layout review](2026-10-14-desktop-layout-review.md). Mobile support is deferred.

Task management first increment delivered locally: [Task information, CRUD and Gantt](2026-10-14-task-management.md). Further task management features remain for separate decisions.

Repository function page add/view/remove and exclusive workspace: [Repository page](2026-10-14-repository-page.md).

Automation declaration and badges delivered locally: [classification delivery](2026-10-14-automation-labels.md).

Repository folders and whole-folder Plan copies: [delivery](2026-10-14-repository-folders.md).

Current Repository BMC tree, recursive directories and drag/drop: [delivery](2026-10-14-repository-tree.md). Supersedes the prior flat Repository folder UI and two-level Plan depth constraint for subtree preservation.

Latest handoff (2026-10-15): [complete current decisions, paths and verification](2026-10-15-handoff.md). Read this before resuming in a new conversation.

RF-01-001 integration audit (2026-10-15): [current local records, isolated runner verification and remaining gaps](2026-10-15-rf01-integration-audit.md). Repository and Plan already contain the exact current case; no Task exists in the audited live database. Next proposed increment is method metadata validation and Plan presentation.


2026-10-16: Plan Case operations now use the fixed BMC root, direct Python import, folder inline rename and drag/drop. Verified and deployed locally; see [Plan Case operations](2026-10-16-plan-case-operations.md).

## Latest status pointer — 2026-10-16 Plan source import

Read docs/status/2026-10-16-plan-source-import.md before continuing. The implemented toolbar/dual-tree workflow and version-aware conflict rules supersede earlier Plan .py picker and folder Add Case plans. Tests, copied-database startup checks and formal port 5000 deployment passed. All existing rows remain unchanged, integrity/FK checks passed, and the version-aware index and import endpoint are loaded. Preserve before-deploy.db and deploy-rows.json in the backup directory.
Test Case ordering (2026-10-19): all case-list views use folder-local natural numeric name ordering by default. A manual before/after drag stores a folder-specific custom order; folder Actions > Resorting restores automatic numbering for direct cases. Repository case-only batches and Plan case/source-case insertion support before/after anchors. Dashed allowed-area frames and active inside/upper/lower-half boxes show placement; self/cycle/locked/reverse-source targets are rejected. Source panes remain read-only. Persistent overrides are additive case_list_orders records, independent of definitions and Task evidence. See docs/status/2026-10-19-case-ordering.md.

Unified logs (2026-10-19): `context['log']` supplies section/http/check/finish; RF-01-001–003 use it. Platform-owned filenames include Task and case names. Formal service and six matching Plan copies updated with prior evidence preserved. See [Log interface, verification and deployment](2026-10-19-structured-case-logs.md), including the independently reproduced existing ordering-test failure.

Log filenames (2026-10-19): per-execution timestamp/Task/Case ID/type plus UUID; exclusive creation retains all prior disk logs. Supersedes fixed overwrite naming. See [delivery and validation](2026-10-19-log-naming.md).

2026-10-19: Task Log viewing and new-name PDF attachments verified with nine passing isolated tests; see `2026-10-19-task-log-attachments.md`.

2026-10-19: Single Test log deployed; supersedes split API/Execution logs. 54 tests (53 passed, one historical skip); see `2026-10-19-unified-test-log.md`.

2026-10-19: Platform-owned Test log / PDF messages now English; user, test source and device text retained. See `2026-10-19-english-test-log.md`.
2026-10-19: Test log checks now render inside their section, with explicit no-check notices and clear HTTP/final-result boundaries. See `2026-10-19-grouped-test-log.md`.


Latest local delivery: [2026-10-22 Dashboard/import Skip](2026-10-22-dashboard-import-skip.md). Read this and the 10/22 handoff before continuing.

Latest local delivery: [2026-10-22 Schedule working calendar](2026-10-22-schedule-calendar.md). Shared persistent manual day overrides affect both Task types; official holidays currently cover 2025–2027.

Latest UI delivery: [Schedule compact controls / drag panning](2026-10-22-schedule-compact.md). This supersedes the 120-day window and previous/next/date controls.

Latest delivery: [Schedule schedule editing / date dialog](2026-10-22-schedule-editing.md). Task bars now edit dates with mandatory new Note; date header uses a modal with two working-state choices.

Latest delivery: [Task Owner](2026-10-22-task-owner.md). Roster is web_ui/task_owners.json, initially TBD/David; add further user-supplied names there.

Latest UI delivery: [Schedule Task Info and reschedule dialog](2026-10-22-schedule-info-dialog.md). Name links and bars have independent navigation/edit behaviors.

Latest delivery: [Immutable Task History](2026-10-22-task-history.md). New Schedule reasons go to the append-only table; never put them in Notes or mutate/delete History.

Latest delivery: [Edit Task mandatory History](2026-10-22-edit-task-history.md). PATCH /api/tasks date changes now require History and original-date expectations.

2026-10-27 local refinement: [Task List compact layout](2026-10-27-task-list-compact.md) applied; source not yet published.

2026-10-27 local refinement: [Unified Task Info](2026-10-27-task-info-unified.md) applied for both Task types under global Task only; Schedule names link there. Not yet published.

2026-10-27 local update: [Task cell editing and Actual dates](2026-10-27-task-cell-edit.md) deployed to loopback service, 74 Python tests and isolated browser mutation checks passed; not published.

2026-10-27 local refinement: [paired Task date dialogs and range validation](2026-10-27-task-date-pairs.md), not yet published.

2026-10-27 local update: [Task iDesign ID and FW Package](2026-10-27-task-reference-package.md) deployed; 67 tests and preview browser edits passed. Not published.

2026-10-27 local refinement: [metadata double-click and firmware summary](2026-10-27-task-meta-interaction.md), not published.

2026-11-13: Spec Ref. citation spacing corrected in preview and exported reports; see [handoff](2026-11-13-spec-ref-spacing.md).

2026-11-13: Approved report spacing refinements deployed; see [handoff](2026-11-13-report-spacing.md).

2026-11-13: Cross-chat Note/RF-01-011 changes integrated; deployment and installed-case synchronization remain pending. See [handoff](2026-11-13-cross-chat-integration.md).

2026-11-30 · [Case History 實作與隔離驗證](2026-11-30-case-history.md)。

2026-11-30 · [Plan 測項註記與配置複製](2026-11-30-plan-case-note.md)。

2026-12-01 · [Plan 操作與資料夾排序](2026-12-01-plan-controls.md)。

2026-12-02 · [新對話入口：測項庫 UI 調整交接](2026-12-02-repository-ui-handoff.md)。

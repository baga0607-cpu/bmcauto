# BMC Agent v4.0 Task Management Status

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

Latest update · Latest update · 2026-12-21 · [Step 與 Checkpoint 權責、復原誤判與發佈交接](2026-12-21-step-checkpoint-handoff.md)

2026-12-21 · [單檔測項統一為 run(ctx) v0.62](2026-12-21-run-ctx.md)

2026-12-21 · [單檔入口與預覽修復 v0.61、開發期世代選擇](2026-12-21-case-entry-preview.md)

2026-12-21 · [Execution 多任務並行與中斷復原 v0.60](2026-12-21-parallel-execution.md)

2026-12-18 · [Execution multi-Task monitoring and Case Report v0.59](2026-12-18-execution-monitor.md)

2026-12-18 · [Execution monitoring and Case Report placement decisions](2026-12-18-execution-monitor-decisions.md)

2026-12-18 · [Plan and Execution root folder background v0.58](2026-12-18-root-folder.md)

2026-12-18 · [Execution UI first, DUT Config routing next](2026-12-18-execution-ui-and-dut-config.md)

2026-12-18 · [DUT Config v0.57, Task inventory and capture history](2026-12-18-dut-config.md)

2026-12-16 · [Execution v0.56, Plan colors and hover behavior](2026-12-16-execution-brand.md)

The following overview describes the 2026-09-30 baseline.

## Current Direction

BMC Agent is moving from a simple project/plan/build test runner into a Jira/QMetry-style test management workspace. The current UI supports readable light and dark themes in a focused workspace with a global dashboard, project workspace overview, dedicated plan/task/execution detail pages, and a left navigation model.

The product language is now centered on:

- Project
- Test Plan
- Task
- Test Execution
- Reports
- Issues
- User Management

Legacy Build wording should be avoided in new UI, API, and model work. A Task can still carry firmware information through task setup metadata.

## Completed UI / UX Work

- Added a Jira/QMetry-style global dashboard for all projects.
- Added project workspace overview for a selected project.
- Split high-level navigation into dashboard, test cases, executions, reports, projects, and reserved future modules.
- Changed top toolbar behavior so selecting the current project can still navigate back to Project Workspace.
- Improved browser back/forward behavior through URL state.
- Simplified project workspace panels and removed redundant action areas.
- Added Task Detail and Execution Detail surfaces to reduce dependence on the old combined page.
- Kept unavailable modules visually disabled with no modal alerts.
- Fixed `normalizeViewId` initialization so dashboard/project loading no longer fails with a frontend ReferenceError.

## Completed Database / Backend Work

- Renamed the active data model from Build to Task.
- Replaced `builds` / `build_testcases` database tables with:
  - `tasks`
  - `task_testcases`
- Removed legacy model aliases such as `Build`, `BuildTestCase`, `build_id`, and `builds`.
- Added `task_metadata` on `tasks` for Task ID, owner, firmware version, IDesign link, and related setup fields.
- Added task CRUD and task testcase APIs using task terminology.
- Added contract and isolated lifecycle regression coverage in `web_ui/tests`.

## Implemented Current-State Model (2026-09-17)

The approved [Plan Folder and Task current-state design](../superpowers/specs/2026-08-24-plan-folder-and-task-current-state-design.md) supersedes the earlier execution-attempt design. Implementation and verification are tracked in the [implementation plan](../superpowers/plans/2026-09-17-plan-folder-current-state.md); implementation is complete in `codex/plan-folder-current-state-20260917`, with [verification evidence](2026-09-17-plan-folder-current-state-verification.md). The implementation and later UX refinements were integrated into local main and formal port 5000 on 2026-09-30 after user approval. See the [formal release](2026-09-30-formal-release.md).

- Plan Folders are explicit, persistent nodes with at most root and child levels. Empty folders remain visible and all origins share the same CRUD rules.
- Tasks reference only live Plan Test Cases in their own Plan. Renames and moves appear immediately; removed scope and deleted testcases disappear from current reports.
- Task Test Cases retain only their latest result, using TBD, Running, Passed or Failed. A selected rerun overwrites selected results and leaves unselected results intact.
- Active execution locks the Plan against structural and scope mutation. Stop preserves completed results and returns unfinished Running entries to TBD before releasing the lock.
- Summary Reports query current scope, current metadata, live testcase names/folders and latest evidence.
- Task Snapshots, Archived Test Cases, Run History, execution attempts and historical comparisons are not part of the implemented model.

## Historical Verification (2026-09-17)

The isolated implementation passed 119 Python tests and 46 JavaScript tests, inline script parsing, compilation, fresh-copy migration twice, and real Chrome workflow validation. See the [verification report](2026-09-17-plan-folder-current-state-verification.md) for commands, database isolation, browser evidence and limits. Main's original source hashes and Git status are unchanged.

## Latest design and delivery

The [consolidated design](../superpowers/specs/2026-09-30-plan-task-workspace-current-design.md) covers manual results, log display, Plan grouping, navigator/preview, compact menus and theme readability. See the [delivery plan](../superpowers/plans/2026-09-30-plan-task-workspace-delivery.md) and [formal release](2026-09-30-formal-release.md) for the later 138 Python / 68 Node test results and browser verification. These counts describe that release verification, not a new test run.

## Next Action

Publish the approved implementation and current documentation to GitHub as requested. Keep formal and preview databases independent; no additional feature work is scheduled. Historical execution-attempt proposals remain superseded.

## Full formal GitHub synchronization

The user subsequently authorized publishing all formal implementation commits and local TC assets to GitHub main, with runtime data backed up separately. See [synchronization and backup](2026-09-30-github-formal-sync.md) for fresh validation and restore instructions.

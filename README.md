# BMC Agent

2026-12-24　**下一次討論 Test Report**　[複製新對話接續指令](docs/status/2026-12-24-v0.67-next-chat-prompt.md) · [v0.67 M1～M5 與正式發佈完整交接](docs/status/2026-12-24-v0.67-m1-m5-release-handoff.md)

2026-12-24　**v0.67 正式版**　[發佈與驗收](docs/status/2026-12-24-v0.67-release.md) · [操作指南](docs/status/2026-12-24-v0.67-execution-test-log-guide.md) · [M5 候選版驗收](docs/status/2026-12-24-v0.67-m5-release-candidate.md) · [規格](docs/status/2026-12-24-v0.67-design-and-acceptance.md) · [P0～P16 計畫](docs/status/2026-12-24-v0.67-implementation-plan.md)。Test Report 改版另案討論。

[v0.67 release notes](RELEASE-NOTES.md) · [v0.66 release notes](https://github.com/baga0607-cpu/bmcauto/blob/v0.66/RELEASE-NOTES.md) · [Installation and upgrade](INSTALL.md) · [v0.66 release evidence](docs/status/2026-12-22-step-checkpoint-m7.md) · [Step and Checkpoint M1–M7 handoff](docs/status/2026-12-22-step-checkpoint-m1-m7-handoff.md) · [New chat prompt for v0.66](docs/status/2026-12-22-v0.66-next-chat-prompt.md)

To reproduce the distribution from tag v0.67 with Python 3.12 on Windows, run python tools/release/build_release.py ../BMCAgent-v0.67.zip in a clean checkout. Use a new output path. The builder checks every packaged file against tools/release/v0.67.sha256.

A local Windows-friendly test workbench for BMC validation. The Flask web UI manages Project → Plan → Task → Report, with a standard Test Case Repository. No Node.js or npm setup is required to run the application.

## Start locally

Install Python dependencies in your virtual environment, then start the service:

```powershell
python -m pip install --only-binary=:all: -r requirements-windows.txt
python main_program/main.py
```

Open http://127.0.0.1:5000. The service binds to localhost with debug and reloader disabled. See the [Windows launcher](tools/windows-launcher/README.md) for operator sign-in.

## Workflow

1. Create a Project and a Test Plan for a SKU or test scope.
2. In Test Case Repository, import one `.py` per standard Test Case. Each import receives a UTC timestamp as its source version.
3. Add Repository cases to the Plan. The Plan owns independent Python files and editable parameters.
4. Configure Task connections and select cases from the Plan. Each managed run uses a snapshot of its source and parameters. Changes to shared Plan parameters apply to subsequent runs.
5. Run the selected cases in Execution. Pin other Tasks to monitor them together. Tasks with independent DUT resources may run concurrently. Closing the browser leaves managed runs active.
6. Select a case to inspect its steps. Open Report or Test Log from the preview. In Test Log, use Export Log to save the complete available snapshot as a standalone HTML file.

See the [current handoff](HANDOFF.md) for known recovery limitations. Before updating a populated installation, back up its database and Plan files. Existing sources that still declare `execute()` need migration. The local development history reset described in the handoff was a one-time operation.

## Single-file interface

Declare literal `TEST_CASE` metadata with integer `schema_version` 1 and a nonempty list of numbered steps in `test_method`. Define a single synchronous `run(ctx)`. Read Plan parameters from `ctx.parameters`. Call `step = ctx.step(n)`, `step.start()`, then report the operation with `step.outcome(...)` and finish the Step explicitly. Declare `target_required` on each Checkpoint and record every observation before completing it.

See the [author guide](docs/case-py-author-guide-v1.md) and [RF-01-001 example](testcases/RF-01-v1/rf_01_001_version_discovery_endpoint.py) for the complete declaration and reporting API.

## Source and runtime layout

- `web_ui/app.py`: local HTTP service and Task execution worker.
- `web_ui/single_case.py`: Repository imports, Plan copies, metadata and editable definitions.
- `web_ui/plan_state.py`: transactional scope, folder, deletion, migration and lock rules.
- `web_ui/static/index.html`, `workbench.js`, `workbench.css`: English file navigator UI.
- `web_ui/workspace/`: SQLite database, current logs and generated reports.
- `main_program/testcase_database/scripts/<case-id>/case.py`: independent Plan Python files.
- `main_program/console_helper.py`: console support shared by cases.
- `docs/status/`: delivery and verification records.

The legacy block editor, builder, Golden publishing and unscoped runs are retired. Single-file cases execute their declared Steps and Checkpoints. Historical implementations and obsolete test contracts are preserved under `docs/archive/ui-redesign-20261007/`. Existing DB records and evidence are retained; retired cases must be replaced through the Repository to execute.

## Verification

Run Python tests with isolated `BMC_WEB_UI_WORKSPACE_DIR`, `BMC_MAIN_PROGRAM_DIR` and writable TEMP/TMP paths. Do not point mutating tests at your runtime database. See `docs/status/2026-10-07-workbench-ui.md` for the current offline browser and backend verification. Real DUT execution has not been performed by those checks.

## Task management

Open Task management in the top bar. Task information displays all Tasks and a planned-date Gantt chart. New Task selects an existing Project and Plan; Edit changes its name, start/end dates and notes; Delete requires confirmation. Leave both dates blank for an unscheduled Task. End dates are inclusive and dates do not start tests automatically. Click a Task name to open its scope, connection settings, execution and results. Editing preserves existing metadata, scope and connections. Project/Plan assignment stays fixed after creation. Active Plan execution locks management writes.

## Repository folders

BMC is the fixed root in the single Repository directory/Test Case list. Use each directory row?s New folder button to create a child. Non-root rows also offer Edit and Remove. Drag Test Case rows onto a directory to move them. Drag a directory onto the top/bottom edge of another directory to reorder, or onto its center to move inside it. Changes persist after refresh. Removing a directory and its descendants deletes their standard cases after confirmation; Plan copies remain independent.

In a Plan, select a destination folder, choose Import Case, check the desired source folder and select Import. This copies the selected directory and its full subtree into the Plan with independent Python files/settings. Existing Plan case names are skipped with a count. Use Check Version to review and explicitly apply later updates to Plan copies.

The Repository list supports folder collapse and mixed batch selection. Batch-selected directories/cases can be dragged together or deleted after confirmation. Confirm deletion is left of Cancel.

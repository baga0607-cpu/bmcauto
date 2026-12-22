# Execution tree and timing

Execution groups Task members by Plan folder path. Shift selects a range in visible order and Ctrl toggles individual members. Folder collapse and case actions preserve selection. Batch selection updates are atomic and respect execution locks. The retest badge follows the case name.

The worker measures elapsed milliseconds with the monotonic clock. Task summaries expose the latest duration per membership. Stopping a running case records time spent. Queued or never-timed cases have no duration. The footer sums known latest durations across the full Task, including filtered and collapsed rows.

Verified in a disposable SQLite workspace using the project virtual environment. Python unittest modules test_case_stop, test_plan_current_state, test_workspace_summary, test_block_migration and test_mixed_case_selection passed with one skipped test. A separate atomic batch-selection check passed. Headless Chrome with fixture API responses verified folder collapse, Ctrl/Shift selection, total time and inline retest badge placement. Production service restart and live DUT execution were outside this verification.

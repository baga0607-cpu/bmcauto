# Windows desktop launcher

## Safety operator sign-in

For a trusted, single-user Windows desktop, run the **Local** launcher or
`main_program/main.py` as the signed-in Windows user. Before starting the
server, set `BMC_SAFETY_OPERATORS` in its environment to an explicit list
of approved Windows account names in `DOMAIN\user` form, separated by commas.
Match the Windows account's spelling and case. An empty list denies all
manual safety actions. Do not store account assignments in the release ZIP.
Apply changes by restarting the service once it is safe to restart.

1. Open `http://127.0.0.1:5000` and choose **Safety** or **Review lock**.
2. From the installed BMCAgent folder, run `safety-login.cmd` as the same
   Windows user. Only this user can open the Windows CurrentUser DPAPI challenge.
3. Enter the single-use code within 60 seconds. **Sign out** after the action.
   A new login replaces the previous session. The session expires after
   15 minutes, is kept in page memory, and does not survive a service restart.

This login covers manual safety decisions. It does not authenticate the
whole workbench. Use trusted Case sources only. Do not expose this desktop
service to untrusted users. The LAN launcher does not enable desktop sign-in.
For remote operation, a trusted WSGI host must set REMOTE_USER from an
authenticated principal. Never map an untrusted HTTP header to REMOTE_USER.

## Cleanup logs

The worker may report Awaiting Cleanup while the Task is still active.
Read the published Task result after Cleanup. The final raw file and
downloaded Test Log share the same content. If the file is locked during
replacement, close its viewer. Startup retries only pending files matching
the committed result, without repeating a device operation.

These are the tracked sources for the desktop shortcut's runtime scripts.
Deploy the files together into the existing sibling `bmca-runtime` directory;
do not run them in this source folder. The layout is:

- `<workspace>/BMCAgent/.venv/Scripts/python.exe`
- `<workspace>/BMCAgent/web_ui/workspace/testcase_meta.db`
- `<workspace>/bmca-runtime/launch.ps1`
- `<workspace>/bmca-runtime/python/python.exe` (Windows venv child interpreter)

The existing desktop shortcut invokes `powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "<workspace>/bmca-runtime/launch.ps1"`.
It now offers **Open BMCAgent**, **Restart service**, and **Cancel**, with Local / LAN selection defaulting to the current listener mode.

- Open reuses an existing healthy service in the same mode.
- Restart reloads the service even when its mode is unchanged.
- Changing mode through Open still requires confirmation.
- Active or unverifiable execution blocks restart.
- Owned listener and its verified Python launcher ancestors are identified by exact executable and server script paths, with process creation identity rechecked before stopping. PID-file equality is not required; unrelated/reused PIDs are never stop targets.
- Before restart, the SQLite backup API creates a consistent backup under `backups/restart-<timestamp>`. Post-start verification checks all table fingerprints, integrity and foreign keys; it records CP schema availability. A failure is reported, not silently restored over current data.
- Existing saved test judgements are not rewritten. LAN firewall behavior is retained and requires Windows elevation.
- The tool serially checks active runs before backup and immediately before stopping; it does not implement a global maintenance lock. Do not start a new test concurrently with a restart.

Unattended restart (uses the same service workflow):

`powershell.exe -NoProfile -ExecutionPolicy Bypass -File "<workspace>/bmca-runtime/launch.ps1" -Action Restart -NoBrowser`

Omitting Mode preserves Local / LAN mode. `-Action Open -NoBrowser` opens/starts without a dialog; a mode change requires explicit Restart.

Verification (no DUT requests):
- `powershell.exe -NoProfile -File test-service-control.ps1`: mocked ownership and active-run guards; no live termination.
- `powershell.exe -NoProfile -STA -File test-launcher-dialog.ps1 -OutputPath <png>`: off-screen native button rendering/clicks; no service action.
- `python test-restart-backup.py`: temporary SQLite backup/verification tests. Set TEMP/TMP to a writable directory.

Production deployment details: [2026-11-12 restart handoff](../../docs/status/2026-11-12-desktop-restart-cp.md).

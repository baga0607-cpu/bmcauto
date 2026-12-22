# BMCAgent v0.66-rc.2 · Step 與 Checkpoint

此為 M6-B 後續本機回歸候選版，未發佈。以 Windows x64、Python 3.12.14 為驗證環境。套件內 SHA256SUMS.txt 記錄每個檔案的指紋。安裝前先核對由交付者另行提供的 ZIP 指紋。請在全新目錄解壓縮，不要直接覆蓋現場檔案。

## 空白安裝

在解壓縮後的 BMCAgent 目錄執行下列 PowerShell 命令。先確認 5000 埠未被占用。以下啟動命令僅供日後核准的安裝環境使用。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --only-binary=:all: -r requirements-rc-windows.txt
.\.venv\Scripts\python.exe -m pip check
.\.venv\Scripts\python.exe main_program/main.py
```

本機操作員登入及授權設定見 [Windows 啟動與安全處置](tools/windows-launcher/README.md)。預設拒絕人工安全處置。

空白庫從 Repository 工具列匯入 repository_exports 清單所列的 13 份 Python，或選用 testcases/RF-01-v1 的同版作者來源。兩者只選一組。作者契約見 [作者指南](docs/case-py-author-guide-v1.md)。test_assets 為測試夾具，舊報表範例僅供相容性測試。

## v0.62 升級演練

1. 凍結新工作，確認無活動 Task、待處置批次、未決寫入、未終止程序或待處理的鎖。停止服務後備份整組程式、web_ui/workspace、main_program/testcase_database 與設定。清點路徑、檔案雜湊和腳本版本。保留原件，另在隔離目錄操作。
2. 以新版工具執行 `python tools/windows-launcher/restart-backup.py before <副本DB路徑> <新備份目錄>`。此命令只備份 SQLite。指定 BMC_WEB_UI_WORKSPACE_DIR 和 BMC_MAIN_PROGRAM_DIR 為副本的絕對路徑，從 web_ui 執行 `python -c "import app"` 觸發結構維護。
3. 更新任何來源之前執行同工具的 `after-upgrade`，使用相同的資料庫和備份目錄。它只接受相符的備份、原有資料列不變、結果約束加入 Error、兩張新的空白安全表及必要鎖約束。任何錯誤都應停止升級並檢查。一般重啟沿用 before 和 after，不能用升級驗證來忽略資料變動。
4. 僅對前一版可核對的標準測項使用 Repository 批次取代預覽，核對 13 支差異後確認。再逐 Plan 執行 Check Version、檢查差異與確認。若部署有個別修改或數量不同，逐項確認範圍。不要重跑歷史重設或 v0.62 一次性轉換。已完成 M4 的環境跳過上述遷移。
5. 驗證外鍵、完整性、歷史、Plan 參數、結果及日誌。重啟後確認不會再次增加歷史。無法安全結案時先隔離設備、保存現場與新證據，再決定如何還原匹配的程式、SQLite 與全部對應腳本。回復資料庫不會復原設備。

## 回歸測試

只在獨立目錄和專用資料庫執行。測試環境另需 Node 24、Playwright 1.62.1 及 Chrome，設定 PYTHON 指向虛擬環境的 Python。設定 PYTHONPATH 指向 web_ui 與 main_program，BMC_WEB_UI_WORKSPACE_DIR、BMC_MAIN_PROGRAM_DIR、TEMP 及 TMP 均指向測試副本。於 web_ui/tests 執行 `python -m unittest discover -v`。另設定 BMC_REPORT_QA_DIR 指向空白報表夾具目錄。

```powershell
python -m unittest test_report_method_table test_report_preview test_report_html test_conditional_pass test_step_m3 test_manual_task_results.ManualResultTest.test_manual_change_preserves_execution_and_logs_endpoint test_workbench_contract.WorkbenchContractTest.test_legacy_records_are_readable_without_importing_their_code
$env:BMC_HTML_REPORT_QA = "$env:BMC_REPORT_QA_DIR/methods-fixture"
$env:BMC_CP_REPORT = $null
node --test --test-concurrency=3 (Get-ChildItem -Name *.test.cjs -Exclude standalone_report.test.cjs)
$env:BMC_HTML_REPORT_QA = "$env:BMC_REPORT_QA_DIR/html-fixture"
$env:BMC_CP_REPORT = "1"
node --test standalone_report.test.cjs report_preview.test.cjs
```

歷史 17 支啟動測試在未提供原始資料庫時使用合成資料。另以 tools/windows-launcher 下的 test-restart-backup.py、test-service-control.ps1 及 test-launcher-dialog.ps1 驗證備份及啟動器。主程式 Console 測試限模擬模式。

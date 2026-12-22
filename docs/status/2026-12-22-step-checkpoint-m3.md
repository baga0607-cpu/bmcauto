# Step 與 Checkpoint M3 · P5 至 P6

2026-12-22 台北時間。承接 [M2](2026-12-22-step-checkpoint-m2.md) 和 [設計決策](2026-12-21-step-checkpoint-design-decisions.md)。本機實作與隔離驗證完成，等待使用者確認後才進入 M4（P7 至 P8）。正式環境仍為 v0.62。未修改正式 SQLite、Repository、Plan 副本、Case History，未重啟 5000 或發佈平台程式。不要重跑 v0.62 一次性轉換。

[私有設計書 v0.65-M3](https://github.com/baga0607-cpu/bmcagent-design/commit/ad8f6c77e064f85e012fda7b6a407a2cec39a21a) 以 main 的 blob `3640291893600b5c3f0e511d29d16215bcd14e5a` 更新作者契約、工作台、報告、復原處置、API、驗收和修訂紀錄。提交後回讀 main，blob `d988454ec01b1d4eaf5e2e30e1230799173f2661` 和全文一致。

## P5 · 作者與來源

- [作者指南 v1](../case-py-author-guide-v1.md) 已更新同步 run(ctx)、顯式狀態、逐筆證據、受阻處置、通訊事實、復原及 Cleanup。第一段範例經匯入與執行測試。
- [平台測試資產](../../test_assets/redfish) 與 [作者來源](../../testcases/RF-01-v1) 各 13 支 RF-01-001 至 013。合計 46 個 Step、84 個 Checkpoint。兩處對應流程、程式與檢查宣告一致。逐檔核對保留 created_at、modify_from 指向原 modified_at、modified_at 為本次台北時間，更新英文修訂摘要。原始對照在工作區 bmca-runtime/m3-1222 的 assets-original 及 author-original。
- 移除重複 Step 管理、判定旗標與 final 參數。採用 target_required、顯式操作 Outcome、逐筆 observe 與 evidence_ids，Record 和操作 Actual 分開。保留原驗證目的與參數。HTTP 轉址錯誤回報通訊事實，重複標頭逐筆保留。RF-01-009 部分遍歷保留先前觀察，RF-01-012 各跳處理 Link，RF-01-013 先取得檔案再辨識，避免多檔案回頭執行前一步。

## P6 · 工作台與報表

- [工作台](../../web_ui/static/workbench.js) 的 Execution 在執行中提供 Safety，選定 Task 後可查已保存 Step、觀察、受阻與錯誤、鎖定群組、逆序 Cleanup 和稽核。Refresh 重讀。依狀態與身分提供查證、重試、人工確認、豁免、確認程序終止、Stop 後查明寫入及恢復。安全條件未滿足時限制一般 Resume、Restart 或 Skip。結案後以 Review lock 查證並釋放 Held，Safety history 查最近紀錄。
- [安全處置](../../web_ui/execution_safety.py) 沿用 M2 信任的 WSGI REMOTE_USER 和 BMC_SAFETY_OPERATORS，未設定時僅檢視。waive、release 必須由同一人確認伺服器回傳內容。前端不傳入操作者身分。實際部署須先配置受信任登入及授權名單。
- [投影](../../web_ui/case_projection.py)、[報表](../../web_ui/report_html.py)、[矩陣](../../web_ui/static/plan_matrix.js) 保留 Action、Outcome、Checkpoint 順序和各自狀態、判定、原因與說明。Test Log 列出各判定筆數與樣本，HTML 可展開逐筆資料及通訊證據。中斷後依已確認事件重建進度和證據，Stop 時保留可信 FAIL。報表保留錯誤、Cleanup 及執行識別，Error 獨立統計。舊快照和歷史分開儲存的 Log 仍可讀取。
- 測試依現有查詢契約改為摘要不帶大量證據、由單一 logs 端點讀取，另查 SQLite 確認原分欄資料未變。修正狀態切換時空的串流參照。Scope 測試等工作台就緒後才程式化開啟抽屜。

## 隔離驗證

採用 M1 的隔離複本方式。以虛擬環境 Python、獨立 Flask、SQLite、模擬 HTTP 與本機子程序驗證。Node 使用無頭 Chrome。以下路徑相對於工作區，重跑與專項不可和完整回歸相加。

- `bmca-runtime/m3-verify-1222/focused.log` 最後版 148/148 通過。執行 `python -m unittest -v test_rf001_json_type_display test_rf01_method_items test_rf01_v1_cases test_rf011_schema_retrieval test_rf012_coverage test_rf01_series_audit test_case_m1 test_case_log_integration test_conditional_pass test_step_m3 test_execution_safety test_report_method_table test_report_preview test_report_html test_report_presentation`。包含 13 支正常與條件路徑、每支首個 GET 逾時與本文截斷共 26 種受阻情境、RF-01-009 先 PASS 後中斷、001／002／012 每一事件切點重播、Stop、Cleanup 及報表。已收到的 GET 不重送。只送出尚未收到回應的唯讀 GET 可重新送出，已承認事件前綴、命令識別、證據及觀察一致。
- `bmca-runtime/m3-1222/final.log` 在最後補入 RF-01-009 部分遍歷測試之前，`python -m unittest discover -v` 共 527 項，525 通過、1 失敗、1 略過。失敗為 M2 已知 test_relative_testcase_move_preserves_target_position_and_source_order，缺歷史 17 支 Case 資料庫略過啟動測試。上述專項已包含最後的 RF-01-009 調整。
- `bmca-runtime/m3-ui-1222/overall.log` 共 87 項，76 通過、11 失敗。使用 Python 測試產生的 BMC_REPORT_QA_DIR 和 methods-fixture。另切換 html-fixture 及 BMC_CP_REPORT=1，`extra.log` 的 standalone_report 與 C-PASS 預覽 2/2 通過。Scope 測試修正載入時序後 `scope1.log` 至 `scope3.log` 連續三次通過。其餘 10 項與 M2 同名，包括 case_order_drag 六項、case_windows、execution_workspace、hierarchical_selection、repository_multi_import。保留鎖的必填、取消及二次確認使用瀏覽器模擬 API，後端授權和實際 SQLite 流程另由 test_execution_safety 驗證。
- 未連實機 DUT，未驗正式登入、真實斷電或正式部署。此次不處理 Result Annotation、Execution Activity Log 細部設計及並行壓力上限。

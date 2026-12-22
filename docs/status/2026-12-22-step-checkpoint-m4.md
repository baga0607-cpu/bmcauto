# Step 與 Checkpoint M4 · P7 至 P8

2026-12-22 台北時間。承接 [M3](2026-12-22-step-checkpoint-m3.md) 及 [已核准設計](2026-12-21-step-checkpoint-design-decisions.md)。使用者已核准 M4 範圍。本機已完成資料切換及技術驗收，狀態為 Verifying。平台程式沒有推送遠端，使用者驗收及發佈另記。正式服務限 [127.0.0.1:5000](http://127.0.0.1:5000/)，沿用工作區 bmca-runtime/start.ps1 和 server.py，未開 LAN、debug 或 reloader。執行模式 managed。開工時 5000 未監聽，沙箱啟動的程序隨命令結束，10:45 在主機環境啟動後完成正式唯讀驗證。

[私有設計書 v0.66-M4](https://github.com/baga0607-cpu/bmcagent-design/commit/27eb34e2526b9a1692c149ea2b0d74ee80b33c09)。最初讀取 v0.65-M3 的 d988454ec01b1d4eaf5e2e30e1230799173f2661。同步時保留其後 v0.65-M3.1 文件治理與 M3.2 閱讀介面，以 M3.2 的 blob `aab26c09e2b2311565a0bff8c9aef806aa4dc1b9` 合併，回讀 blob `5ea8c3271f21f6146bf231cd375c1f9ba54d649f` 及全文一致。

## P7 · 本機遷移及回復

- 切換前 2 個執行 Task 均閒置，另有 5 個規劃 Task。無 Running、未決批次或執行事件。全部 Plan 腳本與舊 Repository 相符。13 支舊標準來源與 M3 作者原檔相符。採用 testcases/RF-01-v1 的新版作者檔，維持原始建立時間和 M3 修訂時間，modify_from 經平台規範化後和原版相符。
- 工作區備份 `bmca-runtime/backups/step-m4-20261222-104134` 含原 web_ui/workspace、main_program/testcase_database、切換前本機 web_ui 程式、作者檔及啟動紀錄。inventory.json 核對 446 個工作區及測項檔案。舊庫 SHA256 為 `3124cfedb83a5df23b3cf61b9ddff0b1544e761662aaae183d18a5429d694a15`。備份和測試副本含私有資料，留在本機。程式備份是 M3 本機版本，舊版已發佈基準為 d96f5270f0ed02374ecd91f9bb9a8722841b7df7。
- 將舊庫和腳本放在獨立副本，啟動既有 schema 維護，增加 Error 約束、resource_locks 和 safety_events。用 Flask 測試用戶端依版本預覽及確認批次取代，再以每個 Plan 的 Check Version、預覽 token 和確認更新副本。完成驗證後核對正式庫無異動，離線分檔替換，最後切換資料庫。沒有重跑 v0.62 一次性轉換，也沒有重設 Case History。
- 6 個 Project、7 個 Plan 中，三個目標 Plan 各更新 13 份。Repository 13 支沿用 ID，Case History 13 → 26，Repository Activity 148 → 161，Plan Activity 175 → 214。39 筆 testcases 只有 modified_at、settings_revision 變動，參數值、備註、順序與關聯不變。全部 26 筆 task_testcases 逐欄一致，保留 13 筆執行結果、1 筆人工改判、14 筆既有重測提示及其他原因。未重新執行正式 Task。
- 回復前先停止新執行並確認 worker、鎖及未決寫入，停服務後另存現場。若已出現新結果或新版資料，須先比對並決定保留方式，勿直接覆蓋。核對 inventory.json，從同一份備份還原原 SQLite 與對應的 39 份 case.py，必要時搭配相容舊版程式。啟動 M3 程式會執行新版 schema 維護。復原後再驗完整性、外鍵、來源、參數、舊證據和版本。switch.py 的回復演練只作用於隔離資料，禁止對已切換環境重跑 apply。

## P8 · 本次驗收

下列驗收均採 v0.66-M4 規格與本機程式基準。Windows 11 build 26200，Python 3.12.14，Node 24.22.1，無頭 Chrome。本機檔案及套件清單見工作區 `bmca-runtime/m4-1222/build.json`，176 個程式及測試檔案的清單指紋為 `c482533a276b41da93c04111cbe785f094203240681d1c6a74097873dc51fde4`。下表除另註外的路徑均相對於該 m4-1222 目錄。

| 驗收 | 環境、資料與操作 | 預期及實際 | 結論與證據 |
|---|---|---|---|
| AC-M4-01 | 備份副本跑 stage.py、verify.py，重啟後比較所有資料列。switch.py 在第 17 份檔案後注入例外，另演練整批還原 | 兩次均能還原，39 份檔案與原庫雜湊一致。重啟後 29 張表資料一致，無重複歷史 | 通過。stage.log、repeat.log、expected.json、rollback.log |
| AC-M4-01 | 正式庫啟動及瀏覽器驗收後再跑 verify.py live | integrity_check 為 ok，外鍵 0。舊 27 張表中 22 張相同、5 張有預期差異，2 張新安全表空白。正式庫 29 張表內容和演練結果相同 | 通過。apply.log、final-verification.log |
| AC-M4-02 | accept.py 讀三個已遷移 Plan 的 39 份來源，關閉設備網路並模擬 HTTP 回應 | 三組各 13 支正常路徑及參數提示、條件通過、失敗和受阻驗證均符合預期 | 通過。accept.log |
| AC-M4-02 | 正式 5000 執行 online.py、browser.cjs，僅允許本機 GET | 13 支標準來源和 39 份副本版本一致、各有 2 版歷史。14 份報表及 13 份舊日誌可讀。Repository 和三個 Plan 各 13 個圖示。三個 Plan 均可預覽 RF-01-002 五步及 Python Code。Execution 顯示 13 支。無寫入或 JS 例外 | 通過。online.py、browser.cjs、服務 stderr.log |
| AC-F02-01、02 | 隔離 Python 套件執行事件切點重播、未授權及舊憑證拒絕、Stop 和豁免 | 已存 GET 不重送、保留有效 FAIL、安全處置不得繞過 | 通過。../m4-suite-1222/full.log |
| 回歸 PY | 隔離 web_ui/tests 執行 python -m unittest discover -v | 528 項，526 通過、1 失敗、1 略過。相對移動順序 test_relative_testcase_move_preserves_target_position_and_source_order 與 M3 同名失敗。缺歷史 17 支 Case 資料庫，舊啟動測試略過 | 失敗。../m4-suite-1222/full.log |
| 回歸 UI | 隔離 Node --test，分用 methods-fixture、html-fixture，另測 C-PASS 預覽 | 主輪 87 項中 77 通過，附加 2 項均通過。10 項與 M3 同名失敗，case_order_drag 六項及 case_windows、execution_workspace、hierarchical_selection、repository_multi_import | 失敗。../m4-ui-1222/overall.log、extra.log |
| 實機與登入 | 真實 DUT、斷電、SSH、Console、受信任登入及安全操作員整合 | 本輪採用離線設備與模擬身分，未改正式登入設定。安全操作需受信任 REMOTE_USER 與 BMC_SAFETY_OPERATORS，未設定時拒絕人工處置 | 未執行 |

正式服務及資料已就緒。回歸未全綠，不把隔離測試當成實機證據。未執行程式遠端發佈、Result Annotation、Execution Activity Log 細部改版或並行壓力上限評估。

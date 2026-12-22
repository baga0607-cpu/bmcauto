# Step 與 Checkpoint 設計決策與交接

2026-12-21，台北時間。承接 [v0.62 現況、重現步驟與發佈交接](2026-12-21-step-checkpoint-handoff.md)。第 1 至 10-1B 節摘要記錄使用者逐項確認的決策。從第 10-2 節起依使用者授權採用建議方案。本文只記錄設計，尚未修改平台、測項、[現行作者指南](../case-py-author-guide-v1.md)或正式設計書。

**決策摘要**　平台保存每次通訊實際取得的資料。`case.py` 依 Step 目的回報操作結果，依 Checkpoint 標準回報每筆驗證。平台檢查流程、保存證據、復原進度，依有效判定與執行情形彙整 Case Final Result。

## 1–3　Step 的管理權責

- 作者在 `TEST_CASE` 宣告結構，在 `run(ctx)` 明確開始、結束 Step 與 Checkpoint，決定分支、重試、適用性與驗證涵蓋範圍。平台不以離開函式、已有一筆觀察或收到了回應推定完成。
- Step 共八種 Status。`Pending → Running → Completed` 是正常路徑。僅在 Pending 可直接指定 Skipped（不適用）或 Not executed（原應執行但未執行），兩者都要 Reason。Running 後不得改成這兩種狀態。
- 可復原中斷進入 Interrupted，續跑回到 Running。使用者在 Task 按 Stop 時，執行中或中斷中的項目可進入終態 Stopped。發生致命錯誤時進入 Error。保留 Task 層級唯一的 Stop 操作。
- 所有正常完成的 Step，包括只記錄版本的 Step，都要由 Case 明確回報一次 Outcome。Success 與 Failure 均可出現在 Completed。異常終止不得補造 Outcome。
- `step.record(value)` 可多次即時保存過程資料。`step.outcome(..., actual=...)` 保存唯一的操作摘要，兩者分開保存。Actual 使用 JSON 相容值，明確的 `null` 與未提供欄位分開處理。Success 不填 Reason，Note 可選。Failure 遵循 10-1B。

## 4–8　Checkpoint 與逐筆 Observation

Checkpoint 沿用八種 Status，另有 Incomplete。開始後尚無有效判定時，仍可附 Reason 轉 Skipped 或 Not executed。首筆判定被接受後不再允許這兩個狀態。可復原的中斷維持 Interrupted，不提前結案。

| Case 宣告的結束方式 | 條件 | 平台彙整的 Final Judgement |
|---|---|---|
| Completed | 至少一筆判定，已達驗證規則的結束條件 | 有 FAIL 就是 FAIL，其次 C-PASS，再其次 PASS |
| Incomplete | 至少一筆判定，後續受阻無法完成，附 Reason | 有 FAIL 就是 FAIL，否則留空並使 Case 受阻 |
| Skipped、Not executed | 沒有判定，附 Reason | 留空 |
| Stopped、Error | 平台依終止原因處理 | 留空，已接受的有效 FAIL 仍參與 Case 彙整 |

已取得足以按規格提早結束的判定，作者可明確完成。統計門檻、組合條件與允許部分失敗的測試先用 Record 保存樣本，再回報條件的整體判定。每一筆已接受的 FAIL 都有否決效力。

| 資料 | 責任與限制 |
|---|---|
| Judgement、Actual | Case 必填。Judgement 為 PASS、C-PASS 或 FAIL，Actual 可明確為 JSON `null`。 |
| Expected | 宣告時提供預期條件。個別 Observation 可附上當次比較的具體值，兩者並存。 |
| Reason、Note | Observation 的 FAIL 必填 Reason。PASS、FAIL 的 Note 可選，C-PASS 的 Note 必填。與 Step Failure 的雙欄必填分開驗證。 |
| Evidence ID | 平台為各次實際互動建立識別碼。Case 以 `evidence_ids` 明確引用，可多對多、可跨 Step，限同一次 Case 執行已存在的證據。平台拒絕不存在或越界的引用。 |
| Target ID | 每個 Checkpoint 明定布林值 `target_required`。True 時每筆必填，False 時禁止提供。由 Case 選用穩定、能辨識對象的字串，區分大小寫，禁止空白值、首尾空白、控制字元和機密。可重複觀察同一對象。 |
| Observation ID | 平台在同一次 Case 執行跨 Checkpoint 依序產生 `OBS001` 等唯一識別碼。 |
| Sequence、Timestamp | 各 Checkpoint 的 Sequence 從 1 起算。平台接受時記錄台北 ISO 8601 時間至微秒，test.log 顯示至毫秒，Report 至秒。順序依序號。 |

Target 可事先列出或在執行中探索。Case 負責決定是否列舉完整、對象增減的意義與何時結束。平台保留探索證據、順序和已接受的觀察，不另建 Target Name、註冊程序或 Target 狀態。Target ID 不單獨作為去重依據。

## 9　流程與平台防呆

### 9-1 至 9-7　順序、收尾與迴圈

1. 一次 Case 執行依宣告順序逐一處理 Step，包含略過與未執行。最多一個 Running Step。每個 Step 只進入一次。迴圈、Retry、BMC Reset Stress Test 均在 Step 內處理。
2. 同一步的 Checkpoint 可交錯執行、自由排序，各自只開始和結束一次。事件按實際順序保存，摘要和報表按宣告順序顯示。
3. 整個 Step 為 Skipped 或 Not executed 時，平台以同一筆交易讓所有子項繼承狀態和 Reason，不補執行時間或判定。
4. 回報 Outcome 前須收妥受管命令、停止監控並處理未決寫入。回報後仍可分析既有資料、Record、開始或繼續 Checkpoint、送出 Observation 及結束項目。禁止再送命令、重試或啟動監控。
5. Case 必須先結束當前 Step，再使用 `ctx.skip_remaining(reason)` 或 `ctx.not_executed_remaining(reason)` 一次處理其餘 Step 與子項。FAIL 不會自動終止 Case。正常返回仍有未處理項目，平台記 Case Error。

### 9-8　錯誤、還原與資源

- Case 誤用介面、漏填必填欄位或未處理的作者程式錯誤歸 Case Error。平台工具、保存、復原或狀態管理自身故障歸 Platform Error。只有有效的驗證 FAIL 能判定 DUT Fail。環境或前置條件無法滿足時，依受阻流程處理。
- 靜態檢查一次列出可發現的違規。執行中第一次致命錯誤立即停止接受一般測試操作，即使作者攔截例外也無法繼續送命令。保留已完成項目與有效資料，進行中項目標記 Error，尚未進入的維持 Pending。允許受控的還原與資源釋放。
- Case Error 後，須確認 worker 結束、環境安全、無未決命令或 Cleanup，且平台資料可信，才可執行下一支。Platform Error 預設暫停受影響的 Task，確認平台恢復後才繼續。已 Error 的 Case 不得直接續跑。未受共同故障影響的其他 Task 可繼續。

**Cleanup**　Case 在變更環境前持久登錄還原工作。正常還原 Step 與異常 Cleanup 共用查證及還原函式。先讀現況，避免覆寫第三方變更，還原後再次確認。正常 Step 已驗證完成即結清該筆。正常返回、錯誤或 Stop 時，平台以後登錄先執行的順序處理餘項，不產生虛構 Step。連線與 worker 的釋放由平台另行管理。

- 六種狀態為 Pending、Running、Completed、Failed、Blocked、Waived。任何一筆 Failed 或 Blocked 即暫停所有剩餘 Case Cleanup 與後續 Case。Task 進入 Interrupted，維持鎖定。未處理完畢前顯示已知 FAIL 或 Error，暫不發布正式結果。
- 提供重新查證、先查證再重試，以及作者事前明確允許且具備驗證依據的 Manual Confirmation。人工確認須記錄操作者、時間、依據與說明。無法證明完成時不可確認。完成後依序處理其餘 Cleanup。需人工介入的 Task 等待 Resume，人工確認不產生 C-PASS。
- 確實無法完成時，授權人員可逐筆 Waive Failed、Blocked，或已證實無法執行的 Pending。不得豁免 Running 或 Completed。須記錄原因、環境處置、身分、時間及二次確認。任一 Waived 即終止本輪後續 Case，剩餘還原責任仍逐筆處置。Stop 不等同 Waive，Waive 不解鎖。

**Resource Lock**　獨立持久保存每輪 Task 的資源群組。啟動時以同一交易確認與鎖定全部 BMC LAN、DUT OS、Console Server 位址及埠，埠不明時保護整台 Console Server。以執行身分和當前持有權憑證檢查操作，接管復原時更新憑證，拒絕舊 worker。

重啟、修改 IP、停止或結案均不自動釋放未解風險。有未解風險時整組保留，禁止搶占、逾時解鎖及同一 Task 重新啟動或刪除。執行結束後不永久鎖住整個 Plan。釋放須確認 worker 和連線已停止，還原已有處置，且風險已消除或有可驗證的實體隔離、送修、報廢、更換或位址重配紀錄。例外處置保留授權人員、原因、時間及二次確認。禁止僅憑相同 IP 將舊 DUT 的還原命令送到新設備。

## 10-1、10-1A、10-1B　操作失敗與受阻

**所有 Outcome 為 Failure 的 Step 一律必填非空白 Reason 和 Note。** Reason 說明操作失敗原因，Note 說明影響與處理方式。任一缺漏立即構成 Case Error。平台不解析文字推測分支，不新增 `impact`、`accept_failure` 等欄位。

Case 依測試目的明確處理 Failure。已有足夠驗證依據可回報判定，無法繼續必要驗證時以 `ctx.block(reason)` 宣告受阻並處理未完成項目。這個呼叫可多次追加，不能撤銷，也不會自行結束 Step 或 Case。Failure 本身不直接決定 Case Final Result。

AI 作者指南及離線驗證須逐條覆蓋 Failure 分支。平台能攔截缺欄、非法轉換、未收尾與已知受阻。僅靠兩段文字無法辨認作者是否錯把必要條件視為可忽略，須測試「先有 PASS、後面必要操作失敗」及預期拒絕兩種相反情境。

## 10-2　HTTP、IPMI 與 Shell 的回傳契約

**平台不得依代碼自行填寫 Step Outcome、Checkpoint Judgement 或 Case Final Result。** 平台可以確認收到哪些資料、回應是否完整、通訊哪個階段出錯、命令是否仍待查證。Case 依操作目的決定 Success 或 Failure，依驗證條件獨立決定 PASS、C-PASS 或 FAIL。

### 回傳哪些資料

共用欄位保留 `evidence_ids`、`error`、`verification`，可由證據追溯路徑、命令、嘗試次序與時間。每個工具只提供對應的協定欄位。一般回應的 `error` 和 `verification` 為 `None`。所有代碼均為實際取得的整數或 `None`。0 是有效值，未取得時不代填 0、1、-1 或虛擬 HTTP 代碼。

| 工具 | 回傳內容 | 平台須避免的行為 |
|---|---|---|
| HTTP／Redfish | `status_code`、實際 URI、有序可重複的標頭、原始本文或受管內容參照、完整性。保留各跳證據與最終回應。 | 對 4xx／5xx 自動拋例外、強制解析 JSON、吞掉錯誤本文、未經授權跟隨重新導向或重送。 |
| IPMI | `completion_code`、`data`，以及可取得的 `stdout`、`stderr`、`returncode`。保存代碼來源，區別協定回應、工具明示值與工具程序退出碼。 | 由 ipmitool 的退出碼、任意文字、首個資料位元組或空輸出推算 Completion Code。資料未知與已確認空資料分開。 |
| Shell | `returncode` 為目標命令的實際退出碼，另回傳 `stdout`、`stderr` 與可取得的終止資訊。跳板或本機工具本身的退出資訊另存於證據。 | 以有輸出推定為 0，以 stderr 非空推定失敗，或把 SSH／Console 連線中斷轉成遠端命令的非零退出碼。 |

1. 完整收到 HTTP 4xx／5xx、IPMI 非零 Completion Code 或 Shell 非零 Return Code 時，正常回傳。單憑代碼不設通訊錯誤，不重試、不暫停、不產生判定。2xx、0x00、0 同樣不保證符合測試目的。
2. 若能從 IPMI 工具輸出可靠地辨識明示的 Completion Code，保留原始證據與解析來源。無法辨識就留空。若 Case 只需輸出，可直接驗證輸出。若必須確認精確代碼且缺乏證據，依必要驗證受阻處理。
3. 工具結果不提供隱含成功的 `ok`、`success` 或通用 `status`。禁止以 `if response` 或 `if returncode` 代替明確判斷。介面拒絕對回傳物件做隱式真假判斷，指南要求用 `is None` 與明確值比較。
4. 同一步可有多次命令。平台不以最後一筆、第一筆非零或任一失敗決定整步 Outcome。作者依宣告目的及允許的重試規則，收齊所需資訊後只回報一次。
5. 有效回應與未決副作用分別管理。即使已收到 HTTP 回應，若命令另有待追蹤的工作，仍須依宣告查證。禁止把收到回應等同環境已還原。
6. 正常執行與續跑回傳相同欄位、型別與原有證據。只有查證資料時保留 `verification`，沒有觀察到的原始代碼維持 `None`。查證成功不會補出 HTTP 200、IPMI 0x00 或 Shell 0。

### 由測試目的決定處置

| 已取得的事實 | Step 的操作目的與 Outcome | Case 對驗證的處置 |
|---|---|---|
| HTTP 403 | 送出未授權請求並取得回應，Success | 若要求拒絕且符合其餘條件，Checkpoint PASS。 |
| HTTP 403 | 讀取後續測試必備設定，Failure | 說明讀取被拒及影響，`ctx.block(...)`，未能執行的驗證明列 Not executed。 |
| HTTP 500 | 取得端點狀態，Success | 若此端點明定應為 200，回報 FAIL 並引用 500 的證據。 |
| IPMI 回傳指定的非零代碼 | 發送無效參數並取得正式回應，Success | Case 比對預期代碼。符合可 PASS，收到另一個代碼可 FAIL。 |
| ipmitool 退出碼為 0，未取得 Completion Code | 若目的要求取得該代碼，Failure | 原因為缺乏協定代碼，說明無法判定的影響，必要驗證受阻。 |
| Shell 退出碼為 1 | 執行查詢並取得退出碼，Success | 若該命令的測試條件正是 1，可 PASS。若目的是完成設定，則須另依設定是否生效判斷。 |

[現行 IPMI 包裝器](../../web_ui/case_client.py#L15)從程序退出碼推算 Completion Code，[遠端 raw 路徑](../../web_ui/case_client.py#L188)可能僅憑 Console 文字填入 0。[具名 GET](../../web_ui/case_recovery.py#L289)與[另一條命令路徑](../../web_ui/case_recovery.py#L327)的回傳及復原方式也不同。這些是後續實作要處理的現況差異。

## 10-3　Timeout、拒絕連線與連線中斷

`error` 包含 `kind`（種類）、`stage`（發生階段）、`message`（經遮罩的訊息）及 `send_state`（未送出、已送出或不確定）。可區別逾時、拒絕連線、連線中斷與協定資料不完整。只有能證明尚未送出時才標為未送出。已送出或無法確認時不得宣稱操作未發生。

| 情境 | 平台行為 | Case 可作的決定 |
|---|---|---|
| 連線階段拒絕，確定未送出 | 回傳通訊錯誤，協定代碼留空 | 依測試目的判定、按規則重試或宣告受阻。 |
| 已收到 200 標頭，讀取本文途中逾時 | 同時保留 200、部分內容、未完整標記及發生階段 | 狀態碼檢查有獨立依據，完整本文檢查不可假裝完成。 |
| 唯讀查詢未回應 | 保存每次嘗試，回傳逾時事實，不自動重送 | 只有測試明定時限且量測條件成立時，才有依據對時限判 FAIL。一般前置查詢失敗按受阻處理。 |
| 有副作用的命令可能已送達 | 先保存已知資料，進入第 13 節復原流程。狀態未明時暫停一般操作 | 可以按受控程序唯讀查證。未解決前不得回報 Outcome、直接重跑、跳過或下發相依命令。 |

逾時不代表 DUT 一定未執行。每次通訊設有限時，Case 控制明確的重試上限與總等待時間。平台不得在 SDK、登入或重導向層暗中重送被測命令。

## 10-4、10-5　結果物件與例外邊界

- 預期可能發生的通訊狀況走結構化結果，包含有效代碼、無回應及部分回應。先保存證據，再交由作者按需要解讀。一般 HTTP 回傳無須有 JSON。
- 回應內容格式是驗證對象時，Case 僅在該解析動作附近處理已知格式錯誤並回報 Observation。作者未處理的程式例外無論發生在 Step 內外都歸 Case Error。平台自己的解析器或保存程序出錯歸 Platform Error。
- 使用者 Stop、平台 Interrupted、契約違規及平台故障由執行器統一處理。不可用廣泛捕捉例外把它們轉為 Failure、Block 或 PASS。發生錯誤時保留來源、發生位置及遮罩後的診斷資訊。

## 11　連線、登入與釋放

1. 啟動時靜態檢查本輪需要的設定、參數、命令宣告與資源衝突。只在實際需要的路徑建立連線。純人工、只分析既有資料、未走到的分支及無路徑的 Case 不觸發預設 Redfish 登入。
2. 一般受管登入由平台處理，同一執行範圍內依路徑、身分與驗證方式隔離連線。匿名請求不攜帶受管認證或 Cookie。若登入、拒絕存取、登出本身是驗證目的，由 Case 明確操作，禁止事先登入、自動更新憑證或偷偷補登入。
3. 預設不跟隨重新導向。作者明確允許後，平台依路徑限制、同源規則、跳數與迴圈檢查逐跳保存。不得把認證帶給其他來源。每跳都能在繼續前交給 Case 驗證。
4. 受管連線前置失敗時顯示受影響的路徑和階段。可修正的連線問題保留 Retry，重建會話與重送被測操作分開。測試目的涵蓋登入失敗時，必須保留該次真實回應供判定。
5. 正常、異常、Stop 皆由平台釋放自有連線與程序。已由 Case 測試登出的會話不得重複登出。需要還原 DUT 的工作走 Cleanup。平台重新啟動後不假定舊會話仍有效，須重新核對資源身分。

## 12　證據、Test Log 與敏感資料

- 每次命令在送出前留下意圖和識別。每次互動、重試、重導向、無回應及復原查證都保留對應的 Evidence ID。相同證據可支援多筆判定。重播既有資料不產生新的實際互動。
- 先保留狀態、標頭、本文或受管參照和完整性，再做格式解析。HTTP 同名標頭保序，IPMI 與 Shell 保留可取得的輸出、退出資訊及解析來源。無法分離 stdout 和 stderr 時明記限制。
- 作者依需求選擇一般內容、受管附件或僅保存摘要。判斷內容時檢查實際回應，不能只看請求的 `Accept: */*`。下載封存檔若收到 404 JSON，仍留下可診斷的錯誤本文。大檔保留大小、摘要及受控參照。截斷及省略必須可見。
- 平台在寫入記錄及對外輸出前統一處理 URI、標頭、本文、命令列、輸出、例外、SDK、即時串流、Test Log 與 Report 的敏感資料。憑證、權杖、Cookie、密碼不得進入一般證據。即時供 Case 使用的內容與可保存內容分開。復原若缺必要資料，依第 13 節處理。
- 結構化事件為判定和復原依據。保存事件與對應狀態後才向 Case 確認接受。Test Log 顯示摘要、各判定筆數及證據位置，Report 呈現狀態、Outcome、Judgement、Reason 和 Note。查核時可還原逐筆資料。
- 證據隨當次 Task Case 結果管理。未結案、未決寫入、待還原與鎖定處置所需的證據不可提前移除。維持目前結果模型，不另建每次重跑的完整歷史庫。

## 13　復原與命令重用

**核心驗收條件**　相同的 Case 快照與相同回應，分別完整執行、在任一已保存事件後中斷再 Resume，必須得到相同的有效 Observation、Checkpoint 終態與 Case Final Result。續跑不能吃掉後續 FAIL，也不能多送已完成的命令。

### 13-1　復原位置

- 以凍結的來源、設定、資源身分與事件紀錄重建當次執行。再次進入 `run(ctx)` 時，平台按順序核對已接受的操作。相符的重播回傳先前資料，保留原 ID、Sequence、Timestamp 和證據，不重複寫入或送出。新增操作僅從先前未完成處繼續。
- 邏輯命令依當次執行、Step、命令宣告或唯讀請求、對象及穩定的迴圈位置辨識。同一命令的實際重試另編次序。平台記錄並核對路徑、參數及內容是否相符。相同 URI、Target ID 或 Checkpoint key 不足以判定重複。
- Case 對動態探索保存已使用的列舉順序與分支依據。依賴時間、隨機值或外部狀態的分支先記錄可重播的輸入。任何身分不符、資料不足或事件分歧均停止重播並指出差異。身分或環境待核實時進入 Interrupted，作者重播順序違規歸 Case Error，持久化紀錄損毀歸 Platform Error。禁止略過未知事件或將新回應拼接到舊判定。
- 只有明確的結束事件才代表 Checkpoint 已收尾。首筆 PASS 或任一 Observation 不能關閉整組。重播已完成項目只核對既有紀錄，真正新增的回報若指向已結束項目，依 Case Error 處理。

### 13-2　已收回應與未決命令

所有受管路徑都走同一套命令紀錄與復原規則，涵蓋具名 GET、遍歷、SDK、IPMI 及 Shell。已保存且足以重建的完整結果預設重用，包含 HTTP 4xx／5xx 和非零代碼。已交付 Case 的逾時及部分回應按原樣重播。只有真正新增的查詢才建立新證據。作者要求重新探索時，須明確區分新的採樣位置，不覆寫舊資料。

| 未取得可重播結果的命令 | 處理方式 |
|---|---|
| `read_only` | 確認為唯讀、無已接受且依賴舊資料的判定後，可重新取得並保留新嘗試。 |
| `repeatable` | 只有作者事前宣告可安全重複且仍符合限制時，才允許按既定策略重送，保留每次嘗試。 |
| `verify_required` | 先唯讀查證。`completed` 或 `failed` 回傳查證事實。`in_progress` 等待再查。僅 `not_executed` 且仍獲授權時才可重送。`unknown` 維持 Interrupted。 |
| `manual_required` | 不自動重送，待人工查明。無法證明安全時保留鎖與待處置資訊。 |

查證重用相同工具、證據與遮罩規則。Stop、Skip current test case、從頭重跑或 Cleanup 均不得繞過未決寫入的安全限制。Stop 後禁止恢復原測試命令，只允許必要的查證、還原和資源處置。

### 13-3　原交接案例的預期行為

- [RF-01-012](../../test_assets/redfish/rf_01_012_relative_uri_references.py#L364) 第一次 Link 語法 PASS 後中斷。續跑沿用第一筆的 ID 與證據，繼續檢查 Systems 的 Link，第二筆 FAIL。兩筆各一次，明確結束後 Checkpoint 及 Case 均 FAIL。
- [RF-01-001](../../test_assets/redfish/rf_01_001_version_discovery_endpoint.py) 已保存 200，續跑不再發送該次 GET。即使模擬端點下次會回 404，Outcome 和 Checkpoint 仍引用同一份 200。若第一次收到的就是 404，也要重用該次 404。

## 14　Case Final Result

先確認能否結案，再依序套用下表。Cleanup 未處置完成時暫緩正式結案，顯示已知事實。暫緩期間沒有第七種 Final Result。獨立的 Resource Lock 可在正式結案後繼續保留。

| 順位 | 已確定的條件 | Final Result |
|---|---|---|
| 1 | 任一可信且已接受的 FAIL，含未完成的 Checkpoint | FAIL，另保留並列的 Error、受阻與還原資訊 |
| 2 | Case Error 或 Platform Error | Error，保留來源與原因 |
| 3 | 任一 Cleanup Waived | Block，本輪不再啟動後續 Case |
| 4 | 使用者 Stop 使本支 Case 未完成，且無以上情形 | NR，不改寫已完成 Case 或未選取 Case 的既有結果 |
| 5 | 有明確 Block、Not executed、未完成必要驗證的 Incomplete、或沒有可通過的有效判定 | Block |
| 6 | 其餘可通過的 Case 至少有一筆 C-PASS | C-PASS |
| 7 | 至少一筆 PASS，其他適用驗證完整通過 | PASS |

六種結果為 PASS、C-PASS、FAIL、Block、Error、NR。Skipped 不單獨導致 Block，也不提供通過依據。已確認受阻且正常結束的 Case 保留受阻事實。既有結果在使用者按 Stop 前已成立者，不因後續停止排程而改寫。資料損毀時僅採信可驗證的判定，不能以失真的紀錄推導 PASS。

## 15　Case 作者介面與指南

沿用同步 `run(ctx)`、字面值 `TEST_CASE`、依序編號的 `test_method` 與以 `command_id` 為鍵的 `commands`。Checkpoint 宣告增加 `target_required`。只維護一套新寫法，歷史結果仍可閱讀。以下為設計示意，現行 v0.62 尚未提供這套介面。

| 作者操作 | 設計中的呼叫 |
|---|---|
| 開始與完成 Step | `step = ctx.step(1)`、`step.start()`、`step.finish()` |
| 直接略過或標示未執行 | `step.skip(reason)`、`step.not_executed(reason)` |
| 保存觀察與回報操作結果 | `step.record(value)`、`step.outcome("Success", actual=...)`、`step.outcome("Failure", reason=..., note=...)` |
| 開始與完成 Checkpoint | `cp = step.checkpoint(key)`、`cp.start()`、`cp.observe(...)`、`cp.finish()` |
| 其他結束方式 | `cp.skip(reason)`、`cp.not_executed(reason)`、`cp.incomplete(reason)` |
| Case 受阻或批次收尾 | `ctx.block(reason)`、`ctx.skip_remaining(reason)`、`ctx.not_executed_remaining(reason)` |

取得 Step 或 Checkpoint 物件不改變狀態。作者選擇明確開始或直接處置。`finish()` 檢查必要資料和所有子項是否已妥善處理。不得隱式填寫 Outcome 或將未完成的 Checkpoint 改為通過。

### RF-01-001　請求成功取得回應，狀態碼仍可能驗證失敗

下列片段示意第一步與受阻分支。`http_status` 宣告 `target_required=False`。此例的目的為取得最終 HTTP 狀態。本文在後續驗證使用，須另外檢查是否完整。

```python
step = ctx.step(1)
step.start()
response = step.redfish.get("/redfish", redirects="same_origin")
cp = step.checkpoint("http_status")
status = response.status_code

if status is None:
    reason = "No HTTP status was received."
    if response.error is not None:
        reason = f"{response.error.kind} during {response.error.stage}."
    step.outcome("Failure", reason=reason,
                 note="The endpoint status and body cannot be verified.")
    ctx.block(reason)
    cp.not_executed(reason)
    step.finish()
    ctx.not_executed_remaining(reason)
    return

step.outcome("Success", actual={"status_code": status})
cp.start()
if status == 200:
    cp.observe("PASS", actual=status, evidence_ids=response.evidence_ids)
else:
    cp.observe("FAIL", actual=status, reason="Expected HTTP 200.",
               evidence_ids=response.evidence_ids)
cp.finish()
step.finish()

if status != 200:
    ctx.not_executed_remaining("A successful discovery response is required.")
    return
if response.error is not None:
    reason = "The discovery response is incomplete."
    ctx.block(reason)
    ctx.not_executed_remaining(reason)
    return
```

### RF-01-002　驗證內容與記錄資料

[RF-01-002](../../test_assets/redfish/rf_01_002_service_root_endpoint.py) 的 Step 2 使用前一步的完整回應。若收到的完整本文無法解析為 JSON，解析操作回報 Failure，Reason 說明解析錯誤，Note 說明無法檢查物件及其欄位。`json_parseable` 回報 FAIL 並引用原始 HTTP 證據。`top_level_object` 標示 Not executed，先結束 Step，再處理剩餘步驟。若本文因通訊中斷而殘缺，就缺乏判定 DUT 回傳無效 JSON 的依據。

Step 5 僅記錄版本，無須增加 Checkpoint。按該步目的，完成查找即可回報 Success，並區別欄位不存在與值為 null。

```python
step = ctx.step(5)
step.start()
present = "RedfishVersion" in body
step.record({"present": present, "value": body.get("RedfishVersion")})
step.outcome("Success", actual={"present": present})
step.finish()
```

### RF-01-012　同一 Checkpoint 的多筆觀察

示意遍歷中已進入 Link 驗證的分支。宣告 `target_required=True`。`links` 表示有 Link 的實際回應，`issues` 是 Case 的語法檢查結果。平台分配 Observation ID，作者自行決定列舉何時完成。

```python
cp = step.checkpoint("link_header_syntax")
cp.start()
for hop, issues in links:
    fields = dict(target_id=hop.uri, actual={"issues": issues},
                  evidence_ids=[hop.evidence_id])
    if issues:
        cp.observe("FAIL", reason="Invalid Link parameter syntax.", **fields)
    else:
        cp.observe("PASS", **fields)
cp.finish()
```

此片段只涵蓋已找到對象並能完成列舉的分支，URI 須是不含機密的穩定識別。若無適用對象，依規格選擇 Skipped 或回報具體驗證，不能從零筆觀察直接完成。必要驗證受阻且尚無判定用 Not executed，已有部分判定用 Incomplete。暫時 Interrupted 時保留進度，不由作者結束該 Checkpoint。

## 16　複雜度檢視與驗收

**保留的複雜度**　狀態與判定分開、顯式完成、未決寫入查證、Cleanup 與獨立資源鎖，分別處理無聲漏判、重送副作用和環境未還原的實際風險。只讀 Case 無須登錄 Cleanup 或自行管理鎖。

**移除的重複工作**　平台統一負責順序、狀態轉換、批次收尾、證據編號、回放及結果彙整。移除各支 Case 重複維護的 `_Steps`、已判定清單、失敗旗標及 `final=True`。命令共用保存與復原流程，個別工具只處理傳輸和自己的資料欄位。暫不新增通用成功旗標、Target Name、Target 狀態、Step Attempt、Failure 影響分類或第二套作者介面。

### 實作後必驗的情境

| 情境 | 通過條件 |
|---|---|
| HTTP 403、500、非 JSON 及 `Accept: */*` 收到 404 JSON | 原代碼、標頭和可用本文可查。平台不預判成功、失敗或自動重送。 |
| ipmitool 退出碼 0 但無協定碼、明示非零協定碼、Console 僅有文字 | 三者可區分。沒有合成的 0x00、遠端退出碼 0 或 1。 |
| Shell 退出碼非零但合乎預期、退出碼 0 但輸出錯誤 | Case 可分別判 PASS 與 FAIL。 |
| 先有 PASS 再發生必要操作 Failure、缺 Reason 或 Note、預期拒絕 | 正確處理受阻得 Block。缺欄得 Case Error。證據充分的預期拒絕可通過。 |
| Timeout、部分回應、同一作者例外發生在 Step 內外、平台保存失敗 | 無杜撰代碼。相同作者錯誤分類一致。平台故障不誤判為 DUT Fail。 |
| 只記錄資料、空 Checkpoint、部分判定、FAIL 後發生 Error | 遺漏 Outcome 或空白完成被拒絕。Incomplete 不掩蓋 FAIL。有效 FAIL 優先並保留 Error。 |
| 無通訊路徑、匿名、登入測試與登出測試 | 沒有額外登入，也沒有既有認證污染測試。 |
| RF-01-001、RF-01-012 在保存事件前後分別中斷 | 已保存的 GET 不重送。多筆判定逐筆一致，沒有漏判或重複。 |
| 寫入後斷線、重啟、Stop、重跑或 Skip | 未決寫入不被繞過。查證不虛構原始回應。 |
| 多筆 Cleanup、人工確認、Waive、換機及 IP 重配 | 失敗即暫停餘項。人工處置可追溯。Waive 終止後續 Case，不提前解鎖或誤操作新設備。 |
| 日誌、即時串流、報表及復原資料 | 不外洩機密。顯示的判定、證據與持久化紀錄一致。 |

## 下一階段　待實作指示

本輪設計討論至此。原交接記載的 v0.62 風險仍待修正。後續實作先按工作區指引讀取私有設計書最新相關章節，以隔離測試重現既有誤判，再依序落實狀態與結果規則、通訊與復原、Cleanup 與資源鎖、作者指南與測項、UI 和報表。驗證後再依讀取時的 SHA 同步正式設計書。不得重跑 v0.62 的一次性遷移或重設既有歷史。

Result Annotation、Execution Activity Log 的細部設計與並行壓力上限仍依原交接分開處理。

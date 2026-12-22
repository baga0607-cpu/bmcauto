# BMCAgent · case.py 作者指南 v1

2026-12-22｜適用於 Step 與 Checkpoint M3，部署前請在隔離環境驗證

每個 Case 交付一份 Python 測試程式。除非另有指定，檔名使用「案例編號＋測試名稱」，以小寫英文字母、數字與底線組成，副檔名為 `.py`。例如，RF-01-001 的 Version Discovery Endpoint 使用 `rf_01_001_version_discovery_endpoint.py`。檔案開頭的 `TEST_CASE` 讓審閱者在執行前讀完整個測試流程；BMCAgent 從字典外的 `run(ctx)` 開始執行。整份 Python 使用英文，包括名稱、註解、docstring、測試字串、觀察、Note 與例外訊息。Case ID 由平台建立。

**唯一入口為 `run(ctx)`。** 自 v0.62 起，[單檔匯入器](../web_ui/single_case.py)要求 `TEST_CASE` 內有整數 `schema_version = 1`，並只接受一個同步的 `def run(ctx)`。請移除 `execute()` 及其轉接程式。匯入、預覽、快照與執行使用相同的來源驗證規則。

作者選擇測試路徑、執行步驟、設定判定條件並回報觀察。BMCAgent 管理連線、提供通訊事實，並把證據保存到對應的步驟或 Checkpoint。

## 1. 從一個步驟開始

以下是可複製的最小 Redfish Service Root HTTP 狀態檢查，只驗證 GET 的回應狀態。完整 RF-01-002 還有 JSON、資源型別、URI 及版本記錄等步驟。建立新檔時替換名稱、目的、日期、路徑與判定條件；有規格或設計文件依據時補上 `spec_ref`。

```python
TEST_CASE = {
    "schema_version": 1,
    "name": "Read the Redfish service root",
    "automation": "automatic",
    "description": "Verify that a GET request to the service root returns HTTP 200.",
    "created_at": "2026-11-23T09:00:00+08:00",
    "modified_at": "2026-11-23T09:00:00+08:00",
    "modify_from": None,
    "change_summary": [],
    "command_routes": {
        "bmc_redfish": {
            "from": "bmcagent",
            "to": "bmc",
            "method": "redfish",
            "lan_port": "task.bmc.lan_ports.port1",
            "username": "task.bmc.username",
            "password": "task.bmc.password",
        },
    },
    "test_method": [
        {
            "step_number": 1,
            "step": "Send a GET request to /redfish/v1/.",
            "route": "bmc_redfish",
            "checkpoints": {
                "http_status": {"expected": "The response status is HTTP 200.", "target_required": False},
            },
        },
    ],
}


def run(ctx):
    step = ctx.step(1)
    step.start()
    response = step.redfish.get("/redfish/v1/")
    status = response.status_code
    cp = step.checkpoint("http_status")
    if status is None:
        reason = "No HTTP status was received."
        step.outcome("Failure", reason=reason, note="Cannot evaluate this request.")
        cp.not_executed(reason)
        ctx.block(reason)
    else:
        step.outcome("Success", actual=status)
        cp.start()
        if status == 200:
            cp.observe("PASS", actual=status, evidence_ids=response.evidence_ids)
        else:
            cp.observe("FAIL", actual=status, reason="Expected HTTP 200.",
                       evidence_ids=response.evidence_ids)
        cp.finish()
    step.finish()
```

## 2. 填寫 TEST_CASE

使用頂層字典與可靜態讀取的字面值。載入時，BMCAgent 讀取 `TEST_CASE`。執行時，作者在 `run(ctx)` 透過平台工具執行測試步驟，BMCAgent 依步驟指定的 `route` 管理連線。

| 欄位 | 何時填寫 | 內容 |
|---|---|---|
| `schema_version` | 必填 | 整數 `1`，表示來源結構版本。測項修訂時間仍由 `modified_at` 表示。 |
| `name` | 必填 | 英文顯示名稱。 |
| `parameters` | 有可調整參數時填寫 | 以參數名稱為鍵，填寫 `type`、`default`、`description`、`reference`。Plan 保存各自的值，執行時由 `ctx.parameters` 讀取。 |
| `automation` | 新建 Case 必填 | 依下方「如何選擇 automation」判定等級。 |
| `description` | 必填 | 英文測試目的。報告會印出這段內容。 |
| `created_at`、`modified_at` | 兩者必填 | 作者填寫台北時間，以含 `+08:00` 的 ISO 8601 字串保存。新建來源檔時兩者相同。直接編輯來源檔時，保留 `created_at` 並更新 `modified_at`。從 Repository 複製到 Plan 或在 Plan 之間複製時沿用來源時間。 |
| `spec_ref` | 有文件化設計來源時必填 | 英文字串清單。列出規範或設計文件名稱／編號，可取得時附版本與章節；每個引用章節各列一項。來源屬於整個 Case，無須逐一對應 Checkpoint。 |
| `environments` | 需要其他機器的 shell 時必填 | 宣告如何取得具名環境，例如從 BMCAgent 經 SSH 登入 Console Server。全程由本機發送時可省略。 |
| `command_routes` | 任一執行分支會發送命令或請求時必填 | 每條路徑有唯一字典鍵，必填 `from`、`to`、`method`，其餘依介面決定。只在錯誤復原分支使用的路徑也要宣告。 |
| `test_method` | 必填 | 有順序的清單，每項代表一個步驟，涵蓋驗證、操作和單純記錄資料的步驟。 |

`test_method` 是依執行順序排列的非空清單。每個步驟使用從 1 開始的連續整數 `step_number` 和非空白的 `step`。平台由 `route`、`checkpoints` 與執行內容處理動作和判定，請省略步驟的 `type`、`records`。單純記錄觀察值請用 `step.record(value)`。

### 參數名稱、用途與取值來源

每個參數使用有意義的英文小寫名稱，單字之間用底線分隔。平台把 `expected_redfish_version` 顯示成 **Expected Redfish Version**。程式和 Plan 儲存的設定仍以原鍵取值。沒有參數時可省略 `parameters` 或填空字典。

RF-01-005 的 `TEST_CASE` 內含以下宣告。

```python
"parameters": {
    "expected_redfish_version": {
        "type": "string",
        "default": "",
        "description": "The Redfish protocol version expected for this firmware.",
        "reference": "In the 1BMC release note, find 'Redfish Specification <version> alignment' and enter the version number."
    }
},
```

| 欄位 | 填寫方式 |
|---|---|
| `type` | 必填。使用 `string`、`integer`、`number` 或 `boolean`。 |
| `default` | 必填。初始值須符合型別。空字串、`0` 和 `False` 都是實際設定值。 |
| `description` | 用一句英文說明這個值代表什麼。這段文字顯示在輸入框上方，與測項本身的測試目的分開撰寫。 |
| `reference` | 用英文說明到哪裡查、尋找哪個欄位或關鍵字。這段文字顯示在輸入框下方。無需提供查找方式時可留空。 |

多個參數按宣告順序顯示。空白或省略的說明文字不佔版面。新版來源不接受參數欄位 `label`。修訂舊檔時，把用途和查找方式分別移到 `description`、`reference`，並同步修改執行中詢問操作者的程式碼。

RF-01-005 透過 `ctx.parameters.get("expected_redfish_version", "")` 讀取預期版本。若留白，這支測項會在執行時顯示相同的說明與查找方式，請操作者輸入版本號碼。其他測項是否接受留白、是否詢問由各自的程式決定。

### Case History 與 Replace

Import 建立新的 Repository ID，即使案例名稱相同也各自保存歷史。更新既有案例時，使用 Repository 的 Replace，可一次選取多個 `.py`。批次比對採用各檔案的 `TEST_CASE.name`。若有同名案例，可先在 Repository 選取目標案例來縮小比對範圍。若此次修訂要更名，請單獨選取原案例及其新版檔案。

送出前可逐檔核對目標、目前版本、來源基底、新版時間、修改摘要及差異。全部通過後按一次 Replace。任一檔案比對失敗或預覽後版本有變動時，整批取消寫入。成功後，每支案例都可在 Case History 與 Activity Log 查到此次更新。

| 欄位 | 填寫方式 |
|---|---|
| `modify_from` | 新建案例填 `None`。修改已收錄的案例時，直接複製取檔時的 `modified_at`，保留時區與完整小數秒。 |
| `change_summary` | 新建案例可填空清單。Replace 時至少填一項非空白英文字串，每項描述改了什麼、哪些測試情境受影響，必要時說明是否重跑。 |

例如作者從 11/20 的 Case 開始，在 11/23 改步驟、11/25 改判定，期間尚未交付。保留原 `created_at`，本次交付可填：

```python
"modify_from": "2026-11-20T09:30:00.123456+08:00",
"modified_at": "2026-11-25T16:40:00+08:00",
"change_summary": [
    "Correct the field name in Step 2. The execution flow is unchanged.",
    "Accept an absent optional field. Rerun cases that failed on its absence.",
],
```

同一次交付沿用取檔時的基底並累積摘要。成功 Replace 後，下一次改動才以本次收錄的時間為基底。若基底不符，請核對測項庫中間的差異並整合到最新來源。舊 Case 第一次 Replace 也使用原有修改時間；僅當庫內原檔缺少修改時間時，明填 `modify_from = None`，補上新的修改時間與本次摘要。平台會保留未知基底的紀錄。

### 時戳與台北時間

每次修改 Case 來源檔，都必須保留 `created_at` 所代表的原始建立時間，並在同一次修改中將 `modified_at` 更新為本次實際修訂的台北時間。即使只調整格式、註解或 metadata（例如換算時戳的時區），也適用這項規則。

Plan 以 Repository ID 識別來源測項，並以來源的 `modified_at` 比對版本。替換測項庫中的來源檔時，新檔的 `modified_at` 必須晚於原版本。匯入 Plan、複製測項或只修改 Plan 的參數值時，沿用來源的修改時間。

BMCAgent 所有頁面、歷程與報告的時戳一律換算為台北時間（Asia/Taipei，UTC+08:00），採 24 小時制，以 `YYYY-MM-DD HH:mm:ss` 顯示到秒。`created_at` 與 `modified_at` 同樣適用。例如來源值 `2026-11-27T02:42:12.574147+08:00` 和既有來源值 `2026-11-26T18:42:12.574147Z` 均顯示為 `2026-11-27 02:42:12`。

來源檔、API 與版本比對保留時區和原有小數秒精度。新測項的兩個欄位皆須明寫時區。排程起訖日是台北日曆日期，維持 `YYYY-MM-DD`。

### 如何選擇 automation

| 自動化等級（由高至低） | 圖示 | 判定條件 | 例子 |
|---|---|---|---|
| Full-Auto（完全自動，`automatic`） | 實心齒輪 | 共用 Task Connection 就緒後，程式可自行取得資料、執行及判定。 | RF-01-002 依已宣告的條件驗證 Service Root。測試者事先填 BMC IP 與帳密不影響此分類。 |
| Auto（自動） | 空心齒輪 | Case 提供可在 Plan 調整的 `parameters`，執行所需的參數都有可用的 `default`。共用 Task Connection 就緒後，直接沿用預設值即可完成測試與判定，全程無須填寫、操作或回答問題。 | 例如預期版本已有作者提供的預設值。專案規格改變時，只需在 Plan 修改預期版本，無須修改 `case.py`。 |
| Semi-Auto（半自動，`semi_automatic`） | 實心扳手 | 程式執行部分或大部分測試，方法還需要人員提供 Case 專用參數或預期值，或在執行中操作、觀察、回答問題。 | RF-01-005 由測試者提供預期 RedfishVersion，因作者預設留白，即使測試者在 Plan 預先填好預期版本，仍為半自動。 |
| Manual（手動，`manual`） | 實心人頭 | 人員負責操作、觀察並判定。 | 人員操作實體面板、查看燈號並自行判定。現行平台接受此分類，專屬手動工作流程尚未定義。 |

自 2026-11-24 起，v1 作者規則正式啟用：每份新版 `TEST_CASE` 都必須明列 `automation`。既有欄位值 `automatic` 仍代表 Full-Auto。有可調整的測項參數且預設即可全程自動完成時，分類為 Auto。新增 Auto 的平台欄位值尚待定案。省略欄位、填空值或填 `unclassified` 均不符合 v1。現行匯入器對省略欄位仍會回退為 Unclassified，這是平台驗證與 v1 規則的差異。[既有平台分類紀錄](status/2026-10-29-case-floating-tools.md)

### 每一步怎麼寫

- **必填 `step_number`、`step`**。從 1 依清單順序編號，以英文說明動作。匿名、特殊等待、重新導向等會改變測試條件的設定，都寫進該步。
- **發送命令或請求才填 `route`**，值引用已宣告的路徑。進入 `ctx.step(n)` 後，工具沿用該路徑。
- **有固定檢查項目才填 `checkpoints`**。字典鍵是整個 Case 內唯一、穩定的識別值。每筆填英文 `expected` 與布林值 `target_required`，平台依鍵配對結果。
- **只有觀察值時，只寫動作**。例如步驟寫 `"Record the RedfishVersion value if present, or record 'Not present' if the property is absent."`，執行時用 `step.record(value)`。報告將值放進該步的 Result。宣告區省略 `type`、`records` 及 Checkpoint 的 `name`。

## 3. 選擇連線路徑

`from` 表示指令在哪個環境執行，`to` 表示目的地，`method` 指定介面。`bmcagent` 是內建起點。同一個 BMC 可以由本機經 Redfish 存取，也可以先進 DUT shell 再經 KCS 驗證；兩種測試目的選用各自的路徑。一般 Console Case 只需宣告如何到達 DUT shell，再指定要在其中執行的驗證。若登入本身就是受測行為，例如驗證錯誤密碼會被拒絕，作者在 `step` 說明並控制該次登入嘗試。環境與介面範例可參考[早期 LAN／KCS 草稿](case-py-author-guide-draft.md)，單檔欄位與報告規則以本版為準。

**一般 Redfish 路徑**明列 `lan_port`、`username`、`password`。即使只有一筆 BMC IP，也指定測試使用的 port；填入 Task Connection 欄位引用，憑證值留在 Task。若測試目的需要查得動態位址，作者將新值明確交給該次重連。臨時值只用於當次 Case，只有測試者可更新 Task Connection。

| 請求情境 | 作者要指定或判定的內容 |
|---|---|
| 匿名存取 | 在步驟說明匿名存取的條件，並於該次呼叫指定匿名模式，例如 `auth="none"`。 |
| 重新導向 | 若測試需要跟隨重新導向，在步驟說明並於呼叫指定，例如 `redirects="same_origin"`。 |
| 逾時 | 特殊等待須在該步說明並指定。測試本身有時限時，將門檻寫入 Checkpoint 的 `expected`。 |
| 收到 4xx／5xx | 依狀態碼與回應內容核對完整接受條件。例如 RF-01-008 要回報 C-PASS，還須確認錯誤內容符合選用端點的缺席規則。 |
| 沒有收到回應 | 依平台提供的失敗原因、送出狀態及測試目的決定後續動作。已送出但逾時，若違反測試時限才據此判 FAIL。重啟等會改變設備狀態的命令若結果不明，先查證再決定是否重送。 |

**逐跳檢查。** 若中間回應也是受測對象，在步驟中寫清起點、可跟隨的狀態碼、跳數上限與允許的目標。RF-01-012 Step 2 從 `/redfish/v1/` 開始，只跟隨同來源的 301、302、307、308，最多五跳，並排除 Action 端點。在逐跳檢查函式中，於下一個 GET 送出前讀取本跳的原始 `Location`、`Content-Location` 與各筆 `Link`。先回報已取得的 Link 語法觀察；若重新導向的 Location 違反受測的 URI 規則，停止跟隨該鏈，並記錄未讀原因。

**只驗證最終回應。** RF-01-002 Step 1 從 `/redfish/v1/` 發出 GET，只跟隨同來源的 301、302、307、308，最多五次。若先收到 302、跟隨後收到 200，就以最終 200 判定 `http_status`，並將該回應本文交給 Step 2。若最終收到 404，GET 已完成，`http_status` 判 FAIL。若 302 指向其他來源而受阻，回報操作失敗及受阻原因，`http_status` 保留「未執行」。

## 4. 明確處理 Step 與 Checkpoint

每支 Case 依序處理所有 Step。取得物件不會改變狀態。對每一個 Step 選擇下列一條路徑。

- 從 Pending 呼叫 `step.start()`，完成操作後回報一次 `step.outcome("Success", actual=...)` 或 `step.outcome("Failure", reason=..., note=...)`。Failure 的 Reason 解釋失敗，Note 說明影響與處理。Success 不填 Reason。處理完所有子項後呼叫 `step.finish()`。兩種 Outcome 都能出現在 Completed。
- 尚未開始且不適用時用 `step.skip(reason)`。應執行但缺必要條件時用 `step.not_executed(reason)`。子項繼承狀態與原因。正在執行的 Step 不得退回上述狀態。
- 完成目前 Step 後，可用 `ctx.skip_remaining(reason)` 或 `ctx.not_executed_remaining(reason)` 結清其餘項目。單純 return 仍有未結清項目會產生 Case Error。
- 在 Running 時可多次 `step.record(value)`。Record 與 Outcome Actual 分開保存。JSON 的 null、false、0、空字串都與省略欄位不同。回報 Outcome 後可分析已取得的資料、記錄和判定，禁止再送命令。迴圈和重試留在同一步內。
- 無法繼續必要驗證時呼叫 `ctx.block(reason)`，可追加，不能撤銷。它不替作者結束 Step 或 Case。操作失敗本身不決定 Case 結果。若有足夠證據，仍可驗證預期拒絕等行為。不可隱藏後續失敗或以 catch-all 吞下平台中斷。

### 每一項驗證的邊界

取得 `cp = step.checkpoint(key)`，以 `cp.start()` 開始，對每一筆足以判定的資料立即呼叫 `cp.observe(...)`，確定滿足涵蓋範圍後再 `cp.finish()`。同一步可交錯處理多個 Checkpoint。每個 Checkpoint 只開始及結束一次。

| 情況 | 操作與結果 |
|---|---|
| 有明確判定 | PASS、C-PASS、FAIL 都必填 actual。FAIL 必填非空白 reason，C-PASS 必填具體 note。可另給本次比較的 expected，與宣告條件並存 |
| 沒有任何判定 | 不適用用 cp.skip(reason)，缺條件用 cp.not_executed(reason)。兩者可在 Pending 或尚無判定的 Running 使用。禁止空白完成 |
| 已有判定但無法完成 | cp.incomplete(reason)。保留有效 FAIL，否則 Final Judgement 留空，Case 受阻 |
| 有至少一筆且已完成 | cp.finish()。優先取 FAIL，其次 C-PASS，再其次 PASS。個別 FAIL 不可被後來的成功覆蓋 |
| 尚在做統計或允許部分失敗 | 先 Record 各樣本，到達判定條件後才回報整體觀察。每筆已送出的 FAIL 都有否決效力 |

`target_required` 必須明列。True 時每筆填 `target_id`，False 時禁止提供。使用穩定、區分大小寫且不含機密的字串，不得有首尾空白或控制字元。同一 Target 可重複觀察，平台不以此去重。用 `evidence_ids=response.evidence_ids` 引用同次 Case 已存在的證據，可跨步、多對多。平台配置跨 Checkpoint 的 Observation ID、各組從 1 開始的 Sequence 及台北微秒時間。順序以序號為準。

以 RF-01-012 的 Link 為例，逐跳讀取原始有序標頭，在下一次 GET 前回報該跳觀察。若完整遍歷未見 Link，明確 Skip。遍歷受阻而沒有判定時用 Not executed，已有判定時用 Incomplete。平台不會因收到第一筆 PASS 而自動結清。

```python
cp = step.checkpoint("link_header_syntax")
cp.start()
for hop, issues in links:
    detail = dict(target_id=hop.uri, actual={"issues": issues},
                  evidence_ids=hop.evidence_ids)
    if issues:
        cp.observe("FAIL", reason="Invalid Link parameter syntax.", **detail)
    else:
        cp.observe("PASS", **detail)
if blocked_reason:
    if links:
        cp.incomplete(blocked_reason)
    else:
        cp.not_executed(blocked_reason)
    ctx.block(blocked_reason)
elif links:
    cp.finish()
else:
    cp.skip("No Link header in the completed scope.")
```

## 5. 取得通訊事實與證據

一般路徑按需建立連線。匿名請求指定 auth="none"，登入或登出本身是測試目的時指定 auth="explicit" 並控制該次請求。不得將憑證放入 URI、Target、操作紀錄或錯誤訊息。平台負責結束工作程序及其連線。

| 工具 | 呼叫與實際資料 |
|---|---|
| Redfish | step.redfish.get(uri, timeout=15)。使用 status_code、uri、headers、values(name)、content、complete 及 text。確認完整後才 json()。預設不跟隨重新導向，明訂 redirects="same_origin" 才逐跳跟隨。inspect_hop 可在下一跳前檢查回應 |
| IPMI | step.ipmi.run(["mc", "info"], command_id="read") 或 step.ipmi.raw(netfn, command, data, command_id="read")。檢查 completion_code、data、code_source、stdout、stderr、returncode。工具退出碼 0 不代表協定碼 0x00 |
| Shell | step.shell.run("uname -a", command_id="read")。依 returncode、stdout、stderr、combined 和終止資訊判定。無可確認的目標退出碼時保留 None |

回傳物件禁止隱式真假判斷。明確比較 0、None 和預期值。一般 HTTP 4xx／5xx 和非零協定碼都保留。通訊失敗用 error.kind、stage、message、send_state 說明。只有測試目的包含時間限制且量測條件足夠才據此判 FAIL。若狀態碼已取得而本文中斷，先驗證可用狀態，再將依賴完整本文的檢查標明受阻。

RF-01-002 完整本文無效時，解析回報 Failure 並給 Reason 和 Note，json_parseable 判 FAIL，top_level_object 標示 Not executed。若只是缺少 @odata.type，仍可檢查 @odata.id。Step 5 使用 `step.record({"present": present, "value": value})` 記錄版本，有值、明確 null 與沒提供可分辨。RF-01-008 只在符合指定缺席訊息的 404 或符合同一 ExtendedInfo 項目要求的 400 才給 C-PASS，再 Skip 不適用的文件步驟。

HTTP 可選 storage="content"、"attachment"、"summary"。只有摘要或遮罩後無法重建必要內容時，續跑須停止查證。不要自行建立第二套證據編號或把敏感資料寫進原始輸出。

## 6. 命令復原、Cleanup 與驗收

在 Step 的 commands 字典宣告命令，鍵即 command_id。一般 GET／HEAD 可免宣告。其他命令須指明 recovery。命令說明寫入 step。送出結果不明時不得自行重送或依賴該命令繼續測試。

| recovery | 使用方式 |
|---|---|
| read_only | 唯讀命令。重新進入相同快照時按事件次序重用已保存的結果 |
| repeatable | 僅限可安全重複的動作，設定正整數 max_attempts |
| verify_required | 設 verify，先唯讀查證。只有 not_executed 且仍獲授權時才可重送。completed、failed 回傳查證事實。in_progress、unknown 等待查明 |
| manual_required | 禁止自動重送。保持 Interrupted 等候人工查證 |

平台查證函式有 platform.property_value、platform.resource_exists、platform.bmc_reset、platform.host_power_cycle、platform.redfish_task、platform.firmware_update。提供本次操作適用的 verify_uri。自訂 case.function_name 接收 (ctx, command)，做唯讀查詢並回傳 ctx.verification.completed(evidence_ids=...) 或其他對應結果。查證回傳值讀取 verification["outcome"]，不得據此捏造原始 HTTP 狀態。需追蹤非同步完成時設 track_completion=True。

Resume 重新進入原始快照的 run(ctx)。保持宣告、命令順序、參數、目標與輸入穩定。平台核對原始事件前綴，沿用既有編號、時間與內容。禁止用已處理 key 清單跳過後續判定，遍歷集合時使用可重現的順序。使用 ctx.input(prompt) 取得操作者輸入。Stop 後只可查證、還原及處置資源。

### 可逆操作

以下範例假設平台路徑、穩定序號和可逆屬性已由 Case 確認。把兩個命令宣告放在發出異動的 Step 內。使用前必須依設備規格調整，先以模擬設備驗證。

```python
"commands": {
    "change": {"recovery": "manual_required", "cleanup": "indicator"},
    "undo": {"recovery": "manual_required", "cleanup": "indicator"}
}
```

```python
def probe(io, target):
    response = io.redfish.get(target)
    if response.status_code != 200 or not response.complete:
        raise ValueError("Cannot verify equipment identity and indicator.")
    body = response.json()
    return {"device_id": body["SerialNumber"], "value": body["IndicatorLED"]}


def restore(io, target, original):
    io.redfish.patch(target, command_id="undo", body={"IndicatorLED": original})
```

在 Running Step，確認原值與新值不同，且設備識別來自可信資料。變更環境前先登錄，等待平台保存成功。

```python
ctx.register_cleanup("indicator", target=uri, device_id=serial,
                     original=original, changed="Lit", probe="probe", restore="restore",
                     manual_check="Verify the original LED state and serial number on the panel.")
response = step.redfish.patch(uri, command_id="change", body={"IndicatorLED": "Lit"})
```

作者仍需依實際回應判定。正常還原步驟使用 `ctx.restore_cleanup("indicator")`，並照常明確回報 Outcome。正常返回、錯誤或 Stop 時，平台在原程序結束後依後登錄先執行處理餘項。先讀現況，已是原值直接結清，設備或現況不符即停止，還原後重讀。IP 不可當作設備識別。非必要不開放 manual_check。查證、還原函式須可由原始快照在另一程序執行，不能依賴先前程序的全域變數或連線。

Failed 或 Blocked 會暫停剩餘還原與後續 Case。工作台安全處置可重新查證、查證後重試，或依作者預先允許的條件人工確認。人工確認不產生 C-PASS。逐項豁免須授權及二次確認，終止後續 Case 並保留資源，解除鎖定要另行查證。只讀 Case 不需要登錄 Cleanup。

### 結果與交付前驗證

平台依序採用可信 FAIL、Error、豁免還原的 Block、因 Stop 未完成的 NR、受阻或無通過依據的 Block、C-PASS、PASS。異常中斷由平台處理 Interrupted、Stopped 與 Error，不補造 Outcome。Step 與 Checkpoint 狀態、操作 Outcome、最終 Judgement、每筆 Observation 與 Record 分開查閱。Test Log 和報告按宣告順序使用 Step n | Action、Outcome、Checkpoint A 等英文定位標籤。Log 的觀察時間到毫秒，報告到秒。

交付前逐項驗證正常、明確不符、缺少前置、空集合、部分回應、逾時、受阻、Stop 和續跑。針對每個 Failure 同時驗 Reason、Note 及後續處置。驗證單次和逐筆判定、有效 FAIL 後發生 Error、先 PASS 後受阻、預期拒絕、敏感資料遮罩、未決寫入及還原。範例見 [RF-01-002](../test_assets/redfish/rf_01_002_service_root_endpoint.py)、[RF-01-012](../test_assets/redfish/rf_01_012_relative_uri_references.py)、[13 支離線測試](../web_ui/tests/test_rf01_v1_cases.py) 與 [Cleanup 測試](../web_ui/tests/test_execution_safety.py)。
# 新對話交接 · BMCAgent 新版 case.py、test log 與 HTML 報告

更新日期：2026-11-23。工作區：`<WORKSPACE>`。本次完成第一版作者指南與責任分工審閱，另有可重現的本機 prototype 和實測輸出。下一項工作由使用者在新對話指定。

## 從哪裡接手

1. 先讀 [case.py 作者指南 v1](../case-py-author-guide-v1.md)。這是目前的作者規則，第 5 節列 BMCAgent 自動處理事項，第 6 節區分正式版、prototype 與設計介面。
2. 看 RF-01-002 完整 prototype（本機資料） 與 prototype 執行器（本機資料），可對照作者和平台實際各寫了什麼。
3. 看 三案同頁的三欄 HTML（本機資料），尤其 RF-01-008 的 C-PASS／Skip、RF-01-012 的 2b 多筆觀察。其他文件可查工作區文件索引（本機資料）。

[11 月 18 日決策紀錄](2026-11-18-case-authoring-decisions.md)與[早期 LAN／KCS 草稿](../case-py-author-guide-draft.md)提供背景。新版宣告與報告版面採 v1 指南及本交接所列的已確認規則。[11 月 16 日交接](2026-11-16-next-chat-handoff.md)描述當時正式版報告的狀態。

## 已定案，後續工作可直接沿用

- 單一英文 `case.py`，頂層 `TEST_CASE` 和入口 `run(ctx)`。作者必填英文 name、description 及含時區的 created_at、modified_at；首次時間相同，後續只更新 modified_at。平台產生 Case ID。spec_ref 是 Case 設計來源，有來源時逐章節條列。
- 2026-11-24 補充：v1 作者規則已正式啟用，每份新版 Case 都必填 `automation`，省略、空值及 `unclassified` 均不符合規則，依人員參與程度選 `automatic`、`semi_automatic` 或 `manual`。共用 Task Connection 不影響分類；Case 專用預期值即使預填仍屬半自動。正式匯入器仍接受省略並顯示 Unclassified。
- `test_method` 每項一個步驟，明列連續的 step_number 與 step。會發送請求才填 route，有固定檢查才填 checkpoints。識別值在 Case 內唯一且穩定，每項只宣告 expected。單純記錄值直接寫入當前步驟。作者省略 type、records 與 Checkpoint name。
- 取得遠端 shell 才宣告 environments。只要任一分支會送出命令或請求就宣告 command_routes。Redfish 一般路徑明列 from、to、method、lan_port、username、password；帳密填 Task 欄位引用。步驟指定 route 一次，呼叫時沿用。
- 匿名、特殊等待、跟隨同來源重新導向等測試條件，在 step 說明並由該次呼叫指定。預設用路徑帳密、取第一次回應、採平台 timeout 並記錄。收到 4xx／5xx，平台保留回應，Case 決定判定。
- 作者選擇路徑與驗證條件，平台解析設定、登入、管理連線與回報通訊事實。一般 Console 登入直到取得 DUT shell 由平台完成；若登入本身受測，該次嘗試由作者在步驟中指定。遇斷線，平台回報階段、路段、原因、送出狀態；作者處理測試特有的查證與重試。
- PASS／FAIL 必填 actual，C-PASS 另填 note，Skip 必填 reason；執行時的 expected 選填。作者明示受影響範圍與原因後，平台才把尚未執行且確定不適用的項目標成 Skip。前置受阻保留「未執行」與原因。
- **報告採 HTML 三欄 Step | Description | Result**。子項按宣告順序顯示 1a、1b 等，執行事件仍靠識別值對應。結果缺資料留白。固定檢查可追加多筆觀察，報告一列分組展開，展開 Observations 後直接顯示完整 Actual。只有對象需要獨立報告列且可個別續跑時才登記動態 Checkpoint。
- 平台保存執行當時宣告及完整 JSONL；易讀 test.log 按步驟分段。多筆時列總數、各判定筆數及每種判定第一筆。平台負責結果配對、報告、進度保存與 Resume 連線複檢。

## 驗證證據與實作界線

| 對象 | 可查證的狀態 |
|---|---|
| 正式版 | [匯入器](../../web_ui/single_case.py)目前檢查 `execute(client, context=None, preset=None)`。新版介面與三欄報告在本次工作中只做到文件／本機 prototype，未部署正式版。 |
| RF-01-002 新執行 | 2026-11-23 15:16（台北），使用 專用測試 Task 的 Task Connection 唯讀 GET。5 步完成、7 個 Checkpoint PASS，HTTP 200，RedfishVersion 為 1.18.0。可對照原始 JSONL（本機資料）、易讀 test.log（本機資料）及該次 HTML（本機資料）。 |
| 三案報告展示 | 使用 2026-11-16 同一 Task 保存的歷史執行資料，對應到新版宣告。002 PASS；008 C-PASS（HTTP 400 符合特定接受條件）；012 FAIL（2b 有 995 筆 PASS、94 筆 FAIL）。這批資料與 11 月 23 日的新執行分開。 |
| 方法與欄位差異 | RF-01-002 prototype 使用 `step.get()`、布林式 `step.check()` 和 Task 的 host 鍵。v1 範例的具名 lan_port、完整判定 API、逐次認證／redirect／timeout 與記錄行為，仍需平台配套。該 prototype 也未驗證完整 Skip、動態登記或 Resume。 |

## 待辦與工作範圍

- 混合結果的 Case 最終判定表仍待補齊，尤其全部 Skip、C-PASS 與其他結果並存，以及程式例外；保留既有 FAIL／Block 規則。
- 平台生命週期仍需具體化，包括暫停與同次續跑、送出結果不明時的查證、動態 Checkpoint 登記與穩定識別。現有 RF-01 可用固定 Checkpoint 覆蓋。
- 若下一輪要做平台實作，先比對 v1 與 prototype／正式版差異，再依使用者指定的範圍進行。Execution 與 Connection UI 仍暫緩，兩個原型保留本機。工作區中的實測證據與展示 HTML 位於 BMCAgent repository 外。

## 可貼到新對話

> 請先閱讀 BMCAgent/docs/status/2026-11-23-case-authoring-handoff.md 和 BMCAgent/docs/case-py-author-guide-v1.md。接續新版 case.py 作者框架，沿用已確認的作者／平台分工、JSONL 證據與 Step | Description | Result 三欄 HTML。請區分正式版現況、prototype 已驗證行為與待實作設計。我接下來要處理的是：＿＿＿＿。

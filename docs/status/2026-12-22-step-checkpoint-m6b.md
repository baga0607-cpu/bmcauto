# M6-B · P16～P17 寫入、鎖定與還原

2026-12-22 · 承接 [M6-A](2026-12-22-step-checkpoint-m6a.md)。已確認韌體變更，依當次盤點建立基線。未更新韌體。專用測項只切換識別燈，以 Redfish 讀回確認。

| 驗收 | 結果及證據範圍 |
|---|---|
| AC-S01 | 實機 Off → Lit → Off，兩次 PATCH 成功，Cleanup 及結案後均確認原值。 |
| AC-S02 | 隔離端點兩筆逆序還原均 Completed。 |
| AC-S03 | 隔離端點接受寫入後斷線。續跑沒有重送，查證後只還原一次。 |
| AC-S04 | 隔離還原失敗保留鎖，下一案仍為 TBD。 |
| AC-S05 | 實機及隔離同設備競爭均回 409。 |
| AC-S06 | 兩個隔離端點並行完成。雙實機暫緩。 |
| AC-S07 | 隔離重啟後鎖及稽核紀錄仍在，衝突回 409。 |
| AC-S08 | 隔離未授權 Retry 回 403。 |

後續登入與日誌修正見[發佈前回歸](2026-12-22-step-checkpoint-pre-m7.md)。

**後續紀錄**　[RF-01-012 驗收紀錄](2026-12-22-fw-rf-01-012.md)僅供追溯。[Issue #1](https://github.com/baga0607-cpu/bmcauto/issues/1) 已關閉（Closed · Not planned），不改變當時的 Failed 判定。

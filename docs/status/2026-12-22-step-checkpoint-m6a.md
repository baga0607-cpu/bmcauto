# M6-A · P13～P15 唯讀實機及中斷復原

2026-12-22 · [M5](2026-12-22-step-checkpoint-m5.md) 後使用 v0.66-rc.1。獨立工作區與專用 Task，215 份檔案驗收前後相同。正式 Task 維持閒置。

13 支 RF-01 唯讀測項得到 10 Passed、2 C-PASS、1 Failed。RF-01-012 的 Link 參數語法不合規。保留失敗結果，詳見[歷史驗收紀錄](2026-12-22-fw-rf-01-012.md)。平台中斷與復原情境 8/8 符合預期。此階段不進行寫入。設備識別、連線及原始日誌僅在現場保存。

**後續紀錄**　[Issue #1](https://github.com/baga0607-cpu/bmcauto/issues/1) 已關閉（Closed · Not planned）。RF-01-012 保留原始 Failed，韌體修復與重測不列入 BMCAgent 待辦。

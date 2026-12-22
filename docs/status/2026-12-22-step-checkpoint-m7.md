# M7 · v0.66 發佈交接

2026-12-22 · [版本紀錄](../../RELEASE-NOTES.md) · [安裝、升級與復原](../../INSTALL.md)

P18 凍結 v0.66-rc.2 的程式、測項與相依版本。備份程式、啟動器、資料庫、Plan 副本與日誌。P19 整理正式版文件及套件清單。七份平台測試夾具以通用型號、文件示例位址與模擬值取代環境識別。13 支 RF-01、執行程式與相依套件沿用已驗收版本。P20 以 bmcauto/main 及附註標籤 v0.66 發佈。標籤指向的提交為版本依據。

P21 從遠端標籤重建 ZIP，比對套件及逐檔雜湊。在獨立環境驗證空庫、13 案匯入、重啟、升級與復原。現場已完成 M4，不再遷移。P22 核對本機服務、操作員權限、資料及歷史證據。部署紀錄、原始證據與回復清單由現場分開保留。

## 交接索引

- [初始交接](2026-12-21-step-checkpoint-handoff.md) 與 [第 1～16 階段設計決策](2026-12-21-step-checkpoint-design-decisions.md)
- [M1 執行核心](2026-12-22-step-checkpoint-m1.md)、[M2 Cleanup 與 Resource Lock](2026-12-22-step-checkpoint-m2.md)、[M3 作者、工作台與報表](2026-12-22-step-checkpoint-m3.md)、[M4 資料遷移](2026-12-22-step-checkpoint-m4.md)、[回歸修正紀錄](2026-12-22-regression-fixes.md)
- [M5 候選版](2026-12-22-step-checkpoint-m5.md)、[M6-A 唯讀驗收](2026-12-22-step-checkpoint-m6a.md)、[M6-B 寫入驗收](2026-12-22-step-checkpoint-m6b.md)、[發佈前修正與回歸](2026-12-22-step-checkpoint-pre-m7.md)

各階段的待辦反映該日進度。[Issue #1](https://github.com/baga0607-cpu/bmcauto/issues/1) 已關閉（Closed · Not planned）。[RF-01-012 驗收紀錄](2026-12-22-fw-rf-01-012.md)保留原始 Failed，韌體修復與重測不列入 BMCAgent 待辦。AC-S06 雙實機依決議暫緩。

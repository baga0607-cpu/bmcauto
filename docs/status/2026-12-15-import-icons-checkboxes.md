# 匯入圖示與勾選框 v0.42（2026-12-15）

- Import Test Cases 移除舊圖示特例。測項庫與其他 Plan 兩種來源均沿用六個測項清單共用的灰藍色（#587691）線條資料夾與 15px 自動化等級圖示。
- 工作台各頁與視窗統一 17 × 17px、1px 細框、4px 圓角勾選框。勾選為藏青底白勾，部分勾選為白色短橫。保留系統強制配色下的原生控制項。匯入方塊寬度由 16px 調至 17px，右側間隔從 5px 改成 4px。各頁選取、收折及勾選規則不變。
- 修改 web_ui/static/workbench.js、workbench.css、dialog_buttons.css、DESIGN.md 與 dialog_palette、import_picker、scope_picker、plan_batch_update 的前端測試。未改後端、測項來源，未連 DUT 或重啟服務。
- 隔離目錄 bmca-runtime/icons42-c512。語法檢查通過，六份測試檔共 19 項 Node 測試通過。另以 13 筆 RF-01 比對兩種匯入來源，單行列高均為 28px。確認報表鍵盤操作及強制配色模式。截圖為 Import-Plan.png、Import-Repository.png。前次交接所列的 8 項既有失敗未納入本次測試。
- Python 共 79 項，78 通過，缺少歷史 17 測項資料庫而跳過 1 項。隔離 SQLite integrity_check 為 ok，foreign_key_check 無異常。
- [設計書 v0.42](https://github.com/baga0607-cpu/bmcagent-design/commit/707d99df9f099ca17e2e3dbec2b9e5c0bfc91099) 已提交私有庫 main 並回讀確認與本機一致。檔案 SHA 為 `9a35b356c67c8196db7c08b3e267cca042e6598a`。平台 v0.32 至 v0.42 尚未發佈。

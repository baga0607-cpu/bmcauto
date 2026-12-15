# Execution Scope 儲存 v0.45（2026-12-15）

- 在隔離環境中以單一測項延遲讀取。原本 Scope 先關閉再重建工作區，使剛開啟的 Settings 和按鈕一起被替換。工具列改版後，焦點也誤指向按鈕外層。
- 改由 Scope 儲存及背景更新共用 Task 資料讀取與畫面更新流程。保留工具列，更新測項、統計和預覽後才關閉 Scope，將焦點還給原本的 Settings 按鈕。儲存時鎖定輸入，忽略過期的背景查詢。Task Info 的儲存方式不變。
- 寫入失敗保留選取並允許再儲存。寫入成功但讀取失敗時，Retry refresh 僅讀取資料，Close 可關閉。修改 web_ui/static/workbench.js、web_ui/tests/scope_picker.test.cjs 和 DESIGN.md。
- 隔離目錄 bmca-runtime/scope45-c512。回歸測試修正前失敗、修正後通過。涵蓋延遲讀取、立即重開選單、焦點、寫入錯誤與讀取錯誤後重試不重複寫入。兩個 Execution 入口各通過一次單項重現測試。node --check 與 18 項相關前端測試通過，Python 84 項中 83 通過、1 項因缺少歷史資料庫跳過。隔離 SQLite integrity_check 為 ok，foreign_key_check 無異常。未連接 DUT 或重啟服務。
- [設計書 v0.45](https://github.com/baga0607-cpu/bmcagent-design/commit/dbaac7df02003fee1825495127f4c17e610ea129) 已提交私有庫 main，回讀與本機一致，檔案 SHA 為 `ce5711a7fad3261d8a69f7195d8caf93f292e97c`。平台 v0.32 至 v0.45 尚未發佈。

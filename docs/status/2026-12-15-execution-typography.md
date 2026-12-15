# Execution 選單與預覽標題 v0.46（2026-12-15）

- Execution 頁首選單展開時 Project 與 Task 皆用 14px，字重分別為 600 和 500，以灰藍色群組標題和選項縮排區分層級。收合仍為 15px、字重 600。長名稱收合省略，展開換行。
- Case 篩選選項靠左，勾號靠右。兩個選單保留原生 select，支援 appearance:base-select 時套用自訂選單樣式。其他瀏覽器使用原生選單。右側測項編號和名稱共用 17px 標題，字重 600、行高 24px。
- 修改 web_ui/static/workbench.css、workbench.js、web_ui/tests/execution_plan_tree.test.cjs 和 DESIGN.md。未改其他頁面。跨頁字色、字重尚待討論，離線比較檔位於 bmca-runtime/type46-c512/Typography.html，未納入已定案的設計規格。
- 隔離目錄 bmca-runtime/type46-c512。Chrome 驗證兩個選單的鍵盤選取、三個選項文字左距 10px、長 Task 名稱及 668、1024、1366、1920px 下的預覽對齊。18 項前端測試通過。Python 84 項中 83 通過，1 項因缺少歷史資料庫跳過。SQLite integrity_check 為 ok，foreign_key_check 無異常。未連接 DUT 或重啟服務。
- [設計書 v0.46](https://github.com/baga0607-cpu/bmcagent-design/commit/1d2fb427f33901aee67021cbfff54c708d139a99) 已提交私有庫 main 並回讀確認與本機一致，檔案 SHA 為 `60d057f854b884f0e8a4e248f66fb91ed556abbc`。平台 v0.32 至 v0.46 尚未發佈。

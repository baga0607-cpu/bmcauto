# Execution 左側工具列 v0.44（2026-12-15）

- 套用使用者同意的工具列版本。篩選選單採淡灰藍底，Clear selection 加圖示，窄視窗或較長篩選文字下縮為 Clear。Settings 和 Run 靠右並排，Run 數量獨立以半透明底顯示。執行時仍為紅色 Stop。Task Results 底色改為 #F6F9FC，統計項目均勻分布，數字 15px。
- Settings 採用雙開關圖示，和全自動齒輪、Parameters 水平滑桿區分。文字及下拉箭頭保留。未變更勾選規則、執行範圍、右側預覽及判定色。
- 修改 web_ui/static/workbench.js、workbench.css、DESIGN.md 和 execution_controls、execution_picker、execution_plan_tree、scope_picker 的前端測試。Scope 儲存後先關閉視窗再刷新工具列，若過早重開選單可能遇到刷新。測試等已存測項出現在清單後再重開，產品的儲存順序維持原樣。
- 隔離目錄 bmca-runtime/toolbar44-c512。node --check 通過，18 項前端測試通過。以模擬資料檢查 668 至 1920px 下的對齊、篩選及換行，截圖為 Header.png、all1366.png、Execution-1366.png 等。Python 84 項中 83 通過、1 項因缺少歷史資料庫跳過。隔離 SQLite integrity_check 為 ok，foreign_key_check 無異常。未連接 DUT 或重啟服務。
- [設計書 v0.44](https://github.com/baga0607-cpu/bmcagent-design/commit/f63945497cfb042945d63b44ba5205fa884d680b) 已提交私有庫 main 並回讀確認與本機一致，檔案 SHA 為 `21aa396f853270c359bdf60a21fcda536e1fd107`。平台 v0.32 至 v0.44 尚未發佈。

# Execution 多任務監控與單一 Case 報告位置

2026-12-18，台北時間。以下為已確認的設計，尚未寫入平台。承接 [Execution UI 與 DUT Config](2026-12-18-execution-ui-and-dut-config.md) 及[根目錄底色 v0.58](2026-12-18-root-folder.md)。本機互動預覽位於 `%USERPROFILE%/.codex/visualizations/2026/12/18/01a2880c-9303-79b3-9f15-2a3386fbb1d2/execution-test-log-report.html`。

## 定案

- 單一 Case 的 Report 從 Settings 移至右側 Test Log 工具列，在 Export Log 左側。Parameters 留在 Case 標題旁。Report 只對應目前預覽的 Task 與 Case，與執行勾選分開。Settings 仍為頁首右側的下拉選單，依序保留 Scope、Connection、DUT Config。
- Execution 頁首沿用跨專案 Task 選單，選單下方為 Project、SKU、1BMC/BMConf。從 Task Info 的 setup.fw_package 按 component 取版本。Add to List 圖釘緊接 Task 選單右側，無框、無文字、無移入效果。實心表示已釘選，空心表示未釘選。
- 頁首下方為全寬監控區。第一列固定顯示目前 Task，切換後其餘列只保留已釘選 Task，依釘選順序排列，不重複。取消釘選保留當前列，切走才移除。點 Task Name 切換 Task。背景更新保留使用者正在查看的 Task 和 Case。
- 桌面監控列 32 px，測項列 26 px。監控區無欄位標題列、無進度條。每列依序顯示 Task Name、Running／Stop／Complete、完成數與總數、百分比、PASS／C-PASS／FAIL／Block／NR 圖示及數量、Total Duration。按鈕透明、數字無底線。圖示沿用測項列的判定底色和移入反白，數量為零也相同。
- 點 C-PASS、FAIL、Block 或 NR 統計可查清單。頁首為「項目．任務名稱」，每列為 Case ID 和 Case Name，頁尾為 Close。點 Case Name 才切換到該任務、展開並定位測項，在右側顯示該 Case 的 Test Log。NR 列出尚未執行的測項。勾選與定位分開。

## 驗證與後續

Chrome 模擬資料驗證了目前列、釘選、切換、四種統計清單及定位。整合預覽在 1366、1024、736、320 px 測試切換兩個 Case 後開啟、重新整理及關閉報告。僅驗證預覽。報告內容為示例，實作沿用平台既有單一 Case 報告。

釘選清單的保存範圍、部分執行的完成度與時間計算仍待確認。真正並行執行、DUT Config 採集路徑另議。實作前依 AGENTS.md 讀取最新私有設計書，驗證後同步。這次只更新預覽與交接。

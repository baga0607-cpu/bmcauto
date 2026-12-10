# Execution 主頁挑選式列表

Execution 主頁的資料夾與測項顯示固定對齊的方塊。單擊選取、再點取消，同時保留其他選取。資料夾勾選連動當前篩選中的所有後代，取消其中一個測項仍保留資料夾本身勾選。

資料夾列以完整列高分成方塊選取區、縮排與箭頭展開區、圖示至列尾選取區。收折只改變顯示。測項整列空白切換勾選，結果按鈕與重測提示各自處理。僅方塊打勾表示選取，列底色只回應滑鼠移入或鍵盤焦點。

選取即時儲存，Clear 操作當前篩選範圍，Run 使用當前範圍的已勾選測項。焦點可更新右側證據預覽，時間與結果欄延續既有功能。執行中停用選取。重新整理後由持久化測項選取初始化資料夾方塊。

## 驗證

- execution_picker.test.cjs 使用隔離 Flask／SQLite，驗證單獨切換、資料夾連動、部分取消、區段空白、收折、鍵盤、無選取底色、預覽、結果視窗、儲存重載與執行鎖。Run 在開始前被測試攔截，核對送出的測項 ID。
- import_picker.test.cjs 與 scope_picker.test.cjs 回歸通過。
- execution_plan_tree.test.cjs 通過，涵蓋 Plan 排序、Task 隔離、收折記憶、圖示、時間與結果樣式及新增方塊後的水平配置。
- execution_controls.test.cjs 通過，模擬篩選、單筆／批次執行、停止、重連、輸入提示、參數衝突、日誌與固定工具列。測試按新操作以根方塊全選及 Clear 後選單筆。

本次為前端靜態檔修改。[私有設計書 v0.13 commit](https://github.com/baga0607-cpu/bmcagent-design/commit/e364bd1d13b7935fce67ac7bc36caedf959d49af)。

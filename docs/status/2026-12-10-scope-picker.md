# 兩個 Scope 挑選列表

Task Info Scope 與 Execution Settings Scope 已套用可見且固定對齊的方塊。點測項整列切換勾選，保留其他選取。資料夾列採完整列高的三區段，方塊區選取、縮排及箭頭區展開收折、圖示至列尾選取。

資料夾選取連動所有後代，取消單一測項後保留資料夾本身的勾選。狀態僅由方塊表示，列底色只回應滑鼠移入或鍵盤焦點。All／Clear、統計數量、固定工具列與列表捲動延續既定設計。

Scope 仍儲存測項 ID。空資料夾方塊停用，重新開啟時依已存測項初始化資料夾方塊。執行鎖與既有移除測項確認繼續適用。

## 驗證

- scope_picker.test.cjs 通過，逐一操作兩個 Scope，驗證方塊對齊、獨立切換、資料夾連動、部分取消、列尾空白、縮排收折、鍵盤 Space／Enter、無選取底色、無格線及實際儲存結果。兩個視窗幾何比較一致。
- dialog_palette.test.cjs 的 Task Info Scope 長列表、All／Clear、捲動與鎖定測試通過。
- Repository／Plan／Execution 既有列表樣式測試及 Execution／報告／參數視窗按鈕測試通過。量測 Execution 前避免重複選取相同 Task 造成重新繪製競態。

修改為前端靜態檔，本次未重啟服務。[設計書 v0.12 commit](https://github.com/baga0607-cpu/bmcagent-design/commit/fd9772d6a4cfb33ed53d47eead71d458425c2a76)。

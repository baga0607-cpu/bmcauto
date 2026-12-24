# BMCAgent v0.67-rc.1 · Execution 與 Test Log

本機候選版，限隔離驗收。正式版仍為 v0.66。未核准正式安裝、標記或部署。請依 INSTALL.md 準備獨立驗證環境，不得將套件覆蓋至現場資料目錄。

## 操作核對

選取 Execution 的 Case 查看展開的 Step。點操作結果查看 Outcome，點 FAIL 查閱該項的失敗 Observation。由右上 Test Log 開啟當次紀錄，選 Export Log 儲存單一離線 HTML。視窗為開啟當下的快照，需查看進度時重新開啟。原文和 HTTP 證據會隨檔保存，請依資料權限保管。

以 SHA256SUMS.txt 核對所有檔案。此候選版以 v0.66 為升級基準，沒有新增資料遷移，不要重跑已完成的轉換。既有 .log、Report ZIP 和獨立 HTML 仍可使用。

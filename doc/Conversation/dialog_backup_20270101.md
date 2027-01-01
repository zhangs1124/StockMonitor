# 對話備份 - 2027-01-01（股票監控網頁轉型評估）

## 來源檔案
- 原始匯出：[股票監控網頁轉型評估.json](file:///d:/project/StockMonitor/doc/Conversation/股票監控網頁轉型評估.json)（格式：`gemini-voyager.chat.v1`，共 8 輪對話）

## 最終技術選型決策
- **程式碼與版控**：GitHub
- **定時抓價與推播排程**：GitHub Actions（`on: schedule`，僅在盤中時段執行）
- **網站託管、登入與資料庫**：Firebase
  - **前端託管**：Firebase Hosting（純靜態 HTML/JS/CSS 或 SPA）
  - **身分驗證**：Firebase Auth（Google 一鍵登入 + Email/密碼備援）
  - **資料庫**：Cloud Firestore（區域：`asia-east1` 台灣）

> 備註：對話中提到的「Filebase」實為語音/筆誤之 **Firebase**。若為 S3/IPFS 物件儲存服務 Filebase，並不適合作為使用者登入與即時規則讀寫的資料庫。

## 核心架構與資料結構規劃
- **集合路徑**：`users/{uid}/watch_rules/{ruleId}`
  - 欄位：`symbol`、`name`、`upperPrice`、`lowerPrice`、`enabled`、`cooldownMinutes`（預設 60）、`lastTriggeredAt`、`updatedAt`
- **查詢策略**：GitHub Actions 使用 Firebase Admin SDK 透過 `collectionGroup('watch_rules').where('enabled', '==', true)` 撈取不重複 `symbol` 統一報價查詢。
- **前端核心操作**：`onSnapshot` 即時監聽、`addDoc` 新增、`updateDoc` 修改上下限／啟用開關、`deleteDoc` 刪除。
- **搬遷與自訂網域**：Spark 免費方案支援綁定自訂網域與 SSL；未來換網域需同步將新網域加入 Firebase Auth 的 `Authorized domains`。

## 風險與待確認項目
1. **GitHub Actions 免費額度與延遲**：私有庫每月免費 2,000 分鐘（不足 1 分鐘以 1 分鐘計），且 `on: schedule` 為 best-effort，最小間隔 5 分鐘。
2. **推播通路尚未定案**：建議優先評估 Telegram Bot（免費、免則數上限）或 Email；避免依賴已停運方案或高限制通道。
3. **報價資料源與市場範圍**：尚未確定要支援台股/ETF、美股或兩者皆有，以及具體 API 來源與盤中時間過濾。
4. **Firestore 安全規則強化**：目前範例僅判斷 `uid` 一致，實作時應補上欄位驗證並避免前端竄改推播冷卻欄位。
5. **Firebase 2026–2027 異動提醒**：新專案 Hosting 預設改為按需建立；Cloud Storage 自 2026/02 起需 Blaze 方案（目前架構不依賴 Storage 可維持 Spark）；Firebase Studio 將於 2027/03/22 關閉。

## 下一步任務
- 確認市場與報價 API 來源（台股／ETF／美股）。
- 確認推播通知管道（Telegram Bot / Email / LINE Messaging API / Web Push）。
- 初始化 Firebase 專案（`asia-east1`）、設定 Auth 與 Firestore Rules。
- 建立前端頁面（登入＋監控清單 CRUD）與 GitHub Actions 定時抓價推播工作流。

---

## 實作階段完成紀錄（同日更新）
依據使用者拍板決策：**台股／ETF**、**Telegram Bot**、**GitHub 公開庫**，並遵循 [DESIGN.md](file:///d:/project/StockMonitor/doc/DESIGN.md)（Notion 溫潤極簡編輯器風格），已完成 MVP 全套檔案建置：

- **Firebase 設定與安全規則**：
  - `firebase.json`、`firestore.indexes.json`、`.gitignore`、`public/firebase-config.example.js`
  - `firestore.rules`（委派 `firestore-rules-author` 專責撰寫：本人隔離、Schema 嚴格驗證、`upperPrice > lowerPrice`、後端排程欄位防前端竄改）
- **前端網頁（`public/`）**：
  - `index.html`、`styles.css`、`app.js`（Google / Email 登入、KPI 粉彩摘要、篩選搜尋、新增/編輯/刪除/Toggle 開關、Telegram Chat ID 設定、未設金鑰時自動進入本機 Demo 預覽模式）
- **後端排程與文件**：
  - `scripts/check_stocks.py`、`scripts/requirements.txt`（TWSE MIS 官方報價、上市/上櫃自動判斷、盤中交易時段過濾、冷卻防洗版、Telegram Bot 推播）
  - `.github/workflows/stock-monitor.yml`（台北時間週一～週五 09:00–13:35 每 5 分鐘執行，含 `workflow_dispatch` 手動強制測試）
  - `README.md`（完整 5 步驟部署手冊）

---

## Firebase 專案雲端初始化完成紀錄（同日更新）
透過 EGO Lite（`Profile 3`：`zhangj1124@gmail.com`）已完成以下雲端設定：
- **專案名稱／ID**：`StockMonitor` / `stockmonitor-458e2`（Spark 免費方案，未啟用 Analytics）
- **Authentication**：已啟用 **電子郵件/密碼（Email/Password）**
- **Cloud Firestore**：已建立 Standard 版 `(default)` 資料庫，區域鎖定 **`asia-east1 (Taiwan)`**，以正式版模式啟動
- **Web App**：已註冊 `StockMonitor Web`，設定已寫入 [firebase-config.js](file:///d:/project/StockMonitor/public/firebase-config.js) 與 [.firebaserc](file:///d:/project/StockMonitor/.firebaserc)

### 剩餘待部署步驟
1. 在本機或 Cloud Shell 執行 `firebase deploy --only firestore:rules,firestore:indexes,hosting`（或直接把 `firestore.rules` 貼到 Firebase Console → Firestore → 規則並發布）。
2. 建立 Telegram Bot 並取得 `TELEGRAM_BOT_TOKEN` 與個人 `Chat ID`。
3. 產生 Firebase 服務帳號私密金鑰 JSON，填入 GitHub 公開庫 Secrets（`FIREBASE_SERVICE_ACCOUNT_JSON`、`TELEGRAM_BOT_TOKEN`）。

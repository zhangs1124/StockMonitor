# StockMonitor — 台股／ETF 價格監控筆記

使用 **GitHub + GitHub Actions + Firebase（Hosting / Auth / Cloud Firestore）** 打造的輕量級台股／ETF 上下限監控網站與 **Telegram Bot** 推播系統。介面設計遵循 [doc/DESIGN.md](doc/DESIGN.md) 的 Notion 溫潤極簡編輯器規範。

## 專案結構

```text
StockMonitor/
├── public/
│   ├── index.html                  # 前端單頁介面（Login + 監控清單 + Modal）
│   ├── styles.css                  # Notion 溫暖紙張極簡風樣式
│   ├── app.js                      # Firebase JS SDK v10 + Demo 降級模式
│   └── firebase-config.example.js  # Firebase 前端設定範本
├── scripts/
│   ├── check_stocks.py             # TWSE MIS 抓價 + 冷卻判斷 + Telegram 推播
│   └── requirements.txt            # Python 套件相依
├── .github/workflows/
│   └── stock-monitor.yml           # 盤中排程（台北時間週一～五 09:00–13:35 每 5 分鐘）
├── firebase.json                   # Firebase Hosting / Firestore 設定
├── firestore.rules                 # 嚴格帳號隔離與後端欄位防竄改規則
├── firestore.indexes.json          # collectionGroup 索引設定
└── doc/
    ├── DESIGN.md                   # UI 設計規範
    └── Conversation/               # 架構評估與對話紀錄
```

---

## 快速上線 5 步驟

### 1. 建立 Firebase 專案（Spark 免費方案，不需綁卡）
1. 前往 Firebase Console 建立專案，啟用：
   - **Authentication** → 開啟 `Google` 與 `Email/Password` 登入方式。
   - **Cloud Firestore** → 資料庫區域選擇 **`asia-east1`（台灣）**。
   - **Hosting** → 建立網站（預設 `*.web.app`）。
2. 在 **專案設定 → 一般** 新增一個 Web App，複製 `firebaseConfig`：
   - 將 `public/firebase-config.example.js` 複製為 `public/firebase-config.js` 並填入設定值。
   > 提醒：前端 `firebaseConfig` 本身可公開，真正安全把關來自 `firestore.rules` 與 Auth 的 `Authorized domains`。

### 2. 部署前端、安全規則與索引
在本機安裝 Firebase CLI 後執行：
```bash
npm install -g firebase-tools
firebase login
firebase use <你的專案ID>
firebase deploy --only firestore:rules,firestore:indexes,hosting
```
部署完成後，若未來綁定自訂網域，記得把新網域加入 **Firebase Console → Authentication → Settings → Authorized domains**。

### 3. 建立 Telegram Bot 並取得憑證
1. 在 Telegram 搜尋 `@BotFather`，執行 `/newbot` 取得 **`TELEGRAM_BOT_TOKEN`**。
2. 搜尋你剛建立的 Bot 並點 `/start`（很重要，否則 Bot 無法主動傳訊息給你）。
3. 透過 `@userinfobot` 或 `https://api.telegram.org/bot<TOKEN>/getUpdates` 取得自己的數字 **`Chat ID`**，填入網頁的「Telegram 通知」設定（也可額外設在 GitHub Secrets 當預設值）。

### 4. 在 GitHub 公開庫設定 Secrets
前往 GitHub Repository → **Settings → Secrets and variables → Actions → New repository secret**：

| Secret 名稱 | 說明 |
| :--- | :--- |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | 在 Firebase Console → 專案設定 → 服務帳戶 → 產生新的私密金鑰（整份 JSON 內容貼上） |
| `TELEGRAM_BOT_TOKEN` | `@BotFather` 給的 Bot Token |
| `TELEGRAM_DEFAULT_CHAT_ID` | （選填）使用者尚未在網頁填寫個人 Chat ID 時的預設推播對象 |

> **公開庫安全提醒**：絕對不要把 `serviceAccountKey.json` 或 `TELEGRAM_BOT_TOKEN` commit 進 GitHub！`.gitignore` 已預設排除金鑰檔。

### 5. 手動測試排程
前往 GitHub Repository → **Actions → 台股／ETF 盤中價格監控 → Run workflow**，`force_run` 選 `true` 即可立即驗證抓價與推播。

---

## 注意事項
- **公開庫 60 天停用排程機制**：GitHub 公開儲存庫若連續 60 天沒有任何 commit，會自動暫停 `on: schedule`。偶爾更新文件或至 Actions 頁手動重新啟用即可。
- **排程延遲特性**：GitHub Actions 的 `cron` 為 *best-effort*，尖峰時段可能會晚 1～5 分鐘觸發。
- **TWSE 報價限制**：本專案採用官方 `mis.twse.com.tw` 公開端點，腳本已將同一檔多人訂閱合併去重，並加上 1 秒批次間隔節流。

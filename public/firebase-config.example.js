// 請複製此檔案為 public/firebase-config.js，並填入您在 Firebase Console 取得的 Web App 設定。
// 注意：Firebase Web Config 本身屬於前端公開設定，真正的安全保護來自 Firestore Security Rules
// 與 Firebase Auth 的 Authorized Domains 白名單。
// 絕對不要在此處放入 Firebase Admin SDK 服務帳號金鑰或 Telegram Bot Token！

export const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.firebasestorage.app",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID"
};

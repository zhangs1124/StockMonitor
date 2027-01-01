#!/usr/bin/env python3
"""
StockMonitor 台股 / ETF 盤中抓價與 Telegram 推播排程腳本
使用資料來源：TWSE 官方 MIS API（支援上市 tse_ / 上櫃 otc_ 自動判斷）
"""

from __future__ import annotations

import json
import os
import smtplib
import sys
import time
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from typing import Any

import firebase_admin
import requests
from firebase_admin import credentials, firestore

TAIPEI_TZ = timezone(timedelta(hours=8))
TWSE_MIS_URL = "https://mis.twse.com.tw/stock/api/getStockInfo.jsp"
DEFAULT_HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; StockMonitor/1.0)",
    "Accept": "application/json",
}
BATCH_SIZE = 20


def is_tw_trading_hours(now_tw: datetime) -> bool:
    """判斷是否為台股一般盤交易時段（週一～週五 09:00–13:35，含收盤緩衝）。"""
    if now_tw.weekday() >= 5:  # 週六、週日
        return False
    hhmm = now_tw.hour * 100 + now_tw.minute
    return 900 <= hhmm <= 1335


def init_firestore() -> firestore.Client:
    """從環境變數 FIREBASE_SERVICE_ACCOUNT_JSON 初始化 Firebase Admin SDK。"""
    sa_raw = os.environ.get("FIREBASE_SERVICE_ACCOUNT_JSON", "").strip()
    if not sa_raw:
        raise RuntimeError("缺少環境變數 FIREBASE_SERVICE_ACCOUNT_JSON")

    if sa_raw.startswith("{"):
        sa_info = json.loads(sa_raw)
        cred = credentials.Certificate(sa_info)
    else:
        cred = credentials.Certificate(sa_raw)

    if not firebase_admin._apps:
        firebase_admin.initialize_app(cred)
    return firestore.client()


def parse_price(item: dict[str, Any]) -> float | None:
    """從 TWSE MIS 單筆報價取出最接近當下的有效成交價／買賣參考價。"""
    candidates = [
        item.get("z"),  # 當盤成交價
        item.get("b", "").split("_")[0] if item.get("b") else None,  # 最佳買價
        item.get("a", "").split("_")[0] if item.get("a") else None,  # 最佳賣價
        item.get("y"),  # 昨收價（盤後或無成交備援）
    ]
    for raw in candidates:
        if raw is None:
            continue
        text = str(raw).strip()
        if not text or text == "-":
            continue
        try:
            price = float(text)
            if price > 0:
                return price
        except ValueError:
            continue
    return None


def fetch_quotes_batch(ex_ch_list: list[str]) -> dict[str, dict[str, Any]]:
    """呼叫 TWSE MIS 批次查詢報價，回傳以代號為 key 的字典。"""
    if not ex_ch_list:
        return {}

    params = {
        "ex_ch": "|".join(ex_ch_list),
        "json": "1",
        "delay": "0",
        "_": str(int(time.time() * 1000)),
    }
    resp = requests.get(TWSE_MIS_URL, params=params, headers=DEFAULT_HEADERS, timeout=15)
    resp.raise_for_status()
    payload = resp.json()

    results: dict[str, dict[str, Any]] = {}
    for item in payload.get("msgArray", []):
        symbol = str(item.get("c", "")).strip().upper()
        if not symbol:
            continue
        price = parse_price(item)
        if price is None:
            continue
        # 若同一代號同時送出 tse 與 otc，優先保留有真實成交價 z 的那筆
        existing = results.get(symbol)
        has_trade = str(item.get("z", "")).strip() not in ("", "-")
        prev_close = None
        y_raw = str(item.get("y", "")).strip()
        if y_raw and y_raw != "-":
            try:
                y_val = float(y_raw)
                if y_val > 0:
                    prev_close = y_val
            except ValueError:
                prev_close = None

        change = round(price - prev_close, 2) if prev_close is not None else None
        change_pct = round((change / prev_close) * 100, 2) if (change is not None and prev_close) else None

        if existing is None or (has_trade and not existing["has_trade"]):
            results[symbol] = {
                "price": price,
                "prev_close": prev_close,
                "change": change,
                "change_pct": change_pct,
                "name": str(item.get("n", "")).strip(),
                "exchange": str(item.get("ex", "")).strip(),
                "has_trade": has_trade,
            }
    return results


def fetch_all_quotes(symbol_market_map: dict[str, str]) -> dict[str, dict[str, Any]]:
    """依據市場設定組裝查詢代碼並分批抓取報價。"""
    ex_ch_list: list[str] = []
    for symbol, market in sorted(symbol_market_map.items()):
        if market == "tse":
            ex_ch_list.append(f"tse_{symbol}.tw")
        elif market == "otc":
            ex_ch_list.append(f"otc_{symbol}.tw")
        else:
            # auto：同時查詢上市與上櫃
            ex_ch_list.append(f"tse_{symbol}.tw")
            ex_ch_list.append(f"otc_{symbol}.tw")

    quotes: dict[str, dict[str, Any]] = {}
    for i in range(0, len(ex_ch_list), BATCH_SIZE):
        batch = ex_ch_list[i : i + BATCH_SIZE]
        try:
            batch_quotes = fetch_quotes_batch(batch)
            for sym, q in batch_quotes.items():
                if sym not in quotes or (q["has_trade"] and not quotes[sym]["has_trade"]):
                    quotes[sym] = q
        except Exception as exc:
            print(f"[警告] 批次查詢失敗 {batch}: {exc}")
        if i + BATCH_SIZE < len(ex_ch_list):
            time.sleep(1.0)  # 節流避免觸發 TWSE 速率限制

    return quotes


def send_telegram_message(bot_token: str, chat_id: str, text: str) -> bool:
    """透過 Telegram Bot API 發送文字訊息。"""
    if not bot_token or not chat_id:
        print("[略過] 缺少 TELEGRAM_BOT_TOKEN 或 chat_id，無法發送通知。")
        return False

    url = f"https://api.telegram.org/bot{bot_token}/sendMessage"
    try:
        resp = requests.post(
            url,
            json={
                "chat_id": chat_id,
                "text": text,
                "disable_web_page_preview": True,
            },
            timeout=15,
        )
        resp.raise_for_status()
        data = resp.json()
        if not data.get("ok"):
            print(f"[錯誤] Telegram API 回傳失敗: {data}")
            return False
        return True
    except Exception as exc:
        print(f"[錯誤] 發送 Telegram 通知失敗 (chat_id={chat_id}): {exc}")
        return False


def send_email_message(
    smtp_host: str,
    smtp_port: int,
    smtp_user: str,
    smtp_password: str,
    to_email: str,
    subject: str,
    body: str,
) -> bool:
    """透過 SMTP（如 Gmail 應用程式密碼）寄送 Email 提醒。"""
    if not (smtp_host and smtp_user and smtp_password and to_email):
        return False

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = smtp_user
    msg["To"] = to_email
    msg.set_content(body)

    try:
        if smtp_port == 465:
            with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=15) as server:
                server.login(smtp_user, smtp_password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(smtp_host, smtp_port, timeout=15) as server:
                server.starttls()
                server.login(smtp_user, smtp_password)
                server.send_message(msg)
        return True
    except Exception as exc:
        print(f"[錯誤] 寄送 Email 通知失敗 (to={to_email}): {exc}")
        return False


def is_in_cooldown(
    last_triggered_at: Any,
    last_direction: str | None,
    current_direction: str,
    cooldown_minutes: int,
    now_utc: datetime,
) -> bool:
    """同一方向於冷卻時間內不重複發送。"""
    if not last_triggered_at or last_direction != current_direction:
        return False

    if hasattr(last_triggered_at, "astimezone"):
        prev_utc = last_triggered_at.astimezone(timezone.utc)
    else:
        return False

    elapsed = now_utc - prev_utc
    return elapsed < timedelta(minutes=cooldown_minutes)


def main() -> int:
    force_run = os.environ.get("FORCE_RUN", "").strip().lower() in ("1", "true", "yes")
    now_utc = datetime.now(timezone.utc)
    now_tw = now_utc.astimezone(TAIPEI_TZ)

    print(f"=== StockMonitor 排程啟動 ({now_tw.strftime('%Y-%m-%d %H:%M:%S')} 台北時間) ===")

    if not force_run and not is_tw_trading_hours(now_tw):
        print("非台股盤中交易時段（週一～週五 09:00–13:35），略過本次檢查。")
        return 0

    bot_token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    default_chat_id = os.environ.get("TELEGRAM_DEFAULT_CHAT_ID", "").strip()
    smtp_host = os.environ.get("SMTP_HOST", "smtp.gmail.com").strip()
    smtp_port = int(os.environ.get("SMTP_PORT", "465").strip() or "465")
    smtp_user = os.environ.get("SMTP_USER", "").strip()
    smtp_password = os.environ.get("SMTP_PASSWORD", "").strip()
    email_default_to = os.environ.get("EMAIL_DEFAULT_TO", "").strip()

    email_enabled = bool(smtp_host and smtp_user and smtp_password)
    print(f"通知通道狀態：Telegram={'啟用' if bot_token else '未設定'} / Email={'啟用' if email_enabled else '未設定'}")

    db = init_firestore()

    # 1. 透過 collectionGroup 一次撈出所有啟用中的規則
    docs = list(db.collection_group("watch_rules").where("enabled", "==", True).stream())
    print(f"共找到 {len(docs)} 筆啟用中的監控規則。")
    if not docs:
        return 0

    # 2. 收集不重複標的與需要讀取的 user profile（避免重複查詢 Firestore）
    symbol_market_map: dict[str, str] = {}
    rules: list[dict[str, Any]] = []
    user_ids: set[str] = set()

    for doc in docs:
        data = doc.to_dict() or {}
        symbol = str(data.get("symbol", "")).strip().upper()
        if not symbol:
            continue
        market = str(data.get("market", "auto")).strip().lower()
        if market not in ("tse", "otc", "auto"):
            market = "auto"

        # 路徑結構：users/{uid}/watch_rules/{ruleId}
        parent_user_ref = doc.reference.parent.parent
        uid = parent_user_ref.id if parent_user_ref else ""
        if uid:
            user_ids.add(uid)

        # 若有多人訂閱同一代號，有任何人指定 auto 則優先保留更精確的 tse/otc
        prev_market = symbol_market_map.get(symbol)
        if prev_market is None or (prev_market == "auto" and market in ("tse", "otc")):
            symbol_market_map[symbol] = market

        rules.append({
            "ref": doc.reference,
            "uid": uid,
            "symbol": symbol,
            "data": data,
        })

    # 3. 讀取各使用者的 telegramChatId 與 email
    user_profiles: dict[str, dict[str, str]] = {}
    for uid in user_ids:
        user_snap = db.collection("users").document(uid).get()
        if user_snap.exists:
            udata = user_snap.to_dict() or {}
            user_profiles[uid] = {
                "telegramChatId": str(udata.get("telegramChatId") or "").strip(),
                "email": str(udata.get("email") or "").strip(),
            }

    # 4. 統一向 TWSE MIS 查詢不重複標的報價
    print(f"正在查詢 {len(symbol_market_map)} 檔不重複標的：{', '.join(sorted(symbol_market_map.keys()))}")
    quotes = fetch_all_quotes(symbol_market_map)
    print(f"成功取得 {len(quotes)} 檔有效報價。")

    # 5. 比對上下限、判斷冷卻時間並寫回 Firestore
    triggered_count = 0
    user_run_summaries: dict[str, dict[str, Any]] = {}
    event_name = os.environ.get("GITHUB_EVENT_NAME", "local").strip() or "local"
    run_id = os.environ.get("GITHUB_RUN_ID", "").strip()
    repo_name = os.environ.get("GITHUB_REPOSITORY", "zhangs1124/StockMonitor").strip()
    run_url = f"https://github.com/{repo_name}/actions/runs/{run_id}" if run_id else ""

    for item in rules:
        symbol = item["symbol"]
        quote = quotes.get(symbol)
        if not quote:
            print(f"[略過] 找不到 {symbol} 的報價。")
            continue

        price: float = quote["price"]
        data = item["data"]
        upper = data.get("upperPrice")
        lower = data.get("lowerPrice")
        cooldown_minutes = int(data.get("cooldownMinutes") or 60)

        direction: str | None = None
        threshold: float | None = None
        if upper is not None and price >= float(upper):
            direction = "upper"
            threshold = float(upper)
        elif lower is not None and price <= float(lower):
            direction = "lower"
            threshold = float(lower)

        update_payload: dict[str, Any] = {
            "lastPrice": price,
            "lastPrevClose": quote.get("prev_close"),
            "lastChange": quote.get("change"),
            "lastChangePct": quote.get("change_pct"),
            "lastCheckedAt": firestore.SERVER_TIMESTAMP,
        }

        status_label = "正常"
        if direction is not None and threshold is not None:
            in_cooldown = is_in_cooldown(
                data.get("lastTriggeredAt"),
                data.get("lastTriggeredDirection"),
                direction,
                cooldown_minutes,
                now_utc,
            )
            if in_cooldown:
                status_label = "冷卻中"
                print(f"[冷卻中] {symbol} 現價 {price:.2f}（{direction}）仍在 {cooldown_minutes} 分鐘冷卻期內。")
            else:
                profile = user_profiles.get(item["uid"], {})
                chat_id = profile.get("telegramChatId") or default_chat_id
                to_email = profile.get("email") or email_default_to
                display_name = str(data.get("name") or quote.get("name") or "").strip()
                label = f"{symbol} {display_name}".strip()
                arrow = "突破上限 🔺" if direction == "upper" else "跌破下限 🔻"
                status_label = "突破上限" if direction == "upper" else "跌破下限"
                suffix = ".TWO" if quote.get("exchange") == "otc" else ".TW"
                detail_url = f"https://tw.stock.yahoo.com/quote/{symbol}{suffix}"
                msg = (
                    f"【台股監控提醒】{arrow}\n"
                    f"標的：{label}\n"
                    f"目前價格：NT$ {price:.2f}\n"
                    f"設定門檻：NT$ {threshold:.2f}\n"
                    f"時間：{now_tw.strftime('%Y-%m-%d %H:%M')} (台北時間)\n"
                    f"詳細報價：{detail_url}\n"
                    f"冷卻提醒：同方向 {cooldown_minutes} 分鐘內不再重複通知"
                )
                tg_sent = False
                if bot_token and chat_id:
                    tg_sent = send_telegram_message(bot_token, chat_id, msg)
                    if tg_sent:
                        print(f"[已推播 TG] {label} 現價 {price:.2f} -> chat_id={chat_id}")

                email_sent = False
                if email_enabled and to_email:
                    subject = f"[StockMonitor] {label} {arrow} NT$ {price:.2f}"
                    email_sent = send_email_message(
                        smtp_host, smtp_port, smtp_user, smtp_password, to_email, subject, msg
                    )
                    if email_sent:
                        print(f"[已寄信] {label} 現價 {price:.2f} -> {to_email}")

                if tg_sent or email_sent:
                    triggered_count += 1
                    update_payload["lastTriggeredAt"] = firestore.SERVER_TIMESTAMP
                    update_payload["lastTriggeredDirection"] = direction
                elif not bot_token and not email_enabled:
                    print(f"[達標待通知] {label} 現價 {price:.2f}（尚未設定 Email 或 Telegram Secrets）")

                # 寫入觸發紀錄 Log（供前端「觸發紀錄」頁面查詢）
                if item["uid"]:
                    db.collection("users").document(item["uid"]).collection("alert_logs").add({
                        "ruleId": item["ref"].id,
                        "symbol": symbol,
                        "name": display_name,
                        "market": quote.get("exchange") or str(data.get("market") or "auto"),
                        "direction": direction,
                        "price": price,
                        "threshold": threshold,
                        "emailSent": email_sent,
                        "telegramSent": tg_sent,
                        "emailTo": to_email if email_sent else None,
                        "triggeredAt": firestore.SERVER_TIMESTAMP,
                    })
        else:
            print(f"[正常] {symbol} 現價 {price:.2f}（區間：{lower} ~ {upper}）")

        if item["uid"]:
            summary = user_run_summaries.setdefault(
                item["uid"], {"checkedCount": 0, "triggeredCount": 0, "details": []}
            )
            summary["checkedCount"] += 1
            if status_label in ("突破上限", "跌破下限"):
                summary["triggeredCount"] += 1
            summary["details"].append({
                "symbol": symbol,
                "name": str(data.get("name") or quote.get("name") or "").strip(),
                "price": price,
                "upper": float(upper) if upper is not None else None,
                "lower": float(lower) if lower is not None else None,
                "status": status_label,
            })

        item["ref"].update(update_payload)

    # 6. 為每位使用者寫入本次 GitHub Actions 排程巡檢紀錄（不論有無達標）
    for uid, summary in user_run_summaries.items():
        db.collection("users").document(uid).collection("run_logs").add({
            "runId": run_id or None,
            "event": event_name,
            "runUrl": run_url or None,
            "checkedCount": summary["checkedCount"],
            "triggeredCount": summary["triggeredCount"],
            "details": summary["details"],
            "executedAt": firestore.SERVER_TIMESTAMP,
        })

    # 7. 寫入全站排程彙總紀錄（供管理員總覽頁面檢視）
    symbol_prices = [
        {"symbol": sym, "name": q.get("name", ""), "price": q.get("price")}
        for sym, q in sorted(quotes.items())
    ]
    db.collection("system_run_logs").add({
        "runId": run_id or None,
        "event": event_name,
        "runUrl": run_url or None,
        "userCount": len(user_ids),
        "ruleCount": len(rules),
        "uniqueSymbols": sorted(symbol_market_map.keys()),
        "quotesFetched": len(quotes),
        "triggeredCount": triggered_count,
        "emailEnabled": email_enabled,
        "telegramEnabled": bool(bot_token),
        "symbolPrices": symbol_prices,
        "executedAt": firestore.SERVER_TIMESTAMP,
    })

    print(f"=== 檢查完成：共觸發推播 {triggered_count} 則 ===")
    return 0


if __name__ == "__main__":
    sys.exit(main())

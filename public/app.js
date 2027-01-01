// StockMonitor 前端主程式（Firebase JS SDK v10.14.1 + 本機 Demo 降級模式）
import { TW_STOCK_LIST } from "./tw-stocks.js?v=1.2.0";

const APP_VERSION = "v1.9.1";
const APP_UPDATED_AT = "2027-01-01 18:19";
const ADMIN_EMAIL = "zhangj1124@gmail.com";

const SYMBOL_REGEX = /^[0-9A-Z]{4,8}$/;
const DEMO_STORAGE_KEY = "stockmonitor_demo_state_v1";
const TWSE_CACHE_KEY = "stockmonitor_twse_quotes_v2";
const TWSE_CACHE_TTL_MS = 60 * 60 * 1000; // 1 小時快取
const TWSE_OPENAPI_URL = "https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL";
const STOCK_MAP = new Map(TW_STOCK_LIST.map((item) => [item.symbol, item]));
let twseQuotesMap = new Map();
let twseFetchPromise = null;

// 顯示版本與更新時間
const versionEl = document.getElementById("app-version-label");
const updatedEl = document.getElementById("app-updated-label");
if (versionEl) versionEl.textContent = APP_VERSION;
if (updatedEl) updatedEl.textContent = APP_UPDATED_AT;

// DOM 參照
const el = {
  loadingView: document.getElementById("loading-view"),
  authView: document.getElementById("auth-view"),
  dashboardView: document.getElementById("dashboard-view"),
  configBanner: document.getElementById("config-banner"),
  topbarUserActions: document.getElementById("topbar-user-actions"),
  userAvatar: document.getElementById("user-avatar"),
  userName: document.getElementById("user-name"),
  telegramDot: document.getElementById("telegram-dot"),
  btnSignOut: document.getElementById("btn-sign-out"),
  btnGoogleSignIn: document.getElementById("btn-google-signin"),
  emailAuthForm: document.getElementById("email-auth-form"),
  authEmail: document.getElementById("auth-email"),
  authPassword: document.getElementById("auth-password"),
  authError: document.getElementById("auth-error"),
  btnEmailSubmit: document.getElementById("btn-email-submit"),
  authSwitchLabel: document.getElementById("auth-switch-label"),
  btnToggleAuthMode: document.getElementById("btn-toggle-auth-mode"),
  kpiTotal: document.getElementById("kpi-total"),
  kpiEnabled: document.getElementById("kpi-enabled"),
  kpiTriggered: document.getElementById("kpi-triggered"),
  kpiTelegramStatus: document.getElementById("kpi-telegram-status"),
  kpiTelegramCard: document.getElementById("kpi-telegram-card"),
  btnOpenTelegram: document.getElementById("btn-open-telegram"),
  btnAddRule: document.getElementById("btn-add-rule"),
  btnEmptyAdd: document.getElementById("btn-empty-add"),
  searchInput: document.getElementById("search-input"),
  autoRefreshSelect: document.getElementById("auto-refresh-select"),
  btnManualRefresh: document.getElementById("btn-manual-refresh"),
  lastRefreshLabel: document.getElementById("last-refresh-label"),
  filterTabs: document.querySelectorAll(".tab-btn[data-filter]"),
  viewTabs: document.querySelectorAll(".view-tab[data-view]"),
  rulesSectionHead: document.getElementById("rules-section-head"),
  rulesPanel: document.getElementById("rules-panel"),
  kpiGrid: document.querySelector(".kpi-grid"),
  logsPanel: document.getElementById("logs-panel"),
  logsCountBadge: document.getElementById("logs-count-badge"),
  runLogsCountBadge: document.getElementById("run-logs-count-badge"),
  runLogsList: document.getElementById("run-logs-list"),
  runLogsEmptyState: document.getElementById("run-logs-empty-state"),
  adminViewTab: document.getElementById("admin-view-tab"),
  adminPanel: document.getElementById("admin-panel"),
  adminKpiRuns: document.getElementById("admin-kpi-runs"),
  adminKpiRules: document.getElementById("admin-kpi-rules"),
  adminKpiAlerts: document.getElementById("admin-kpi-alerts"),
  adminKpiSymbols: document.getElementById("admin-kpi-symbols"),
  adminRunsBadge: document.getElementById("admin-runs-badge"),
  adminRunLogsList: document.getElementById("admin-run-logs-list"),
  adminRunLogsEmpty: document.getElementById("admin-run-logs-empty"),
  adminAlertLogsList: document.getElementById("admin-alert-logs-list"),
  adminAlertLogsEmpty: document.getElementById("admin-alert-logs-empty"),
  logFilterTabs: document.querySelectorAll(".log-tab-btn"),
  logSearchInput: document.getElementById("log-search-input"),
  logsList: document.getElementById("logs-list"),
  logsEmptyState: document.getElementById("logs-empty-state"),
  logsEmptyTitle: document.getElementById("logs-empty-title"),
  logsEmptyDesc: document.getElementById("logs-empty-desc"),
  rulesList: document.getElementById("rules-list"),
  emptyState: document.getElementById("empty-state"),
  emptyTitle: document.getElementById("empty-title"),
  emptyDesc: document.getElementById("empty-desc"),
  // Rule Modal
  ruleModal: document.getElementById("rule-modal"),
  ruleModalTitle: document.getElementById("rule-modal-title"),
  ruleForm: document.getElementById("rule-form"),
  ruleId: document.getElementById("rule-id"),
  ruleSymbol: document.getElementById("rule-symbol"),
  symbolSuggestions: document.getElementById("symbol-suggestions"),
  symbolMatchHint: document.getElementById("symbol-match-hint"),
  symbolPreviewCard: document.getElementById("symbol-preview-card"),
  previewTitle: document.getElementById("preview-title"),
  previewMarket: document.getElementById("preview-market"),
  previewPrice: document.getElementById("preview-price"),
  previewLinks: document.getElementById("preview-links"),
  ruleMarket: document.getElementById("rule-market"),
  ruleName: document.getElementById("rule-name"),
  ruleUpper: document.getElementById("rule-upper"),
  ruleLower: document.getElementById("rule-lower"),
  ruleCooldown: document.getElementById("rule-cooldown"),
  ruleFormError: document.getElementById("rule-form-error"),
  btnCloseRuleModal: document.getElementById("btn-close-rule-modal"),
  btnCancelRule: document.getElementById("btn-cancel-rule"),
  btnSaveRule: document.getElementById("btn-save-rule"),
  // Telegram Modal
  telegramModal: document.getElementById("telegram-modal"),
  telegramForm: document.getElementById("telegram-form"),
  telegramChatId: document.getElementById("telegram-chat-id"),
  telegramFormError: document.getElementById("telegram-form-error"),
  btnCloseTelegramModal: document.getElementById("btn-close-telegram-modal"),
  btnCancelTelegram: document.getElementById("btn-cancel-telegram"),
  btnSaveTelegram: document.getElementById("btn-save-telegram"),
  toastRegion: document.getElementById("toast-region")
};

// 全域狀態
const state = {
  mode: "loading", // "firebase" | "demo"
  isSignUpMode: false,
  user: null,
  profile: { telegramChatId: "", autoRefreshMinutes: 0 },
  autoRefreshTimerId: null,
  rules: [],
  logs: [],
  runLogs: [],
  adminRunLogs: [],
  adminAlertLogs: [],
  adminAllRulesCount: 0,
  adminUniqueSymbolsCount: 0,
  isAdmin: false,
  activeView: "rules", // "rules" | "logs" | "admin"
  filter: "all",
  search: "",
  logFilter: "all",
  logSearch: "",
  unsubscribeRules: null,
  unsubscribeLogs: null,
  unsubscribeRunLogs: null,
  unsubscribeAdmin: [],
  fb: null
};

// 工具函式
function showToast(message, isError = false) {
  const node = document.createElement("div");
  node.className = `toast${isError ? " is-error" : ""}`;
  node.textContent = message;
  el.toastRegion.appendChild(node);
  window.setTimeout(() => {
    node.remove();
  }, 3200);
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatPrice(val) {
  if (val === null || val === undefined || val === "") return "—";
  const num = Number(val);
  if (!Number.isFinite(num)) return "—";
  return `NT$ ${num.toLocaleString("zh-TW", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function toDate(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate();
  if (typeof value === "string" || typeof value === "number") {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function formatTime(value) {
  const d = toDate(value);
  if (!d) return "尚未觸發";
  return d.toLocaleString("zh-TW", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
}

function marketLabel(market) {
  if (market === "tse") return "上市";
  if (market === "otc") return "上櫃";
  return "自動";
}

function isValidConfig(cfg) {
  return (
    cfg &&
    typeof cfg.apiKey === "string" &&
    cfg.apiKey.length > 10 &&
    !cfg.apiKey.includes("YOUR_API_KEY") &&
    typeof cfg.projectId === "string" &&
    !cfg.projectId.includes("YOUR_PROJECT_ID")
  );
}

// 切換畫面
function showView(viewName) {
  el.loadingView.hidden = viewName !== "loading";
  el.authView.hidden = viewName !== "auth";
  el.dashboardView.hidden = viewName !== "dashboard";
  el.topbarUserActions.hidden = viewName !== "dashboard";
}

function updateUserHeader() {
  if (!state.user) return;
  const display = state.user.displayName || state.user.email || "使用者";
  el.userName.textContent = display;
  el.userAvatar.textContent = display.trim().charAt(0).toUpperCase() || "U";
  const hasTelegram = Boolean(state.profile.telegramChatId && state.profile.telegramChatId.trim());
  el.telegramDot.classList.toggle("is-online", hasTelegram);
  el.kpiTelegramStatus.textContent = hasTelegram ? "已設定" : "尚未設定";
}

function formatDateTimeFull(value) {
  const d = toDate(value);
  if (!d) return "—";
  return d.toLocaleString("zh-TW", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
}

function switchActiveView(viewName) {
  if (viewName === "admin" && !state.isAdmin) viewName = "rules";
  state.activeView = viewName;
  el.viewTabs.forEach((btn) => {
    const active = btn.dataset.view === viewName;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", String(active));
  });
  const isRules = viewName === "rules";
  const isLogs = viewName === "logs";
  const isAdminView = viewName === "admin";
  if (el.rulesSectionHead) el.rulesSectionHead.hidden = !isRules;
  if (el.kpiGrid) el.kpiGrid.hidden = !isRules;
  if (el.rulesPanel) el.rulesPanel.hidden = !isRules;
  if (el.logsPanel) el.logsPanel.hidden = !isLogs;
  if (el.adminPanel) el.adminPanel.hidden = !isAdminView;
}

function renderAdminOverview() {
  if (!el.adminPanel) return;
  el.adminKpiRuns.textContent = String(state.adminRunLogs.length);
  el.adminKpiRules.textContent = String(state.adminAllRulesCount);
  el.adminKpiAlerts.textContent = String(state.adminAlertLogs.length);
  el.adminKpiSymbols.textContent = String(state.adminUniqueSymbolsCount);
  el.adminRunsBadge.textContent = `${state.adminRunLogs.length} 次`;

  if (state.adminRunLogs.length === 0) {
    el.adminRunLogsList.innerHTML = "";
    el.adminRunLogsEmpty.hidden = false;
  } else {
    el.adminRunLogsEmpty.hidden = true;
    el.adminRunLogsList.innerHTML = state.adminRunLogs
      .map((run) => {
        const eventLabel = run.event === "schedule" ? "自動排程" : run.event === "workflow_dispatch" ? "手動執行" : (run.event || "排程");
        const eventPillClass = run.event === "schedule" ? "pill-mint" : "pill-lavender";
        const actionLink = run.runUrl
          ? `<a class="link-btn" href="${escapeHtml(run.runUrl)}" target="_blank" rel="noopener noreferrer" style="font-size:0.82rem;">查看 Action ↗</a>`
          : "";
        const priceChips = Array.isArray(run.symbolPrices)
          ? run.symbolPrices
              .map((sp) => `<span class="run-detail-chip">${escapeHtml(sp.symbol)} ${escapeHtml(sp.name || "")} · NT$ ${Number(sp.price || 0).toFixed(2)}</span>`)
              .join("")
          : "";
        return `
          <div class="run-log-item">
            <div class="run-log-top">
              <div class="run-log-meta">
                <span class="log-time">${escapeHtml(formatDateTimeFull(run.executedAt))}</span>
                <span class="pill ${eventPillClass}">${escapeHtml(eventLabel)}</span>
                <span class="pill pill-neutral">${escapeHtml(run.userCount ?? 0)} 位用戶 / ${escapeHtml(run.ruleCount ?? 0)} 條規則</span>
                <span class="pill ${run.triggeredCount > 0 ? "pill-peach" : "pill-neutral"}">觸發 ${escapeHtml(run.triggeredCount ?? 0)} 則</span>
              </div>
              ${actionLink}
            </div>
            <div class="run-log-details">${priceChips}</div>
          </div>
        `;
      })
      .join("");
  }

  if (state.adminAlertLogs.length === 0) {
    el.adminAlertLogsList.innerHTML = "";
    el.adminAlertLogsEmpty.hidden = false;
  } else {
    el.adminAlertLogsEmpty.hidden = true;
    el.adminAlertLogsList.innerHTML = state.adminAlertLogs
      .map((log) => {
        const dirPill =
          log.direction === "upper"
            ? `<span class="pill pill-peach">突破上限 🔺</span>`
            : `<span class="pill pill-rose">跌破下限 🔻</span>`;
        return `
          <div class="run-log-item">
            <div class="run-log-top">
              <div class="run-log-meta">
                <span class="log-time">${escapeHtml(formatDateTimeFull(log.triggeredAt))}</span>
                <span class="rule-symbol">${escapeHtml(log.symbol)}</span>
                ${dirPill}
                <span class="muted-text" style="font-size:0.82rem;">NT$ ${Number(log.price || 0).toFixed(2)} / 門檻 ${Number(log.threshold || 0).toFixed(2)}</span>
              </div>
              <span class="muted-text" style="font-size:0.8rem;">${escapeHtml(log.emailTo || "未寄送 Email")}</span>
            </div>
          </div>
        `;
      })
      .join("");
  }
}

function renderRunLogs() {
  if (el.runLogsCountBadge) el.runLogsCountBadge.textContent = `${state.runLogs.length} 次`;
  if (!el.runLogsList || !el.runLogsEmptyState) return;
  if (state.runLogs.length === 0) {
    el.runLogsList.innerHTML = "";
    el.runLogsEmptyState.hidden = false;
    return;
  }
  el.runLogsEmptyState.hidden = true;
  el.runLogsList.innerHTML = state.runLogs
    .map((run) => {
      const eventLabel = run.event === "schedule" ? "自動排程" : run.event === "workflow_dispatch" ? "手動執行" : (run.event || "排程");
      const eventPillClass = run.event === "schedule" ? "pill-mint" : "pill-lavender";
      const triggeredBadge = run.triggeredCount > 0
        ? `<span class="pill pill-peach">觸發 ${escapeHtml(run.triggeredCount)} 筆</span>`
        : `<span class="pill pill-neutral">皆在區間內</span>`;
      const actionLink = run.runUrl
        ? `<a class="link-btn" href="${escapeHtml(run.runUrl)}" target="_blank" rel="noopener noreferrer" style="font-size:0.82rem;">查看 Action ↗</a>`
        : "";
      const detailsHtml = Array.isArray(run.details)
        ? run.details
            .map((d) => {
              const statusTag = d.status && d.status !== "正常" ? ` [${escapeHtml(d.status)}]` : "";
              return `<span class="run-detail-chip">${escapeHtml(d.symbol)} ${escapeHtml(d.name || "")} · NT$ ${Number(d.price || 0).toFixed(2)}${statusTag}</span>`;
            })
            .join("")
        : "";
      return `
        <div class="run-log-item">
          <div class="run-log-top">
            <div class="run-log-meta">
              <span class="log-time">${escapeHtml(formatDateTimeFull(run.executedAt))}</span>
              <span class="pill ${eventPillClass}">${escapeHtml(eventLabel)}</span>
              ${triggeredBadge}
              <span class="muted-text" style="font-size:0.8rem;">共檢查 ${escapeHtml(run.checkedCount ?? 0)} 檔</span>
            </div>
            ${actionLink}
          </div>
          <div class="run-log-details">${detailsHtml}</div>
        </div>
      `;
    })
    .join("");
}

function renderLogs() {
  if (el.logsCountBadge) el.logsCountBadge.textContent = String(state.logs.length + state.runLogs.length);
  const kw = state.logSearch.trim().toUpperCase();
  const filtered = state.logs.filter((log) => {
    if (state.logFilter === "upper" && log.direction !== "upper") return false;
    if (state.logFilter === "lower" && log.direction !== "lower") return false;
    if (!kw) return true;
    return (
      (log.symbol || "").toUpperCase().includes(kw) ||
      (log.name || "").toUpperCase().includes(kw)
    );
  });

  if (filtered.length === 0) {
    el.logsList.innerHTML = "";
    el.logsEmptyState.hidden = false;
    if (state.logs.length === 0) {
      el.logsEmptyTitle.textContent = "目前還沒有觸發紀錄";
      el.logsEmptyDesc.textContent = "當盤中排程偵測到股價突破上限或跌破下限時，觸發與寄信結果會自動顯示在這裡。";
    } else {
      el.logsEmptyTitle.textContent = "沒有符合條件的紀錄";
      el.logsEmptyDesc.textContent = "試著清除搜尋關鍵字或切換回「全部」頁籤。";
    }
    return;
  }

  el.logsEmptyState.hidden = true;
  el.logsList.innerHTML = filtered
    .map((log) => {
      const dirPill =
        log.direction === "upper"
          ? `<span class="pill pill-peach">突破上限 🔺</span>`
          : `<span class="pill pill-rose">跌破下限 🔻</span>`;

      const channelBadges = [];
      if (log.emailSent) channelBadges.push(`<span class="pill pill-mint" title="${escapeHtml(log.emailTo || "")}">Email 已寄出</span>`);
      if (log.telegramSent) channelBadges.push(`<span class="pill pill-lavender">TG 已推播</span>`);
      if (channelBadges.length === 0) channelBadges.push(`<span class="pill pill-neutral">已記錄（未寄送）</span>`);

      return `
        <div class="log-row">
          <div class="log-time">${escapeHtml(formatDateTimeFull(log.triggeredAt))}</div>
          <div class="rule-symbol-wrap">
            <a class="rule-symbol rule-symbol-link" href="${escapeHtml(getYahooQuoteUrl(log.symbol, log.market))}" target="_blank" rel="noopener noreferrer">${escapeHtml(log.symbol)} ↗</a>
            <span class="rule-name">${escapeHtml(log.name || "")}</span>
          </div>
          <div>${dirPill}</div>
          <div class="price-cell">
            <span class="price-label-mobile">當時價格</span>
            <span class="price-val">${formatPrice(log.price)}</span>
          </div>
          <div class="price-cell">
            <span class="price-label-mobile">設定門檻</span>
            <span class="price-val">${formatPrice(log.threshold)}</span>
          </div>
          <div class="log-channels">${channelBadges.join("")}</div>
        </div>
      `;
    })
    .join("");
}

function renderKPIs() {
  const total = state.rules.length;
  const enabled = state.rules.filter((r) => r.enabled).length;
  const triggered = state.rules.filter((r) => Boolean(r.lastTriggeredAt)).length;
  el.kpiTotal.textContent = String(total);
  el.kpiEnabled.textContent = String(enabled);
  el.kpiTriggered.textContent = String(triggered);
  updateUserHeader();
}

function getFilteredRules() {
  const kw = state.search.trim().toUpperCase();
  return state.rules.filter((rule) => {
    if (state.filter === "enabled" && !rule.enabled) return false;
    if (state.filter === "paused" && rule.enabled) return false;
    if (!kw) return true;
    const matchSymbol = (rule.symbol || "").toUpperCase().includes(kw);
    const matchName = (rule.name || "").toUpperCase().includes(kw);
    return matchSymbol || matchName;
  });
}

function formatQuoteChangeBadge(change, changePct) {
  if (change === null || change === undefined || !Number.isFinite(Number(change))) {
    return `<span class="quote-change is-flat">—</span>`;
  }
  const c = Number(change);
  const pct = changePct !== null && changePct !== undefined && Number.isFinite(Number(changePct))
    ? Number(changePct)
    : null;
  const sign = c > 0 ? "+" : "";
  const arrow = c > 0 ? "▲" : c < 0 ? "▼" : "—";
  const cls = c > 0 ? "is-up" : c < 0 ? "is-down" : "is-flat";
  const pctText = pct !== null ? ` (${sign}${pct.toFixed(2)}%)` : "";
  return `<span class="quote-change ${cls}">${arrow} ${sign}${c.toFixed(2)}${pctText}</span>`;
}

function resolveRuleQuote(rule) {
  const sym = (rule.symbol || "").toUpperCase();
  const twse = twseQuotesMap.get(sym);
  if (rule.lastPrice !== null && rule.lastPrice !== undefined) {
    let chg = rule.lastChange;
    let pct = rule.lastChangePct;
    if ((chg === null || chg === undefined) && twse && twse.chg !== null) {
      chg = twse.chg;
      pct = twse.pct;
    }
    return { price: Number(rule.lastPrice), change: chg, changePct: pct, source: "排程" };
  }
  if (twse) {
    return { price: twse.p, change: twse.chg ?? null, changePct: twse.pct ?? null, source: formatTwseDate(twse.d) || "收盤" };
  }
  return { price: null, change: null, changePct: null, source: "" };
}

function renderRules() {
  renderKPIs();
  const filtered = getFilteredRules();

  if (filtered.length === 0) {
    el.rulesList.innerHTML = "";
    el.emptyState.hidden = false;
    if (state.rules.length === 0) {
      el.emptyTitle.textContent = "還沒有監控任何股票";
      el.emptyDesc.textContent = "點擊右上方「新增標的」，輸入 0050、0056 或 2330 等代號與目標價格即可開始。";
      el.btnEmptyAdd.hidden = false;
    } else {
      el.emptyTitle.textContent = "沒有符合條件的標的";
      el.emptyDesc.textContent = "試著清除搜尋關鍵字，或切換到「全部」篩選頁籤。";
      el.btnEmptyAdd.hidden = true;
    }
    return;
  }

  el.emptyState.hidden = true;
  el.rulesList.innerHTML = filtered
    .map((rule) => {
      const upperClass = rule.upperPrice !== null && rule.upperPrice !== undefined ? "" : "is-empty";
      const lowerClass = rule.lowerPrice !== null && rule.lowerPrice !== undefined ? "" : "is-empty";

      let statusPill = `<span class="pill pill-mint">監控中</span>`;
      if (!rule.enabled) {
        statusPill = `<span class="pill pill-neutral">已暫停</span>`;
      } else if (rule.lastTriggeredDirection === "upper") {
        statusPill = `<span class="pill pill-peach">觸及上限</span>`;
      } else if (rule.lastTriggeredDirection === "lower") {
        statusPill = `<span class="pill pill-rose">觸及下限</span>`;
      }

      const quote = resolveRuleQuote(rule);
      const quoteHtml =
        quote.price !== null
          ? `
            <span class="quote-price">${formatPrice(quote.price)}</span>
            ${formatQuoteChangeBadge(quote.change, quote.changePct)}
          `
          : `<span class="price-val is-empty">尚未抓取</span>`;

      return `
        <div class="rule-row ${rule.enabled ? "" : "is-paused"}" data-id="${escapeHtml(rule.id)}">
          <div class="rule-symbol-wrap">
            <div class="rule-symbol-line">
              <a class="rule-symbol rule-symbol-link" href="${escapeHtml(getYahooQuoteUrl(rule.symbol, rule.market))}" target="_blank" rel="noopener noreferrer" title="點擊查看 ${escapeHtml(rule.symbol)} 詳細報價">${escapeHtml(rule.symbol)} ↗</a>
              ${statusPill}
            </div>
            <span class="rule-name">${escapeHtml(rule.name || "台股 / ETF 監控規則")}</span>
          </div>

          <div class="quote-cell">
            <span class="price-label-mobile">現價 / 漲跌</span>
            ${quoteHtml}
          </div>

          <div class="price-cell">
            <span class="price-label-mobile">目標上限</span>
            <span class="price-val ${upperClass}">${formatPrice(rule.upperPrice)}</span>
          </div>

          <div class="price-cell">
            <span class="price-label-mobile">目標下限</span>
            <span class="price-val ${lowerClass}">${formatPrice(rule.lowerPrice)}</span>
          </div>

          <div class="meta-cell">
            <span class="pill pill-lavender">${escapeHtml(marketLabel(rule.market))}</span>
            <span>冷卻 ${escapeHtml(rule.cooldownMinutes ?? 60)} 分</span>
            <span class="status-sub" style="width:100%;">檢查：${escapeHtml(rule.lastCheckedAt ? formatTime(rule.lastCheckedAt) : "尚未檢查")}</span>
            <span class="status-sub" style="width:100%;">觸發：${escapeHtml(formatTime(rule.lastTriggeredAt))}</span>
          </div>

          <div class="actions-cell">
            <label class="toggle" title="${rule.enabled ? "點擊暫停監控" : "點擊啟用監控"}">
              <input
                type="checkbox"
                class="toggle-input"
                data-action="toggle"
                data-id="${escapeHtml(rule.id)}"
                ${rule.enabled ? "checked" : ""}
              />
              <span class="toggle-track"></span>
            </label>
            <button type="button" class="btn btn-ghost btn-sm" data-action="edit" data-id="${escapeHtml(rule.id)}">編輯</button>
            <button type="button" class="btn btn-danger-ghost btn-sm" data-action="delete" data-id="${escapeHtml(rule.id)}">刪除</button>
          </div>
        </div>
      `;
    })
    .join("");
}

// =========================================================================
// 本機 Demo 模式（未建立 firebase-config.js 時使用）
// =========================================================================
function loadDemoState() {
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // 忽略 JSON 解析錯誤
  }
  return {
    telegramChatId: "",
    rules: [
      {
        id: "demo-0050",
        symbol: "0050",
        name: "元大台灣50",
        market: "tse",
        upperPrice: 205,
        lowerPrice: 185,
        enabled: true,
        cooldownMinutes: 60,
        lastPrice: 196.3,
        lastTriggeredAt: null,
        lastTriggeredDirection: null,
        updatedAt: Date.now()
      },
      {
        id: "demo-0056",
        symbol: "0056",
        name: "元大高股息",
        market: "tse",
        upperPrice: 40,
        lowerPrice: 35.5,
        enabled: true,
        cooldownMinutes: 120,
        lastPrice: 37.85,
        lastTriggeredAt: Date.now() - 3600 * 1000 * 5,
        lastTriggeredDirection: "upper",
        updatedAt: Date.now() - 10000
      }
    ]
  };
}

function saveDemoState() {
  window.localStorage.setItem(
    DEMO_STORAGE_KEY,
    JSON.stringify({
      telegramChatId: state.profile.telegramChatId || "",
      rules: state.rules
    })
  );
}

function enterDemoDashboard(displayName = "示範帳號") {
  const demo = loadDemoState();
  state.user = { uid: "demo-user", displayName, email: "demo@local.preview" };
  state.profile = { telegramChatId: demo.telegramChatId || "" };
  state.rules = demo.rules || [];
  state.logs = [
    {
      id: "demo-log-1",
      symbol: "0056",
      name: "元大高股息",
      market: "tse",
      direction: "upper",
      price: 40.15,
      threshold: 40,
      emailSent: true,
      telegramSent: false,
      emailTo: "demo@local.preview",
      triggeredAt: Date.now() - 3600 * 1000 * 5
    },
    {
      id: "demo-log-2",
      symbol: "0050",
      name: "元大台灣50",
      market: "tse",
      direction: "lower",
      price: 184.5,
      threshold: 185,
      emailSent: true,
      telegramSent: false,
      emailTo: "demo@local.preview",
      triggeredAt: Date.now() - 3600 * 1000 * 28
    }
  ];
  showView("dashboard");
  switchActiveView("rules");
  renderRules();
  renderLogs();
  updateLastRefreshLabel();
}

// =========================================================================
// 初始化：偵測 Firebase 設定
// =========================================================================
async function bootstrap() {
  let firebaseConfig = null;
  try {
    const mod = await import("./firebase-config.js");
    firebaseConfig = mod.firebaseConfig;
  } catch {
    firebaseConfig = null;
  }

  if (!isValidConfig(firebaseConfig)) {
    state.mode = "demo";
    el.configBanner.hidden = false;
    enterDemoDashboard("示範使用者");
    return;
  }

  // 載入 Firebase JS SDK v10.14.1
  state.mode = "firebase";
  const [appMod, authMod, dbMod] = await Promise.all([
    import("https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js"),
    import("https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js"),
    import("https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js")
  ]);

  const app = appMod.initializeApp(firebaseConfig);
  const auth = authMod.getAuth(app);
  const db = dbMod.getFirestore(app);
  const googleProvider = new authMod.GoogleAuthProvider();

  state.fb = { auth, db, googleProvider, authMod, dbMod };

  authMod.onAuthStateChanged(auth, async (user) => {
    if (state.unsubscribeRules) {
      state.unsubscribeRules();
      state.unsubscribeRules = null;
    }
    if (state.unsubscribeLogs) {
      state.unsubscribeLogs();
      state.unsubscribeLogs = null;
    }
    if (state.unsubscribeRunLogs) {
      state.unsubscribeRunLogs();
      state.unsubscribeRunLogs = null;
    }
    if (Array.isArray(state.unsubscribeAdmin) && state.unsubscribeAdmin.length > 0) {
      state.unsubscribeAdmin.forEach((u) => u());
      state.unsubscribeAdmin = [];
    }

    if (!user) {
      state.user = null;
      state.isAdmin = false;
      if (el.adminViewTab) el.adminViewTab.hidden = true;
      state.rules = [];
      state.logs = [];
      state.runLogs = [];
      state.adminRunLogs = [];
      state.adminAlertLogs = [];
      state.profile = { telegramChatId: "" };
      showView("auth");
      return;
    }

    state.user = user;
    state.isAdmin = Boolean(user.email === ADMIN_EMAIL && user.emailVerified);
    if (el.adminViewTab) el.adminViewTab.hidden = !state.isAdmin;
    showView("dashboard");
    switchActiveView(state.activeView);
    await loadUserProfile(user);
    subscribeRules(user.uid);
    subscribeLogs(user.uid);
    subscribeRunLogs(user.uid);
    if (state.isAdmin) subscribeAdminData();
    loadTwseReferenceQuotes().then(() => {
      renderRules();
      updateLastRefreshLabel();
    });
  });
}

async function loadUserProfile(user) {
  if (state.mode !== "firebase") return;
  const { db, dbMod } = state.fb;
  const ref = dbMod.doc(db, "users", user.uid);
  try {
    const snap = await dbMod.getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      const mins = [0, 1, 5, 15, 30].includes(Number(data.autoRefreshMinutes)) ? Number(data.autoRefreshMinutes) : 0;
      state.profile = { telegramChatId: data.telegramChatId || "", autoRefreshMinutes: mins };
    } else {
      state.profile = { telegramChatId: "", autoRefreshMinutes: 0 };
      await dbMod.setDoc(ref, {
        displayName: user.displayName || null,
        email: user.email || null,
        telegramChatId: null,
        autoRefreshMinutes: 0,
        updatedAt: dbMod.serverTimestamp()
      });
    }
  } catch (err) {
    console.error("讀取使用者設定失敗：", err);
  }
  if (el.autoRefreshSelect) el.autoRefreshSelect.value = String(state.profile.autoRefreshMinutes || 0);
  applyAutoRefreshTimer();
  updateUserHeader();
}

function subscribeRules(uid) {
  const { db, dbMod } = state.fb;
  const q = dbMod.query(
    dbMod.collection(db, "users", uid, "watch_rules"),
    dbMod.orderBy("updatedAt", "desc")
  );
  state.unsubscribeRules = dbMod.onSnapshot(
    q,
    (snapshot) => {
      state.rules = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderRules();
    },
    (err) => {
      console.error("監聽清單失敗：", err);
      showToast("讀取監控清單失敗，請確認 Firestore Rules 與網路狀態", true);
    }
  );
}

// =========================================================================
// Auth 事件
// =========================================================================
el.btnToggleAuthMode.addEventListener("click", () => {
  state.isSignUpMode = !state.isSignUpMode;
  el.btnEmailSubmit.textContent = state.isSignUpMode ? "建立帳號" : "登入帳號";
  el.authSwitchLabel.textContent = state.isSignUpMode ? "已經有帳號了？" : "還沒有帳號？";
  el.btnToggleAuthMode.textContent = state.isSignUpMode ? "返回登入" : "立即註冊";
  el.authError.hidden = true;
});

el.btnGoogleSignIn.addEventListener("click", async () => {
  el.authError.hidden = true;
  if (state.mode === "demo") {
    enterDemoDashboard("示範使用者");
    return;
  }
  const { auth, googleProvider, authMod } = state.fb;
  try {
    await authMod.signInWithPopup(auth, googleProvider);
  } catch (err) {
    console.error(err);
    el.authError.textContent =
      err.code === "auth/unauthorized-domain"
        ? "此網域尚未加入 Firebase Auth 的 Authorized domains 白名單。"
        : "Google 登入失敗，請稍後再試。";
    el.authError.hidden = false;
  }
});

el.emailAuthForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  el.authError.hidden = true;
  const email = el.authEmail.value.trim();
  const password = el.authPassword.value;
  if (!email || password.length < 6) {
    el.authError.textContent = "請輸入有效 Email 與至少 6 碼密碼。";
    el.authError.hidden = false;
    return;
  }
  if (state.mode === "demo") {
    enterDemoDashboard(email.split("@")[0]);
    return;
  }
  const { auth, authMod } = state.fb;
  el.btnEmailSubmit.disabled = true;
  try {
    if (state.isSignUpMode) {
      await authMod.createUserWithEmailAndPassword(auth, email, password);
      showToast("註冊成功，已自動登入！");
    } else {
      await authMod.signInWithEmailAndPassword(auth, email, password);
    }
  } catch (err) {
    console.error(err);
    el.authError.textContent = "登入或註冊失敗，請確認帳號密碼是否正確。";
    el.authError.hidden = false;
  } finally {
    el.btnEmailSubmit.disabled = false;
  }
});

el.btnSignOut.addEventListener("click", async () => {
  if (state.mode === "demo") {
    showToast("目前為示範模式，已重置檢視畫面");
    showView("auth");
    return;
  }
  await state.fb.authMod.signOut(state.fb.auth);
});

function subscribeLogs(uid) {
  const { db, dbMod } = state.fb;
  const q = dbMod.query(
    dbMod.collection(db, "users", uid, "alert_logs"),
    dbMod.orderBy("triggeredAt", "desc"),
    dbMod.limit(100)
  );
  state.unsubscribeLogs = dbMod.onSnapshot(
    q,
    (snapshot) => {
      state.logs = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderLogs();
    },
    (err) => {
      console.error("讀取觸發紀錄失敗：", err);
    }
  );
}

function subscribeRunLogs(uid) {
  const { db, dbMod } = state.fb;
  const q = dbMod.query(
    dbMod.collection(db, "users", uid, "run_logs"),
    dbMod.orderBy("executedAt", "desc"),
    dbMod.limit(30)
  );
  state.unsubscribeRunLogs = dbMod.onSnapshot(
    q,
    (snapshot) => {
      state.runLogs = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderRunLogs();
      renderLogs();
    },
    (err) => {
      console.error("讀取排程執行紀錄失敗：", err);
    }
  );
}

function subscribeAdminData() {
  const { db, dbMod } = state.fb;
  const unsub1 = dbMod.onSnapshot(
    dbMod.query(dbMod.collection(db, "system_run_logs"), dbMod.orderBy("executedAt", "desc"), dbMod.limit(30)),
    (snap) => {
      state.adminRunLogs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderAdminOverview();
    },
    (err) => console.error("管理員讀取 system_run_logs 失敗：", err)
  );
  const unsub2 = dbMod.onSnapshot(
    dbMod.query(dbMod.collectionGroup(db, "alert_logs"), dbMod.orderBy("triggeredAt", "desc"), dbMod.limit(50)),
    (snap) => {
      state.adminAlertLogs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderAdminOverview();
    },
    (err) => console.error("管理員讀取跨帳號 alert_logs 失敗：", err)
  );
  const unsub3 = dbMod.onSnapshot(
    dbMod.query(dbMod.collectionGroup(db, "watch_rules"), dbMod.where("enabled", "==", true)),
    (snap) => {
      state.adminAllRulesCount = snap.size;
      const symSet = new Set();
      snap.docs.forEach((d) => {
        const s = (d.data().symbol || "").toUpperCase();
        if (s) symSet.add(s);
      });
      state.adminUniqueSymbolsCount = symSet.size;
      renderAdminOverview();
    },
    (err) => console.error("管理員統計全站規則失敗：", err)
  );
  state.unsubscribeAdmin = [unsub1, unsub2, unsub3];
}

// =========================================================================
// 主頁面切換、篩選與搜尋
// =========================================================================
el.viewTabs.forEach((btn) => {
  btn.addEventListener("click", () => switchActiveView(btn.dataset.view));
});

el.logFilterTabs.forEach((btn) => {
  btn.addEventListener("click", () => {
    state.logFilter = btn.dataset.logFilter;
    el.logFilterTabs.forEach((b) => {
      const active = b === btn;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-selected", String(active));
    });
    renderLogs();
  });
});

el.logSearchInput.addEventListener("input", () => {
  state.logSearch = el.logSearchInput.value;
  renderLogs();
});
el.filterTabs.forEach((btn) => {
  btn.addEventListener("click", () => {
    state.filter = btn.dataset.filter;
    el.filterTabs.forEach((b) => {
      const active = b === btn;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-selected", String(active));
    });
    renderRules();
  });
});

el.searchInput.addEventListener("input", () => {
  state.search = el.searchInput.value;
  renderRules();
});

// =========================================================================
// 台股 / ETF 智慧搜尋下拉選單與即時辨識
// =========================================================================
let activeSuggestionIndex = -1;
let currentSuggestions = [];

function hideSuggestions() {
  el.symbolSuggestions.hidden = true;
  el.ruleSymbol.setAttribute("aria-expanded", "false");
  activeSuggestionIndex = -1;
}

function updateSymbolHint(rawValue) {
  const cleaned = rawValue.trim().toUpperCase();
  el.symbolMatchHint.classList.remove("is-matched", "is-unknown");

  if (!cleaned) {
    el.symbolMatchHint.textContent = "支援代號或中文關鍵字搜尋，選取後自動帶入名稱與市場別";
    return;
  }

  const exact = STOCK_MAP.get(cleaned);
  if (exact) {
    el.symbolMatchHint.textContent = `✓ 已辨識：${exact.symbol} ${exact.name}（${marketLabel(exact.market)}）`;
    el.symbolMatchHint.classList.add("is-matched");
    return;
  }

  if (SYMBOL_REGEX.test(cleaned)) {
    el.symbolMatchHint.textContent = `⚠ ${cleaned} 不在常見清單內；仍可儲存，盤中排程會自動查詢`;
    el.symbolMatchHint.classList.add("is-unknown");
    return;
  }

  el.symbolMatchHint.textContent = "請從下拉清單選擇標的，或輸入 4～8 碼英數字代號";
}

function getYahooQuoteUrl(symbol, market) {
  const sym = String(symbol || "").trim().toUpperCase();
  const suffix = market === "otc" ? ".TWO" : ".TW";
  return `https://tw.stock.yahoo.com/quote/${encodeURIComponent(sym + suffix)}`;
}

function getStockDetailLinks(symbol, market) {
  const sym = String(symbol || "").trim().toUpperCase();
  return [
    { label: "Yahoo 股市", url: getYahooQuoteUrl(sym, market) },
    { label: "Goodinfo!", url: `https://goodinfo.tw/tw/StockDetail.asp?STOCK_ID=${encodeURIComponent(sym)}` },
    { label: "玩股網", url: `https://www.wantgoo.com/stock/${encodeURIComponent(sym)}` }
  ];
}

function updateLastRefreshLabel() {
  if (!el.lastRefreshLabel) return;
  const nowStr = new Date().toLocaleTimeString("zh-TW", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  });
  el.lastRefreshLabel.textContent = `整理 ${nowStr}`;
}

function applyAutoRefreshTimer() {
  if (state.autoRefreshTimerId) {
    window.clearInterval(state.autoRefreshTimerId);
    state.autoRefreshTimerId = null;
  }
  const mins = Number(state.profile.autoRefreshMinutes || 0);
  if (mins > 0) {
    state.autoRefreshTimerId = window.setInterval(() => {
      refreshQuotesNow(true, false);
    }, mins * 60 * 1000);
  }
}

async function refreshQuotesNow(force = false, showNotify = true) {
  if (el.btnManualRefresh) el.btnManualRefresh.disabled = true;
  try {
    if (force) {
      twseQuotesMap.clear();
      try {
        window.localStorage.removeItem(TWSE_CACHE_KEY);
      } catch {
        // 忽略清除快取錯誤
      }
    }
    await loadTwseReferenceQuotes();
    renderRules();
    updateLastRefreshLabel();
    if (showNotify) showToast("已重新整理最新參考價");
  } finally {
    if (el.btnManualRefresh) el.btnManualRefresh.disabled = false;
  }
}

if (el.autoRefreshSelect) {
  el.autoRefreshSelect.addEventListener("change", async () => {
    const mins = Number(el.autoRefreshSelect.value);
    state.profile.autoRefreshMinutes = [0, 1, 5, 15, 30].includes(mins) ? mins : 0;
    applyAutoRefreshTimer();
    const labelText = state.profile.autoRefreshMinutes > 0
      ? `已設定每 ${state.profile.autoRefreshMinutes} 分鐘自動整理`
      : "已關閉網頁自動整理";

    if (state.mode === "demo") {
      saveDemoState();
      showToast(labelText);
      return;
    }
    try {
      const { db, dbMod } = state.fb;
      await dbMod.setDoc(
        dbMod.doc(db, "users", state.user.uid),
        {
          autoRefreshMinutes: state.profile.autoRefreshMinutes,
          updatedAt: dbMod.serverTimestamp()
        },
        { merge: true }
      );
      showToast(labelText);
    } catch (err) {
      console.error("儲存自動整理設定失敗：", err);
      showToast("儲存自動整理設定失敗", true);
    }
  });
}

if (el.btnManualRefresh) {
  el.btnManualRefresh.addEventListener("click", () => {
    refreshQuotesNow(true, true);
  });
}

// 載入 TWSE 官方 OpenAPI 最新收盤價（支援 CORS *，快取 1 小時）
async function loadTwseReferenceQuotes() {
  if (twseQuotesMap.size > 0) return twseQuotesMap;
  if (twseFetchPromise) return twseFetchPromise;

  // 先嘗試從 localStorage 讀快取
  try {
    const cachedRaw = window.localStorage.getItem(TWSE_CACHE_KEY);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw);
      if (Date.now() - cached.savedAt < TWSE_CACHE_TTL_MS && Array.isArray(cached.items)) {
        twseQuotesMap = new Map(cached.items.map((x) => [x.c, x]));
        return twseQuotesMap;
      }
    }
  } catch {
    // 忽略快取讀取錯誤
  }

  twseFetchPromise = (async () => {
    try {
      const resp = await fetch(TWSE_OPENAPI_URL, { cache: "default" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const rows = await resp.json();
      const compact = [];
      for (const row of rows) {
        const code = String(row.Code || "").trim().toUpperCase();
        const closeNum = Number(String(row.ClosingPrice || "").replace(/,/g, ""));
        if (!code || !Number.isFinite(closeNum) || closeNum <= 0) continue;
        const rawChange = String(row.Change || "").replace(/,/g, "").trim();
        const chgNum = rawChange !== "" && rawChange !== "--" ? Number(rawChange) : null;
        const validChg = chgNum !== null && Number.isFinite(chgNum) ? chgNum : null;
        const prevClose = validChg !== null ? closeNum - validChg : null;
        const pct = validChg !== null && prevClose && prevClose > 0
          ? Number(((validChg / prevClose) * 100).toFixed(2))
          : null;
        const entry = {
          c: code,
          n: String(row.Name || "").trim(),
          p: closeNum,
          chg: validChg,
          pct,
          d: String(row.Date || "").trim()
        };
        compact.push(entry);
        twseQuotesMap.set(code, entry);
      }
      try {
        window.localStorage.setItem(TWSE_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), items: compact }));
      } catch {
        // localStorage 空間不足時忽略
      }
    } catch (err) {
      console.warn("載入 TWSE 參考價格失敗：", err);
    } finally {
      twseFetchPromise = null;
    }
    return twseQuotesMap;
  })();

  return twseFetchPromise;
}

function formatTwseDate(yyyymmdd) {
  if (!yyyymmdd || yyyymmdd.length < 7) return "";
  // TWSE OpenAPI 回傳民國年 1160101 或西元年 20270101
  if (yyyymmdd.length === 7) {
    return `${Number(yyyymmdd.slice(0, 3)) + 1911}/${yyyymmdd.slice(3, 5)}/${yyyymmdd.slice(5, 7)}`;
  }
  if (yyyymmdd.length === 8) {
    return `${yyyymmdd.slice(0, 4)}/${yyyymmdd.slice(4, 6)}/${yyyymmdd.slice(6, 8)}`;
  }
  return yyyymmdd;
}

function renderSymbolPreview(symbol, name, market) {
  const sym = String(symbol || "").trim().toUpperCase();
  if (!SYMBOL_REGEX.test(sym)) {
    el.symbolPreviewCard.hidden = true;
    return;
  }

  const known = STOCK_MAP.get(sym);
  const twse = twseQuotesMap.get(sym);
  const resolvedMarket = market && market !== "auto" ? market : known?.market || (twse ? "tse" : "tse");
  const resolvedName = (name || known?.name || twse?.n || "").trim();

  el.previewTitle.textContent = resolvedName ? `${sym} ${resolvedName}` : sym;
  el.previewMarket.textContent = marketLabel(resolvedMarket);

  // 1. 優先顯示使用者清單中排程已抓到的最新盤中價格
  const existingRule = state.rules.find((r) => (r.symbol || "").toUpperCase() === sym && r.lastPrice != null);
  if (existingRule) {
    el.previewPrice.textContent = `${formatPrice(existingRule.lastPrice)}（排程價）`;
  } else if (twse) {
    const dt = formatTwseDate(twse.d);
    el.previewPrice.textContent = dt ? `${formatPrice(twse.p)}（${dt} 收盤）` : `${formatPrice(twse.p)}（最新收盤）`;
  } else if (twseQuotesMap.size === 0 && resolvedMarket !== "otc") {
    el.previewPrice.textContent = "載入官方參考價中…";
    loadTwseReferenceQuotes().then(() => {
      if (el.ruleSymbol.value.trim().toUpperCase() === sym) {
        renderSymbolPreview(sym, el.ruleName.value, el.ruleMarket.value);
      }
    });
  } else {
    el.previewPrice.textContent = resolvedMarket === "otc" ? "上櫃標的，點下方連結看即時價" : "盤中排程抓取（點下方連結看即時價）";
  }

  const links = getStockDetailLinks(sym, resolvedMarket);
  el.previewLinks.innerHTML = links
    .map(
      (link) => `
      <a class="preview-link-pill" href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer">
        ${escapeHtml(link.label)} ↗
      </a>
    `
    )
    .join("");
  el.symbolPreviewCard.hidden = false;
}

function selectStockSuggestion(item) {
  el.ruleSymbol.value = item.symbol;
  el.ruleName.value = item.name;
  el.ruleMarket.value = item.market;
  updateSymbolHint(item.symbol);
  renderSymbolPreview(item.symbol, item.name, item.market);
  hideSuggestions();
  el.ruleUpper.focus();
}

function renderSuggestions(queryText) {
  const kw = queryText.trim().toUpperCase();
  if (!kw) {
    // 欄位空白時顯示熱門標的方便點選
    currentSuggestions = TW_STOCK_LIST.slice(0, 8);
  } else {
    currentSuggestions = TW_STOCK_LIST.filter(
      (item) => item.symbol.includes(kw) || item.name.toUpperCase().includes(kw)
    ).slice(0, 10);
  }

  if (currentSuggestions.length === 0) {
    hideSuggestions();
    return;
  }

  activeSuggestionIndex = -1;
  el.symbolSuggestions.innerHTML = currentSuggestions
    .map(
      (item, idx) => `
      <li class="suggestion-item" role="option" data-index="${idx}" aria-selected="false">
        <span class="suggestion-left">
          <span class="suggestion-code">${escapeHtml(item.symbol)}</span>
          <span class="suggestion-name">${escapeHtml(item.name)}</span>
        </span>
        <span class="pill ${item.market === "otc" ? "pill-peach" : "pill-lavender"}">${escapeHtml(marketLabel(item.market))}</span>
      </li>
    `
    )
    .join("");
  el.symbolSuggestions.hidden = false;
  el.ruleSymbol.setAttribute("aria-expanded", "true");
}

function updateActiveSuggestion() {
  const items = el.symbolSuggestions.querySelectorAll(".suggestion-item");
  items.forEach((node, idx) => {
    const active = idx === activeSuggestionIndex;
    node.classList.toggle("is-active", active);
    node.setAttribute("aria-selected", String(active));
    if (active) node.scrollIntoView({ block: "nearest" });
  });
}

el.ruleSymbol.addEventListener("focus", () => {
  renderSuggestions(el.ruleSymbol.value);
});

el.ruleSymbol.addEventListener("input", () => {
  const val = el.ruleSymbol.value;
  updateSymbolHint(val);
  renderSuggestions(val);

  // 若輸入的剛好是完整代號，順手帶出名稱與市場別
  const exact = STOCK_MAP.get(val.trim().toUpperCase());
  if (exact) {
    if (!el.ruleName.value.trim()) el.ruleName.value = exact.name;
    if (el.ruleMarket.value === "auto") el.ruleMarket.value = exact.market;
  }
  renderSymbolPreview(val, el.ruleName.value, el.ruleMarket.value);
});

el.ruleMarket.addEventListener("change", () => {
  renderSymbolPreview(el.ruleSymbol.value, el.ruleName.value, el.ruleMarket.value);
});

el.ruleSymbol.addEventListener("keydown", (e) => {
  if (el.symbolSuggestions.hidden || currentSuggestions.length === 0) return;
  if (e.key === "ArrowDown") {
    e.preventDefault();
    activeSuggestionIndex = (activeSuggestionIndex + 1) % currentSuggestions.length;
    updateActiveSuggestion();
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    activeSuggestionIndex =
      activeSuggestionIndex <= 0 ? currentSuggestions.length - 1 : activeSuggestionIndex - 1;
    updateActiveSuggestion();
  } else if (e.key === "Enter" && activeSuggestionIndex >= 0) {
    e.preventDefault();
    selectStockSuggestion(currentSuggestions[activeSuggestionIndex]);
  } else if (e.key === "Escape") {
    hideSuggestions();
  }
});

el.symbolSuggestions.addEventListener("mousedown", (e) => {
  const li = e.target.closest(".suggestion-item");
  if (!li) return;
  e.preventDefault();
  const idx = Number(li.dataset.index);
  if (currentSuggestions[idx]) selectStockSuggestion(currentSuggestions[idx]);
});

document.addEventListener("click", (e) => {
  if (!e.target.closest(".autocomplete-field")) hideSuggestions();
});

// =========================================================================
// 新增 / 編輯監控標的 Modal
// =========================================================================
function openRuleModal(rule = null) {
  el.ruleFormError.hidden = true;
  hideSuggestions();
  // 背景預抓 TWSE 官方最新收盤參考價
  loadTwseReferenceQuotes();
  if (rule) {
    el.ruleModalTitle.textContent = `編輯 ${rule.symbol}`;
    el.ruleId.value = rule.id;
    el.ruleSymbol.value = rule.symbol || "";
    el.ruleSymbol.disabled = false;
    el.ruleMarket.value = rule.market || "auto";
    el.ruleName.value = rule.name || "";
    el.ruleUpper.value = rule.upperPrice ?? "";
    el.ruleLower.value = rule.lowerPrice ?? "";
    el.ruleCooldown.value = rule.cooldownMinutes ?? 60;
    updateSymbolHint(rule.symbol || "");
    renderSymbolPreview(rule.symbol || "", rule.name || "", rule.market || "auto");
  } else {
    el.ruleModalTitle.textContent = "新增監控標的";
    el.ruleForm.reset();
    el.ruleId.value = "";
    el.ruleMarket.value = "auto";
    el.ruleCooldown.value = 60;
    updateSymbolHint("");
    el.symbolPreviewCard.hidden = true;
  }
  el.ruleModal.hidden = false;
  el.ruleSymbol.focus();
}

function closeRuleModal() {
  hideSuggestions();
  el.ruleModal.hidden = true;
}

el.btnAddRule.addEventListener("click", () => openRuleModal());
el.btnEmptyAdd.addEventListener("click", () => openRuleModal());
el.btnCloseRuleModal.addEventListener("click", closeRuleModal);
el.btnCancelRule.addEventListener("click", closeRuleModal);
el.ruleModal.addEventListener("click", (e) => {
  if (e.target === el.ruleModal) closeRuleModal();
});

el.ruleForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  el.ruleFormError.hidden = true;

  const id = el.ruleId.value.trim();
  const symbol = el.ruleSymbol.value.trim().toUpperCase();
  const market = el.ruleMarket.value;
  const name = el.ruleName.value.trim();
  const upperRaw = el.ruleUpper.value.trim();
  const lowerRaw = el.ruleLower.value.trim();
  const cooldownMinutes = Number(el.ruleCooldown.value);

  if (!SYMBOL_REGEX.test(symbol)) {
    el.ruleFormError.textContent = "請輸入合法的台股／ETF 代號（4～8 碼英數字，例如 0050、2330）。";
    el.ruleFormError.hidden = false;
    return;
  }

  const upperPrice = upperRaw === "" ? null : Number(upperRaw);
  const lowerPrice = lowerRaw === "" ? null : Number(lowerRaw);

  if (upperPrice === null && lowerPrice === null) {
    el.ruleFormError.textContent = "上限價與下限價至少需要填寫一個。";
    el.ruleFormError.hidden = false;
    return;
  }
  if (upperPrice !== null && (!Number.isFinite(upperPrice) || upperPrice <= 0)) {
    el.ruleFormError.textContent = "目標上限價必須是大於 0 的數字。";
    el.ruleFormError.hidden = false;
    return;
  }
  if (lowerPrice !== null && (!Number.isFinite(lowerPrice) || lowerPrice <= 0)) {
    el.ruleFormError.textContent = "目標下限價必須是大於 0 的數字。";
    el.ruleFormError.hidden = false;
    return;
  }
  if (upperPrice !== null && lowerPrice !== null && upperPrice <= lowerPrice) {
    el.ruleFormError.textContent = "目標上限價必須大於目標下限價。";
    el.ruleFormError.hidden = false;
    return;
  }
  if (!Number.isFinite(cooldownMinutes) || cooldownMinutes < 5 || cooldownMinutes > 10080) {
    el.ruleFormError.textContent = "冷卻時間需介於 5 至 10080 分鐘之間。";
    el.ruleFormError.hidden = false;
    return;
  }

  el.btnSaveRule.disabled = true;
  try {
    if (state.mode === "demo") {
      if (id) {
        state.rules = state.rules.map((r) =>
          r.id === id ? { ...r, symbol, market, name, upperPrice, lowerPrice, cooldownMinutes, updatedAt: Date.now() } : r
        );
        showToast(`已更新 ${symbol}`);
      } else {
        state.rules.unshift({
          id: `demo-${Date.now()}`,
          symbol,
          market,
          name,
          upperPrice,
          lowerPrice,
          enabled: true,
          cooldownMinutes,
          lastPrice: null,
          lastTriggeredAt: null,
          lastTriggeredDirection: null,
          updatedAt: Date.now()
        });
        showToast(`已新增 ${symbol}`);
      }
      saveDemoState();
      renderRules();
      closeRuleModal();
      return;
    }

    const { db, dbMod } = state.fb;
    const uid = state.user.uid;
    if (id) {
      await dbMod.updateDoc(dbMod.doc(db, "users", uid, "watch_rules", id), {
        symbol,
        market,
        name,
        upperPrice,
        lowerPrice,
        cooldownMinutes,
        updatedAt: dbMod.serverTimestamp()
      });
      showToast(`已更新 ${symbol}`);
    } else {
      await dbMod.addDoc(dbMod.collection(db, "users", uid, "watch_rules"), {
        symbol,
        market,
        name,
        upperPrice,
        lowerPrice,
        enabled: true,
        cooldownMinutes,
        lastTriggeredAt: null,
        lastTriggeredDirection: null,
        lastPrice: null,
        lastCheckedAt: null,
        updatedAt: dbMod.serverTimestamp()
      });
      showToast(`已新增 ${symbol}`);
    }
    closeRuleModal();
  } catch (err) {
    console.error("儲存規則失敗：", err);
    el.ruleFormError.textContent = "儲存失敗，請確認登入狀態與欄位格式。";
    el.ruleFormError.hidden = false;
  } finally {
    el.btnSaveRule.disabled = false;
  }
});

// 清單內動作（Toggle / 編輯 / 刪除）
el.rulesList.addEventListener("change", async (e) => {
  const target = e.target;
  if (target.dataset.action !== "toggle") return;
  const id = target.dataset.id;
  const enabled = target.checked;

  try {
    if (state.mode === "demo") {
      state.rules = state.rules.map((r) => (r.id === id ? { ...r, enabled, updatedAt: Date.now() } : r));
      saveDemoState();
      renderRules();
      showToast(enabled ? "已恢復監控" : "已暫停監控");
      return;
    }
    const { db, dbMod } = state.fb;
    await dbMod.updateDoc(dbMod.doc(db, "users", state.user.uid, "watch_rules", id), {
      enabled,
      updatedAt: dbMod.serverTimestamp()
    });
    showToast(enabled ? "已恢復監控" : "已暫停監控");
  } catch (err) {
    console.error("切換開關失敗：", err);
    target.checked = !enabled;
    showToast("更新狀態失敗，請稍後再試", true);
  }
});

el.rulesList.addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const { action, id } = btn.dataset;
  const rule = state.rules.find((r) => r.id === id);
  if (!rule) return;

  if (action === "edit") {
    openRuleModal(rule);
    return;
  }

  if (action === "delete") {
    if (!window.confirm(`確定要刪除 ${rule.symbol} 的監控規則嗎？`)) return;
    try {
      if (state.mode === "demo") {
        state.rules = state.rules.filter((r) => r.id !== id);
        saveDemoState();
        renderRules();
        showToast(`已刪除 ${rule.symbol}`);
        return;
      }
      const { db, dbMod } = state.fb;
      await dbMod.deleteDoc(dbMod.doc(db, "users", state.user.uid, "watch_rules", id));
      showToast(`已刪除 ${rule.symbol}`);
    } catch (err) {
      console.error("刪除失敗：", err);
      showToast("刪除失敗，請稍後再試", true);
    }
  }
});

// =========================================================================
// Telegram Modal
// =========================================================================
function openTelegramModal() {
  el.telegramFormError.hidden = true;
  el.telegramChatId.value = state.profile.telegramChatId || "";
  el.telegramModal.hidden = false;
  el.telegramChatId.focus();
}

function closeTelegramModal() {
  el.telegramModal.hidden = true;
}

el.btnOpenTelegram.addEventListener("click", openTelegramModal);
el.kpiTelegramCard.addEventListener("click", openTelegramModal);
el.btnCloseTelegramModal.addEventListener("click", closeTelegramModal);
el.btnCancelTelegram.addEventListener("click", closeTelegramModal);
el.telegramModal.addEventListener("click", (e) => {
  if (e.target === el.telegramModal) closeTelegramModal();
});

el.telegramForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  el.telegramFormError.hidden = true;
  const chatId = el.telegramChatId.value.trim();
  if (chatId && !/^-?\d{5,20}$/.test(chatId)) {
    el.telegramFormError.textContent = "Chat ID 應為純數字（群組可能以負號開頭）。";
    el.telegramFormError.hidden = false;
    return;
  }

  el.btnSaveTelegram.disabled = true;
  try {
    state.profile.telegramChatId = chatId;
    if (state.mode === "demo") {
      saveDemoState();
      updateUserHeader();
      showToast("已更新 Telegram Chat ID（示範模式）");
      closeTelegramModal();
      return;
    }
    const { db, dbMod } = state.fb;
    await dbMod.setDoc(
      dbMod.doc(db, "users", state.user.uid),
      {
        telegramChatId: chatId || null,
        displayName: state.user.displayName || null,
        email: state.user.email || null,
        updatedAt: dbMod.serverTimestamp()
      },
      { merge: true }
    );
    updateUserHeader();
    showToast("已儲存 Telegram 通知設定");
    closeTelegramModal();
  } catch (err) {
    console.error("儲存 Telegram 設定失敗：", err);
    el.telegramFormError.textContent = "儲存失敗，請稍後再試。";
    el.telegramFormError.hidden = false;
  } finally {
    el.btnSaveTelegram.disabled = false;
  }
});

// 啟動應用
bootstrap();

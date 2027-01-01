---
name: notion-warm-editorial-system
source: VoltAgent/awesome-design-md (notion reference tokens)
theme: light
---

# DESIGN.md — Notion 溫潤極簡編輯器設計系統規範

本文件遵循 `VoltAgent/awesome-design-md` 的 9 大核心章節結構，定義 Notion 風格的溫暖紙張極簡美學（Warm Minimalism）、資料庫粉彩層次與編輯器互動規範。

---

## 1. Visual Theme & Atmosphere
* **整體氛圍**：溫暖、清晰、紙張質感與高可讀性的知識工作區（Warm Paper Minimalism & Editorial Clarity）。
* **核心哲學**：遠離冰冷的科技藍灰，改以純淨畫布 `#ffffff` 搭配暖米白表面 `#f6f5f4` 與柔炭黑文字 `#31302e`；透過輕盈的粉彩卡片底色（Pastel Tints）區分模組與資料庫屬性，營造如筆記本般親切卻不失結構感的介面。
* **適用場景**：知識庫、文件協作平台、專案管理工具、SaaS 產品著陸頁。

---

## 2. Color Palette & Roles

### Canvas & Neutrals (暖紙張表面與中性文字)
| Token 名稱 | Hex 色碼 | 用途說明 |
| :--- | :--- | :--- |
| `--bg-canvas` | `#ffffff` | 主要頁面畫布背景 |
| `--bg-warm` | `#f6f5f4` | 次級暖灰區塊、側邊欄、Callout 背景 |
| `--bg-soft-blue` | `#f2f7fc` | 提示資訊區、表格 Hover 列 |
| `--ink-primary` | `#31302e` | 主要標題與內文（柔和炭黑，避免刺眼純黑） |
| `--ink-muted` | `#615d59` | 次要說明文字、副標題 |
| `--ink-subtle` | `#a39e98` | Metadata、Placeholder、時間戳記 |
| `--border-hairline` | `#e8e6e3` | 輕量分隔線與卡片邊框 |
| `--border-strong` | `#d3d0cb` | 輸入框邊界與 Hover 邊框 |

### Brand Interactive & Hero Accents (品牌互動色)
| Token 名稱 | Hex 色碼 | 用途說明 |
| :--- | :--- | :--- |
| `--primary-purple` | `#5645d4` | 標誌性紫色主要 CTA 按鈕 |
| `--primary-pressed` | `#4534b3` | 紫色按鈕 Hover / Pressed 狀態 |
| `--link-blue` | `#0075de` | Notion 經典連結藍、Focus Ring、Active 指標 |
| `--brand-navy` | `#0a1530` | 深海軍藍強調區塊（如 Banner / Code 區塊對比） |

### Pastel Database Card Tints (粉彩資料庫卡片底色)
| Token 名稱 | Hex 色碼 | 用途說明 |
| :--- | :--- | :--- |
| `--tint-peach` | `#ffe8d4` | 蜜桃粉彩底色（對應橘色屬性 `#dd5b00`） |
| `--tint-rose` | `#fde0ec` | 玫瑰粉彩底色（對應粉色屬性 `#ff64c8`） |
| `--tint-mint` | `#d9f3e1` | 薄荷粉彩底色（對應綠色屬性 `#1aae39`） |
| `--tint-lavender` | `#e6e0f5` | 薰衣草粉彩底色（對應紫色屬性 `#7b3ff2`） |

---

## 3. Typography Rules
* **無襯線主字體（UI / 文件 / 表格）**：`"Inter"`, `-apple-system`, `BlinkMacSystemFont`, `"Segoe UI"`, `sans-serif`
* **編輯器襯線點綴（可選用於引言或特殊標題）**：`"Newsreader"`, `"Georgia"`, `serif`
* **等寬字體（程式碼 / Slash Command / Tag）**：`"JetBrains Mono"`, `ui-monospace`, `monospace`
* **字級階層**：
  * **Display Hero**：`clamp(2.35rem, 5vw, 3.85rem)` / 字重 `700` / 行高 `1.06` / 字距 `-0.03em`
  * **Section H2**：`1.875rem` – `2.25rem` / 字重 `700` / 行高 `1.18` / 字距 `-0.02em`
  * **Card Title H3**：`1.125rem` / 字重 `600` / 行高 `1.35`
  * **Body**：`1rem` (`16px`) / 字重 `400` / 行高 `1.65`
  * **Micro / Tag**：`0.75rem` (`12px`) / 字重 `500`

---

## 4. Component Stylings
* **Primary Button**：背景 `--primary-purple` (`#5645d4`) 或 `--link-blue` (`#0075de`)，文字 `#ffffff`，圓角 `8px`，Hover 轉 `--primary-pressed` (`#4534b3`)。
* **Secondary Button**：背景 `#ffffff`，邊框 `1px solid #d3d0cb`，文字 `--ink-primary` (`#31302e`)，Hover 時背景轉 `--bg-warm` (`#f6f5f4`)。
* **Notion Workspace Shell**：外框 `1px solid #e8e6e3`，圓角 `12px`，搭配極輕柔的紙張陰影 `0 12px 36px rgba(49, 48, 46, 0.08)`。
* **Database Property Tags**：圓角 `6px` 粉彩膠囊標籤，背景使用 `--tint-*` 搭配深色對應文字，清楚區分狀態與分類。
* **Inputs**：背景 `#ffffff`，邊框 `1px solid #d3d0cb`，Focus 時邊框轉 `--link-blue` (`#0075de`) 並加上 `0 0 0 3px rgba(0, 117, 222, 0.16)` 光環。

---

## 5. Layout Principles
* **最大容器寬度**：`1120px`（置中，左右留白 `24px`）。
* **間距節奏**：寬鬆舒適的紙張留白，區塊間距 `80px`–`104px`，卡片內距 `24px`–`28px`。
* **網格系統**：桌面端採用 `2 欄` 或 `4 欄` 粉彩卡片網格搭配寬版文件模擬器。

---

## 6. Depth & Elevation
* **紙張層次感**：以 `#ffffff`（純白卡片）與 `#f6f5f4`（暖米白底色）的自然對比取代厚重陰影。
* **微陰影規範**：僅在模擬視窗或浮動選單使用極低透明度的暖色陰影 `rgba(49, 48, 46, 0.08)`。

---

## 7. Do's and Don'ts
* **Do（應該做）**：
  * 使用暖炭黑 `#31302e` 取代純黑 `#000000`，降低長時間閱讀的視覺疲勞。
  * 善用粉彩卡片底色（Peach、Rose、Mint、Lavender）營造 Notion 標誌性的資料庫美感。
  * 保持清晰的文件結構與充足的文字行距（`1.65`）。
* **Don't（禁止做）**：
  * **禁止**使用冷冰冰的純藍灰背景或賽博龐克風格的發光霓虹邊框。
  * **禁止**使用過度圓潤或過度厚重的深黑陰影。

---

## 8. Responsive Behavior
* **Breakpoints**：桌面 `>= 1024px`、平板 `768px – 1023px`、行動裝置 `< 768px`。
* **行動端調整**：模擬工作區側邊欄自動收合至頂部；粉彩卡片網格從 4 欄／2 欄收合為單欄；按鈕最小高度維持 `40px`。

---

## 9. Agent Prompt Guide
* **快速色票參考**：畫布 `#ffffff`、暖灰 `#f6f5f4`、炭黑文字 `#31302e`、品牌紫 `#5645d4`、連結藍 `#0075de`、粉彩卡片 `#ffe8d4` / `#fde0ec` / `#d9f3e1` / `#e6e0f5`。
* **執行指令範本**：
  > 「請嚴格遵循專案根目錄的 `DESIGN.md` 規範，採用 Notion 溫暖紙張極簡風（`#ffffff` / `#f6f5f4` / `#31302e`）與粉彩資料庫標籤，打造高可讀性的文件與工作區介面。」

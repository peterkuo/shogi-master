# 專案知識庫｜shogi-master（將棋大師）

> 最後壓縮日期：2026-12-25
> 本檔為 `shogi-master` 專案專屬知識（壓縮 ≤ 150 行）。跨棋種原則見 [KNOWLEDGE-TWO-PLAYER.md](../../webapp-kit/docs/KNOWLEDGE-TWO-PLAYER.md) 與 [TWO-PLAYER-GAME-SPEC.md](../../webapp-kit/docs/TWO-PLAYER-GAME-SPEC.md)。

## ⚠️ 待裁決衝突／待確認是否過時

- 單向同步提醒：v002～v004 改動直接做於 `shogi-master`；日後若由 `../shogi` 執行 `tools/sync-ui.mjs`，須先將 R053 分享、錯誤逃生列、Design Tokens、v003 評審修繕及 v004 R106 猜招提示／語系補齊合入 `../shogi` 以免覆蓋。

## 🎯 第一層：願景、憲法與真人原話（神聖不可動區）

### 專案願景與「為什麼要做」
- 離線可用的世界級 9×9 本將棋 Web App：以單執行緒 YaneuraOu NNUE WASM 提供特級大師棋力與 MultiPV 評估，同時保留零冷啟動的 Lv.1–Lv.5 輕量 AI、名局／詰將棋打譜、殘局擺盤與 P2P 對戰。

### 🏛️ 不可動憲法原則
1. **授權例外（GNU GPL-3.0-or-later）**：內建單執行緒 YaneuraOu NNUE WASM（`vendor/yaneuraou/yaneuraou.k-p.js` + `.wasm`，內嵌 SuishoPetite 權重），免 `SharedArrayBuffer` / COOP / COEP，單檔 `offline.html` 完全離線運行。
2. **L1–L5 承繼輕量版，L6 與評估全火力跑 WASM/NNUE**：Lv.1–Lv.5 由 `lite-ai.js` 即時應答；Lv.6「特級大師」與「◎ 評估」於 Blob Web Worker 運行 YaneuraOu NNUE。
3. **遵循棋類憲法（`TWO-PLAYER-GAME-SPEC.md`）**：對齊象棋基準雙欄／手機單欄介面、右上角獨立分享彈窗＋QR＋就近 `#appToast`、悔棋鐵律（對電腦無條件／對玩家同意制）、18 語系與 6 道驗收。

### 🗣️ 真人關鍵原話摘錄
- 2026-12-25：「我們提供，使用者可以不用；我們有了不提供，想要的使用者就覺得不貼心。一致的棋類體驗是重要的。」（寫入棋類憲法精神，對齊象棋母版。）

## 💡 第二層：給人看的技術真相與決策依據（消滅 AI 黑盒）

- 2026-12-25｜單檔離線與 `history.mjs` 儲存隔離檢查｜`tools/history.mjs` 只放行 `localStorage.getItem/setItem/removeItem(` 三種語法（不可出現 `window.localStorage`、`clear()` 等），且 `tools/verify.mjs` 禁止 `offline.html` 出現 `location.reload`；錯誤逃生列因此改用 `history.go(0)` 重載與 `removeItem` 重設。
- 2026-12-25｜`<dialog>.showModal()` 內的複製降級｜原生 modal 會將 `document.body` 設為 `inert`，因此 `execCommand('copy')` 暫存 `<textarea>` 必須掛在開啟中的 `<dialog>` 內才可選取複製；`clipboard.writeText` 另包 `300ms` 超時防護以免拒權環境卡頓。
- 2026-12-25｜R053 分享策略｜依棋類憲法保留右上角獨立 `#quickShareBtn` 開啟含 QR 的 `#shareDialog`，並於彈窗內提供主分享鍵 `#shareNativeBtn`（優先 `navigator.share`，不支援時降級複製乾淨正式網址並顯示 1.8s Top-layer Toast）。
- 2026-12-25｜手機 `390×844` 全控一屏取捨｜升級 `--tap-min: 44px` 後若棋盤滿寬會將 `[↺ 新一局][☰ 模式]` 擠出 844px，故手機小螢幕將棋盤寬微調至 `max-width: 342px` 並收斂垂直間距，達成 0px 水平溢位且全按鍵一屏可見。

## ⭐ 第三層：核心決策與踩坑解法

### 關鍵決策
- 2026-12-26｜`v004` R106 五項體檢修繕｜猜招防洩題（鎖定 `#evalBtn`、隱藏箭頭與勝率，退出／從此開打／換局自動恢復）＋兩段式提示（盤面虛線圈／持駒 `.is-hint-source` → 正解虛線箭頭／落點圈，使用提示另計次不灌水純命中率）；`classics.js` 3 題 `master` 片段明標「精彩片段」並修正 `habu-52-silver` 末手 `G*1b`→`4b3b`；全 18 語系 `helpLevels` 移除舊 Pure-JS 殘留改為誠實 YaneuraOu NNUE 規格；首次預設難度改為 `Lv.2`（`config.js` 與 `app.js`）。
- 2026-12-25｜`v002` R2 規範升級｜補齊共用 Design Tokens（`--line`、`--tap-min: 44px`）、`:focus-visible`、`prefers-reduced-motion`、Open Graph、`schemaVersion: 1`、全域錯誤逃生出口、`?`/`Esc`/`Ctrl/⌘+S` 快捷鍵、木駒陰影與 `tabular-nums`、GitHub Actions CI（`verify.yml` + `tools/smoke.mjs`）。
- 2026-12-25｜修正 `xiangqi-master` 殘留｜`tools/history.mjs`（檔名、儲存隔離前綴、`downloadOffline`、`.help-footer`）與 `site.js`（`window.shogiCanApplyUpdate`）均已修正，並完成 `v001` 歷史封存（`history/v001.html`）。

### 踩坑與解法
- 2026-12-26｜將棋打入著法的兩段式猜招提示｜不同於西洋棋皆有盤面起訖格，將棋含持駒「打入（`move.drop`）」著法；第 1 下提示須針對打入棋種改於持駒台對應 `.hand-btn` 加 `.is-hint-source` 虛線框，第 2 下再於盤面落點繪製虛線圈。
- 2026-12-26｜18 語系同步漏網｜`locales.js` 中 `ko`～`th` 14 語系的 `helpLevels` 曾殘留母版 Pure-JS 英文文案；改版引擎說明時須以腳本一次掃描全 18 語系並寫入自動化斷言防止殘留。
- 2026-12-25｜單執行緒 YaneuraOu USI 輸出相黏｜`yaneuraou.k-p.wasm` 偶爾輸出 `usiokusiokinfo ...`，`ai.js` 一律以 `includes` / `indexOf` 解析，禁用 `startsWith`。
- 2026-12-25｜`tools/verify.mjs` 檢查 `history.mjs` 前綴｜修正 `archive:xiangqi-master:` 為 `archive:shogi-master:` 後，兩端與 `history/v001.html` 隔離一致。
- 2026-12-25｜對比度修補｜`.komadai-empty`（`#6b5434`→`#44321a`）與 `--muted`（`#6b665c`→`#5c574d`）調深以穩過 WCAG AA。
- 2026-12-25｜Study 清單 XSS 安全｜`renderStudyDialogList()` 改以 `createElement` + `textContent` 建立卡片，不再拼接 `innerHTML`。

## 📥 第四層：近期討論收件區（待壓縮）

- （目前無；v002 升級與壓縮已完成）

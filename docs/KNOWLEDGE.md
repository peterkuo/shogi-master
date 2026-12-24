# 專案知識庫｜shogi-master（將棋大師）

> 最後更新：2026-12-25
> 跨棋種共通原則見 [KNOWLEDGE-TWO-PLAYER.md](../../webapp-kit/docs/KNOWLEDGE-TWO-PLAYER.md)，將棋規則與 UI 決策見 [../shogi/docs/KNOWLEDGE.md](../../shogi/docs/KNOWLEDGE.md)。

## 🏛️ 第一層：本專案憲法原則
1. **授權例外（GPL-3.0-or-later）**：內建單執行緒 YaneuraOu NNUE WASM（`vendor/yaneuraou/yaneuraou.k-p.js` + `.wasm`，內嵌 SuishoPetite 權重），免 `SharedArrayBuffer` / COOP / COEP，單檔 `offline.html` 約 1.27 MB 即可完全離線運行。
2. **L1–L5 承繼輕量版，L6 與評估全火力跑 WASM/NNUE**：透過 `tools/sync-ui.mjs` 單向同步 `../shogi/ai.js` 為 `lite-ai.js`，確保 Lv.1–Lv.5 零冷啟動且體感一致；Lv.6「特級大師」與「◎ 評估」於 Blob Web Worker 運行 YaneuraOu NNUE。

## ⭐ 第二層：本專案核心重點與踩坑
- **單執行緒 YaneuraOu USI 輸出相黏防呆**：`yaneuraou.k-p.wasm` 偶爾會輸出相黏字串（如 `usiokusiokinfo ...`、`readyokreadyokinfo ...`），`ai.js` 必須用 `includes('usiok')`、`includes('readyok')` 與 `indexOf('info ')` / `indexOf('bestmove ')` 解析，不可用 `startsWith`。

## 📥 第三層：近期討論收件區
- 2026-12-25：v001 初版完成，YaneuraOu NNUE WASM（單執行緒 470k NPS）與 `verify.mjs`（16/16）、整合測試及雙視窗實機 E2E 全部過關。

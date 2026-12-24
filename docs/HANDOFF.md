# 專案交接｜shogi-master（將棋大師）

> 家族共通規則與踩坑請見 [KNOWLEDGE-TWO-PLAYER.md](../../webapp-kit/docs/KNOWLEDGE-TWO-PLAYER.md) 與 [TWO-PLAYER-GAME-SPEC.md](../../webapp-kit/docs/TWO-PLAYER-GAME-SPEC.md)。

## 目前狀態（v001 · 本機預覽完成，待試玩與授權存檔發布）
- **授權**：**GNU GPL-3.0-or-later**（專案例外：內建單執行緒 YaneuraOu NNUE KP256 WASM ＋ 內嵌 SuishoPetite 權重，免 `SharedArrayBuffer` / COOP / COEP，單檔 `offline.html` 約 1.27 MB）。
- **尚未 `git init` / `git commit` / 推送 GitHub / 寫入 `webApps`**（依指示等使用者試玩確認「發布」後再執行）。
- **區網預覽**：`http://192.168.1.25:4187/`（Port 4187，避開 4190）。

## 單向同步與驗收指令
```powershell
node tools/sync-ui.mjs
node tools/offline.mjs
node --test tools/verify.mjs tests/shogi-master.test.mjs
node tools/preview.mjs 4187 --lan 192.168.1.25
```
- `sync-ui.mjs` 單向同步 `../shogi` 之 `engine.js`、`classics.js`、`app.js`、`style.css`、`qr.js`、`pvp.js`、`locales.js`、`index.html` 與 `lite-ai.js`（源自 `../shogi/ai.js`），保留本專案獨立 `ai.js`、`config.js`、`vendor/yaneuraou/`、`LICENSE` 與 `sw.js`。

## 已驗收項目
- `tools/verify.mjs`：16/16 PASS；`tests/shogi-master.test.mjs`：YaneuraOu NNUE WASM L6 + MultiPV 評估 + `opponentLevel` + LiteAI L1–L5 全部 PASS；桌機 `1280×800` 與手機 `390×844` 實機 Edge E2E 0 錯誤 0px 溢出、QR `<svg>` 180×180 實機渲染過關。
- **下一步**：等使用者於區網預覽試玩確認後，再詢問是否進行首次 Git 提交、建立 GitHub Repo、發布 Pages 並登記 `webApps`。

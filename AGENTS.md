# Project Rules — shogi-master（將棋大師）

- 繁體中文（台灣），遵循 `C:\projects\webApp\webapp-kit\AGENTS.md` 與 `TWO-PLAYER-GAME-SPEC.md`。
- **專案例外（授權）**：因內建單執行緒 YaneuraOu NNUE WASM（`vendor/yaneuraou/yaneuraou.k-p.js` + `.wasm`，含 SuishoPetite 權重），整體採 **GNU GPL-3.0-or-later** 授權。
- **單向同步**：UI、規則、題庫、語系與 L1–L5 輕量引擎統一維護於 `../shogi`，透過 `node tools/sync-ui.mjs` 單向同步至本專案（嚴禁反向覆蓋 `../shogi`）。
- 本機驗收指令：
  - `node tools/sync-ui.mjs`
  - `node tools/offline.mjs`
  - `node --test tools/verify.mjs tests/shogi-master.test.mjs`
  - `node tools/preview.mjs 4187 --lan 192.168.1.25`

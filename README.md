# Shogi Master（將棋大師）

Offline Japanese Chess (9×9 Hon-Shogi) powered by single-threaded **YaneuraOu NNUE (SuishoPetite)** WebAssembly for Lv.6 Grandmaster & MultiPV evaluation, paired with the calibrated lightweight JS engine (`lite-ai.js`) for instant Lv.1–Lv.5 play.

- **License**: **GNU GPL-3.0-or-later** (`LICENSE`), due to bundled YaneuraOu WASM (`vendor/yaneuraou/`). For an MIT-licensed edition, use sibling `../shogi`.

## One-Way Sync & Verification
```powershell
node tools/sync-ui.mjs
node tools/offline.mjs
node --test tools/verify.mjs tests/shogi-master.test.mjs
node tools/preview.mjs 4187 --lan 192.168.1.25
```

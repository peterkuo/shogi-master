# Shogi Master（將棋大師）

Offline Japanese Chess (9×9 Hon-Shogi) powered by single-threaded **YaneuraOu NNUE (SuishoPetite)** WebAssembly for Lv.6 & MultiPV evaluation, paired with the calibrated lightweight JS engine (`lite-ai.js`) for instant Lv.1–Lv.5 play.

## Engine Architecture & Honest Specifications
- **Lv.1–Lv.5 (`lite-ai.js`)**: Calibrated lightweight JS engine (Zobrist TT, PVS, quiescence, Komadai hand-piece evaluation) for zero-cold-start beginner-friendly play (default first-visit difficulty: **Lv.2**; user's last choice is remembered in `localStorage`).
- **Lv.6 & Evaluate (`ai.js` + `vendor/yaneuraou/`)**: Single-threaded **YaneuraOu NNUE KP256 (`SuishoPetite`)** WebAssembly inside a Blob Web Worker (`USI_Hash=32 MB`, `USI_OwnBook=false`, `movetime=1200ms` for Lv.6; `450ms` / `1200ms` / `2800ms` for Evaluate Fast/Deep/Ultra). Actual playing strength varies with device single-core CPU throughput, browser WASM speed, and configured search time.
- **License**: **GNU GPL-3.0-or-later** (`LICENSE`), due to bundled YaneuraOu WASM (`vendor/yaneuraou/`). For an MIT-licensed edition, use sibling `../shogi`.

## One-Way Sync & Verification
```powershell
node tools/offline.mjs
node --test tools/verify.mjs tests/shogi-master.test.mjs
node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs shogi-master
node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs shogi-master
node tools/preview.mjs 4187 --lan 192.168.1.25
```

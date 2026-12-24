# YaneuraOu Single-Threaded WASM (GPL-3.0-or-later)

- **Engine**: YaneuraOu NNUE KP256 (`9.80git`), compiled to single-threaded WebAssembly (no `pthreads` / no `SharedArrayBuffer`) with embedded SuishoPetite NNUE evaluation (`<internal>`).
- **Upstream engine**: https://github.com/yaneurao/YaneuraOu (GNU GPL-3.0)
- **Single-threaded WASM build & patch source**: https://github.com/NuthanNumarsh/yaneuraou-wasm-singlethread (tag `app-1.0.0-to-1.1.0`, `wasm-build/k-p/yaneuraou.k-p.js` & `yaneuraou.k-p.wasm`)
- **Evaluation weights**: SuishoPetite (embedded inside `yaneuraou.k-p.wasm`).
- **License**: GNU General Public License v3.0 or later (see root `LICENSE`).

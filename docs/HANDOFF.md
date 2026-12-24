# 專案交接｜shogi-master（將棋大師）

> 家族共通規則與踩坑請見 [KNOWLEDGE-TWO-PLAYER.md](../../webapp-kit/docs/KNOWLEDGE-TWO-PLAYER.md) 與 [TWO-PLAYER-GAME-SPEC.md](../../webapp-kit/docs/TWO-PLAYER-GAME-SPEC.md)。

## 目前狀態（v001 · 本機已提交，待 GitHub 建庫冷卻後補推與開 Pages）
- **授權**：**GNU GPL-3.0-or-later**（專案例外：內建單執行緒 YaneuraOu NNUE KP256 WASM ＋ 內嵌 SuishoPetite 權重，免 `SharedArrayBuffer` / COOP / COEP，單檔 `offline.html` 約 1.27 MB）。
- **本機 Git**：已建立獨立儲存庫（分支 `main`，首發提交 `8440657a50e03441ba29c9edc593934d33a3f14b`）。
- **遠端 GitHub / Pages（待補推）**：因同帳號短時間內連續建立多個新儲存庫觸發 GitHub `createRepository` 頻率限制，待數分鐘冷卻後執行下方指令即可一次完成建庫、推送與啟用 Pages。
- **Local 清單**：已透過 `catalog.mjs --add shogi-master "將棋大師"` 登記。

## 冷卻後補推與啟用 Pages 指令
```powershell
Set-Location C:\projects\webApp\shogi-master
gh repo create peterkuo/shogi-master --public --description "Offline Shogi Master powered by Grandmaster-strength YaneuraOu NNUE WebAssembly (GPL-3.0), MultiPV evaluation, classic study & Tsume-Shogi, endgame setup, and P2P multiplayer." --homepage "https://peterkuo.github.io/shogi-master/" --source . --remote origin --push
gh api -X POST repos/peterkuo/shogi-master/pages -f "source[branch]=main" -f "source[path]=/"
# Pages 上線後同步公開目錄 webApps：
node ../webapp-kit/tools/publish-app.mjs shogi-master --sync
```

## 單向同步與驗收指令
```powershell
node tools/sync-ui.mjs
node tools/offline.mjs
node --test tools/verify.mjs tests/shogi-master.test.mjs
node tools/preview.mjs 4187 --lan 192.168.1.25
```

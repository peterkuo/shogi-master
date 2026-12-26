# 專案交接｜shogi-master（將棋大師）

> 家族共通規則與踩坑請見 [KNOWLEDGE-TWO-PLAYER.md](../../webapp-kit/docs/KNOWLEDGE-TWO-PLAYER.md) 與 [TWO-PLAYER-GAME-SPEC.md](../../webapp-kit/docs/TWO-PLAYER-GAME-SPEC.md)；專案四層知識見 [KNOWLEDGE.md](./KNOWLEDGE.md)。

## 目標與目前狀態（v003 · 依 REVIEW.md 完成 Top 3 與關鍵 Bug 修繕）
- **版本**：`v003`（由 `v002` 升級；`offline.html` 已同步重建）。
- **授權**：**GNU GPL-3.0-or-later**（專案例外：內建單執行緒 YaneuraOu NNUE KP256 WASM ＋ 內嵌 SuishoPetite 權重，免 `SharedArrayBuffer` / COOP / COEP，單檔 `offline.html` 完全離線運行）。
- **遠端 GitHub / Pages**：`origin` 已連結 [peterkuo/shogi-master](https://github.com/peterkuo/shogi-master)（Pages：`https://peterkuo.github.io/shogi-master/`）。
- **公開清單（`webApps`）**：本輪未修改。

## v003 評審修繕摘要（依 `docs/REVIEW.md`）
- **Top 1（P2P 認輸／提和接線＋新局防誤拆房＋入玉同步）**：
  - 於狀態列新增 `#pvpActionsBtn` 接通 `#pvpDrawResignBar`（`#pvpBarDrawBtn` 送出 `req_draw`／本機雙人協議和局、`#pvpBarResignBtn` 採 3.5 秒二次點擊確認防誤觸並發送 `resign`、`#pvpBarCancelBtn` 關閉），並移除未使用的孤兒 `#pvpOppAssistBar`。
  - `#newGameDialog` 於 `local` 模式顯示「重開同機雙人局」（不再誤切回 AI），於 `online` 連線中或對局進行中顯示 `#newGameWarn` 醒目提醒，防止一鍵誤拆房或毀局。
  - `#impasseBtn` 入玉宣言於 `online` 模式同步發送 `{ type: 'impasse' }` 並廣播觀戰者（`sync` 亦同步終局 `winner`/`reason`）。
- **Top 2（手機首屏減負＋放大 9×9 棋盤＋觸控打磨）**：
  - 未啟用「◎ 評估」時隱藏 `#evalSelfSelect` 與 `#evalOpponentSelect`，點擊開啟後才展開。
  - 將 `#language` 收納至 `#menuDialog`，消除手機頂部雙排換行，將手機版 `.board-wrap` 由 `342px` 放寬至 `374px`；移除 `#pvpRoomBadge` 的 `👁` emoji；更換 `#quickShareBtn` 為標準分享圖示；設盤駒台加減鍵 `.hand-setup-ctrl button` 放大至 `36px`（手機 `40px`）；`#studyDialog` 卡片補顯示 `desc` 並多語化手數標籤（18 語系補齊 7 個新鍵值）。
- **Top 3（假選項與引擎細節修補）**：
  - `#localOrientSelect` 的 `face`（面對面平板）實際套用 `.komadai.is-face-top` 180° 倒置。
  - `engine.js` `parseRecord()` 偵測到單盤 SFEN 標頭後附完整 KIF/CSA 手順時優先解析完整手順。
  - `ai.js` 新增 `cancelSearch()`（發送 `stop` 中斷舊搜尋防排隊卡頓）、傳入 `initialSfen` + `movesUsi` 走法歷史供 YaneuraOu 辨識千日手，並於 P2P `assistCap <= 5` 時改由 `LiteAI` 執行以真正尊重等級上限。
- **驗證結果（全數 PASS）**：
  - `node tools/offline.mjs` 重建成功
  - `node --test tools/verify.mjs tests/shogi-master.test.mjs`：**17/17 PASS**（含新增 `assistCap`、走法歷史與 SFEN+KIF 優先序回歸測試）
  - `node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs shogi-master`：**0 error(s), 0 warn(s)**
  - `node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs shogi-master`：**5/5 gates PASS**

## v002 歷史規範升級與 UI 打磨摘要（對齊 `webapp-kit` `d6540e5`）
- **四層知識庫**：重構 [KNOWLEDGE.md](./KNOWLEDGE.md)（≤ 150 行：願景／憲法／真人原話 → 技術真相 → 核心決策與踩坑 → 收件區）。
- **防禦性前端底線**：`localStorage` 全部包 `try/catch`、加入 `schemaVersion: 1`（相容舊無版號遷移）與損毀 JSON 安全清除降級；新增全域 `error`/`unhandledrejection` 逃生提示列（`#errorRescueBanner`：「重設設定」＋「重新載入」`history.go(0)`）；確認 Zero CDN Drift。
- **共用 Design Tokens 與無障礙／視覺打磨**：補齊 `--line`、`--tap-min: 44px`、全域 `:focus-visible`、`@media (prefers-reduced-motion: reduce)`；主要互動鍵達 ≥44×44px；調深 `.komadai-empty`（`#44321a`）與 `--muted`（`#5c574d`）穩過 WCAG AA；`tabular-nums` 防數字跳動；五角將棋駒（Koma）新增立體投影與內框質感；按鈕按壓回饋與 modal 柔入動畫；手機 `390×844` 收斂為 `max-width: 342px` 棋盤使全 3 排按鍵一屏可見且 0px 水平溢位；`renderStudyDialogList()` 改用 `textContent` 防 XSS。
- **微互動與 R053 分享**：補齊 Open Graph（`og:type`/`title`/`description`/`url`/`image`）；Toast 改為 1.8s Top-layer 平滑淡出且不擠動版面；補齊 `?`（開說明）、`Esc`（關彈窗／取消選取）與既有 `Ctrl/⌘+S` 下載離線單檔；於 `#shareDialog` 內新增主分享鍵 `#shareNativeBtn`（優先 `navigator.share`，降級複製乾淨網址並跳 1.8s Toast），保留 `#quickShareBtn` 獨立分享彈窗＋QR 符合棋類憲法；`copyText()` 補上 `300ms` 超時與 modal 內 `execCommand('copy')` + URL 自動反白備援。
- **18 語系與殘留修正**：18 語系補齊 `errorRescueMsg`/`errorResetBtn`/`errorReloadBtn`（並更新主要語系快捷鍵提示），同步本地化頂部按鈕與關閉鍵 `aria-label`/`title`；修正 `tools/history.mjs`、`tools/verify.mjs` 與 `site.js` 的 `xiangqi-master` 殘留。
- **GitHub Actions CI**：新增 `.github/workflows/verify.yml`、`tools/smoke.mjs`，並於 `tools/preview.mjs` 匯出 `isAllowedPreviewFile`。

## 已測項目與結果（全數 PASS）
- `node --test tools/verify.mjs tests/shogi-master.test.mjs`：**17/17 PASS**（含 18 語系、離線單檔與 GPL 授權、SW 快取隔離、`history/v001.html` 隔離驗證、L1–L5 輕量＋L6 YaneuraOu WASM＋MultiPV＋Mate-in-1）。
- Edge 無頭 CDP 煙霧測試（靜態掃描＋實機瀏覽器＋`file://`）：**全數 PASS**
  - 桌面 `1280×800`：0 console/pageerror、0 HTTP>=400、0px 水平溢位、40 枚棋子、所有主按鍵 ≥44×44px 可見。
  - 手機 `390×844`：0px 水平溢位、`boardW=342, boardBottom=598`，全 3 排 44px 主按鍵一屏可見。
  - 核心互動＋持久化：7g7f 落子、`schemaVersion: 1`、重整完整還原；損毀 JSON 安全清除降級不白屏。
  - R053＋QR＋Toast：QR `177×177`、`navigator.share` 呼叫成功、無原生分享降級複製並顯示「已複製！」且 1.8s 後自動關閉。
  - 快捷鍵 `?`、Study 12 題安全 DOM 渲染、錯誤逃生列顯示與「重設設定」復原、YaneuraOu WASM 評估（`"勝率 53% · 推薦：▲7六歩"`）。
  - 離線單檔 `file:///.../offline.html`：0 錯誤、40 枚棋子、`v002`、QR 正常渲染、乾淨正式網址。

## 注意事項與下一步
- **單向同步提醒**：本輪 R2 修改直接做在 `shogi-master`；下次若由 `../shogi` 執行 `node tools/sync-ui.mjs`，**務必先將本輪變更合入 `../shogi`** 以免覆蓋。
- **待實機項目**：實機 iOS Safari / Android Chrome 原生系統分享面板與觸控手感待遠端發布後抽檢。
- **冷卻後補推與啟用 Pages**：
```powershell
Set-Location C:\projects\webApp\shogi-master
gh repo create peterkuo/shogi-master --public --description "Offline Shogi Master powered by Grandmaster-strength YaneuraOu NNUE WebAssembly (GPL-3.0), MultiPV evaluation, classic study & Tsume-Shogi, endgame setup, and P2P multiplayer." --homepage "https://peterkuo.github.io/shogi-master/" --source . --remote origin --push
gh api -X POST repos/peterkuo/shogi-master/pages -f "source[branch]=main" -f "source[path]=/"
```

## 本機驗證與預覽指令
```powershell
node tools/offline.mjs
node --test tools/verify.mjs tests/shogi-master.test.mjs
node tools/preview.mjs 4187 --lan 192.168.1.25
```

## 補推與公開上架紀錄（2026-12-26）
- **GitHub 儲存庫**：[peterkuo/shogi-master](https://github.com/peterkuo/shogi-master)（public，`main`）
- **正式網址 / Pages**：[https://peterkuo.github.io/shogi-master/](https://peterkuo.github.io/shogi-master/)（`main` / `/` 已啟用）
- **交付版本**：`v002`（程式提交 `e164fb94d070171cadbf3b198efdb365d32ba7b2`，純交接紀錄不升版）
- **公開目錄佇列**：已投遞進 `webapp-kit` `directory-queue`，待全批補推完成後合批同步至 `webApps`。

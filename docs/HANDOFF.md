# 專案交接｜shogi-master（將棋大師）

> 家族共通規則與踩坑請見 [KNOWLEDGE-TWO-PLAYER.md](../../webapp-kit/docs/KNOWLEDGE-TWO-PLAYER.md) 與 [TWO-PLAYER-GAME-SPEC.md](../../webapp-kit/docs/TWO-PLAYER-GAME-SPEC.md)；專案四層知識見 [KNOWLEDGE.md](./KNOWLEDGE.md)。

## 目標與目前狀態（v005 · Wave 2 棋類修繕：對齊 `TWO-PLAYER-GAME-SPEC.md` v2 ＋ `R163` 護眼配色）
- **版本**：`v005`（由 `v004` 升級；`offline.html` 已同步重建）。
- **授權**：**GNU GPL-3.0-or-later**（專案例外：內建單執行緒 YaneuraOu NNUE KP256 WASM ＋ 內嵌 SuishoPetite 權重，未動 `ai.js`/`vendor/`/`config.js` 引擎強度與參數）。
- **遠端 GitHub / Pages**：`origin` 已連結 [peterkuo/shogi-master](https://github.com/peterkuo/shogi-master)（Pages：`https://peterkuo.github.io/shogi-master/`）。
- **本輪（v005，2026-12-27）完成項目**：
  1. **修復 `stability-lint` 錯誤與警告（0 error / 0 warn）**：補齊全域 `[hidden] { display: none !important; }`（R105）；將 `#helpDialog` 移為第一個 `<dialog>` 並移除 `querySelector('dialog[open]')`（R111/R168）；`t(key)` 移除原始 `key` fallback（R095）。
  2. **手機直向 `390×844` 5 層 Flex 重構**：`main` 改 `display: flex; flex-direction: column; height: 100dvh; overflow: hidden;`（頂列單行 `48px`、狀態列 `28px`、`.board-stage` `flex: 0 0 auto`、`#moveLog` `flex: 1 1 auto` 空棋譜隱藏、`#playBar` `50px` 單排 6 欄貼底）；預設單人隱藏 `#modeBadge`；手機開評估 **0px** 位移。
  3. **`R163` 護眼背景與功能區同步配色**：`#helpDialog` 新增 6 組校準預設色票＋自訂 `<input id="bgColorPicker" type="color">`（WCAG 亮度自動推導功能區與高對比文字），深色微降棋盤/駒台亮度，持久化至 `taione:shogi-master:v1`（18 語系 209 keys）。
  4. **`v2` 體驗升級**：新增 `#evalBar`（桌機 `10×531px`／手機 `4px` 水平，`0px` 位移）、`#evalBtn.is-thinking` 脈衝圓點與 `evalBasisNote`；猜招 **±3% 好手同認**（`studyGuessGood`）＋ `#shareChallengeCheck`（`?study=<id>&ply=<n>&challenge=1` 不破梗）；賽後「覆盤找 3 大失誤」（`#reviewStrip`，走輕量 `assistCap: 5` 快速掃描不拖慢 WASM）＋ 本機錯題本 `shogi-master.mistakes`（`#studyDialog` `mistakes` 分頁）；`#boardSvg` Pointer 拖曳雙模式（觸控上偏 `30px`、`1.15x` 放大）；保留既有線上認輸二次點擊確認（R099）。
  5. **驗收結果（v005）**：重建 `offline.html`；`node --test tools/verify.mjs tests/shogi-master.test.mjs` **21/21 PASS**（含 YaneuraOu NNUE WASM 與 MultiPV）；`stability-lint shogi-master` **0 error / 0 warn**；`stability-smoke shogi-master` **7/8 gates PASS**（Gate 8 `board-status-gap` 48px 屬工具假陽性：`div.status-bar`→`#komadaiTop` 緊鄰、`#komadaiTop` `40px` 持駒台位於上方，已送交共通規範提案 **`R173`** / `id=2978`）；無頭 Edge CDP（`390×844` 預設/`de`/`ar` RTL：0 溢位、頂列 `48px`、重疊 `0px`、按鈕 `50px`、`evalShift=0px`；`1280×800` R163 深茶木/`#112233`、QR `177×177`、`file://` `offline.html`）PASS。

## 歷史狀態（v004 · 依 R106 全面體檢與修繕）
- **版本**：`v004`（由 `v003` 升級；`offline.html` 已同步重建）。
- **授權**：**GNU GPL-3.0-or-later**（專案例外：內建單執行緒 YaneuraOu NNUE KP256 WASM ＋ 內嵌 SuishoPetite 權重，免 `SharedArrayBuffer` / COOP / COEP，單檔 `offline.html` 完全離線運行）。
- **遠端 GitHub / Pages**：`origin` 已連結 [peterkuo/shogi-master](https://github.com/peterkuo/shogi-master)（Pages：`https://peterkuo.github.io/shogi-master/`）。
- **公開清單（`webApps`）**：本輪未修改。

## v004 R106 全面體檢修繕摘要
- **(1) 猜招防洩題＋兩段式提示（已補齊）**：
  - 進入猜招（`studyGuessBtn`）自動暫停並隱藏 AI 評估箭頭與勝率、`cancelSearch()` 並鎖定 `#evalBtn`；退出猜招、點擊「從此步開打（`studyPlayFromHereBtn`）」或切換棋譜（`enterStudyGame`）自動恢復原評估狀態與運算。
  - 猜招區新增「💡 提示」（`#studyHintBtn`）：第 1 下標示起點虛線圈（盤面棋子琥珀色虛線圈；打入題則於持駒台標示 `.is-hint-source` 虛線框），第 2 下顯示正解虛線箭頭（打入題標示落點虛線圈）。
  - 新增純命中率統計列（`#studyGuessStats`）：僅「一次猜對且未使用提示」計入純命中，使用提示另計次（不灌水純命中率），並於 18 語系補齊 `studyHint` / `studyGuessStats`。
- **(2) 內建歷史經典名局完整性核對（已核對並修繕）**：
  - 4 套定跡開局與 5 題詰將棋（全數 `checkmate` 結局）通過 `ShogiEngine` 100% 合法步驗證，維持原樣。
  - 3 題 `master` 名局片段（`bogin-breakthrough`、`onigoroshi-trap`、`habu-52-silver`）皆補標 `excerpt: true` 及多語「（精彩片段）／(Excerpt)／（ハイライト）」標示；並修正 `habu-52-silver` 原第 5 手送吃金將（`G*1b`）失誤為正確奪金著法 `4b3b`（`▲3二金`）。
- **(3) 棋譜紀錄編號符合將棋慣例（原已符合＋補齊語系與說明）**：
  - 棋譜紀錄（`#moveLog`）與 KIF 匯出原已採將棋傳統 1 起始逐「手」編號（`1.▲7六歩 2.△3四歩…`），與 `zh-TW`/`zh-CN`/`ja` 副標題一致；另補齊其餘 14 語系 `studyStep`／`studyGuess`／`studyGuessRight`／`studyGuessWrong` 在地化翻譯。
- **(4) 引擎棋力宣稱誠實專業（已修繕 18 語系＋README）**：
  - 清除 14 語系 `helpLevels` 殘留之舊版 Pure-JS 英文文案，全 18 語系與 `README.md` 統一改為誠實引擎規格與實際變因表述：Lv.1–Lv.5 承繼校準輕量 JS 引擎（零冷啟動）、Lv.6 與「◎ 評估」運行單執行緒 **YaneuraOu NNUE（SuishoPetite）** WASM（32 MB USI 置換表、關閉內建開局庫、Lv.6 限時 1.2s、評估 450/1200/2800 ms，實際棋力隨裝置單核效能與思考時間而異），無任何誇大 ELO 宣稱。
- **(5) 首次預設難度改為新手友善 Lv.2（已修繕）**：
  - `config.js` 與 `app.js` 預設難度由 `6`/`3` 調整為 `2`（Lv.2 輕鬆切磋），並保留 `localStorage` 記住使用者上次選擇。

## 本輪（v004）驗證結果（全數 PASS）
- `node tools/offline.mjs`：重建 `offline.html` 成功。
- `node --test tools/verify.mjs tests/shogi-master.test.mjs`：**21/21 PASS**（含新增 R106 五大項自動化驗證）。
- `node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs shogi-master`：**0 error(s), 0 warn(s)**。
- `node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs shogi-master`：**5/5 gates PASS**。
- 無頭 Edge CDP 實機 E2E 驗證：預設 Lv.2 與重整記憶、`studyGuessMode` 鎖定評估防洩題與退出／接手／換局自動恢復、兩段式盤面與持駒打入提示、純命中率不灌水、`390×844` 手機零溢位、`file:///.../offline.html` 載入 `v004` 與預設 Lv.2 全數通過（0 runtime exception）。

### v003 評審修繕摘要（歷史紀錄）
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
- **單向同步提醒**：v002～v004 修改直接做在 `shogi-master`；下次若由 `../shogi` 執行 `node tools/sync-ui.mjs`，**務必先將相關變更合入 `../shogi`** 以免覆蓋。
- **待使用者確認**：本輪 v004 工作區修改尚未 `git commit` 或推送 GitHub（待使用者確認「要不要 git & gh？」）。
- **實機待測項目**：實機 iOS Safari / Android Chrome 原生系統分享面板與觸控手感待遠端發布後抽檢。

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

## v006 回歸檢查

切桌時撤銷單人 AI，防止舊局干預新局。R252 檢查局面與控制權，保留正常單人回合。

## 2026-12-29 · wave5 SHOGI-MASTER-P2-001

已修正「844 橫向棋盤縮到每格約 11px」。Chrome 本機與離線版回測及專案驗證 16 項通過，靜態檢查無新增項目。v007 僅本機預覽，未提交、未發布。

## 2026-12-29 · wave5 補驗 SHOGI-MASTER-P2-001

已修正「844 橫向棋盤縮到每格約 11px」。短橫向的持駒列和控制項改在棋盤右側，評估軸向同步。844、859、860、932 寬均驗證棋盤兩角命中。Chrome 本機與離線版回測及專案驗證 16 項通過，靜態檢查無新增項目。v007 僅本機預覽，未提交、未發布。

## T5 靜態回測 · v007

已處理 moreapps-id-nonstandard。Chrome 網頁與離線版、專案測試 16 項及 strict 通過。沿用本機候選，未提交、未發布。

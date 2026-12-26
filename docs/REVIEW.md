# 產品評審團審查意見：`shogi-master`

> 修繕進度：已於 v003 完成 Top 3 與關鍵 Bug 修繕
> 審閱日期：2026-12-26｜審閱模式：多觀點產品評審團（唯讀審閱，未修改任何程式碼）
> 綜合評分：**82 / 100**（🟡 75-89 堪用待打磨）｜美學 86 · 介面合理性 76 · 極簡 75 · 傳播 80 · 護城河 92
> 一句總評：引擎強到像裝了職業棋士大腦的單檔離線將棋，但線上認輸鈕根本沒接線、新局鍵會無預警拆房，且手機首屏塞進太多下拉把棋盤壓到每格只剩 32.7px。

---

## 1. 一句總評與五維短評

- **總評**：`82 / 100`（`🟡 75-89 堪用待打磨`）——底層將棋引擎與單檔離線 YaneuraOu NNUE WASM 實力堪稱怪物級，但前端殘留數個「有 HTML 沒接線」的假控件與 P2P 斷鏈，且主畫面把低頻語系與兩顆評估下拉硬塞進手機首屏，逼得 9×9 棋盤被壓縮到每格僅 32.7px。

| 評審維度 | 分數 | 一句短評 |
| --- | :---: | --- |
| 🎨 美學與視覺氣質 | **86** | 和紙米白、抹茶綠與五角立體將棋駒質感極佳，唯手機版棋盤被上下工具列夾扁、殘局微調鍵僅 22px。 |
| 🖐️ 介面合理性與流程 | **76** | 基礎下棋順暢，但藏有 4 個真斷鏈：線上無認輸／和棋按鈕、平板面對面選項無作用、新局鍵會無預警踢出雙人房、入玉宣告未同步 P2P。 |
| ✂️ KISS 與極簡克制 | **75** | 首屏零遮罩 1 秒可開戰，但主畫面常駐 `#language` 與未開啟評估就先佔位的兩個小選單（`#evalSelfSelect`／`#evalOpponentSelect`）。 |
| 🚀 傳播力與分享設計 | **80** | 獨立 `#quickShareBtn`＋本地 SVG QR＋SFEN 盤面連結＋觀戰連結齊備，但分享圖示略像郵件轉寄，且缺乏「出題挑戰」文案包裝。 |
| 🛡️ 差異化與技術護城河 | **92** | 免 COOP/COEP 的單執行緒 YaneuraOu NNUE WASM 單檔離線跑＋L1–L5 即時切換＋對手等級校準勝率＋二歩／打歩詰／入玉完整規則，護城河極深。 |

---

## 2. 七問直擊

### 1. 賣點是什麼？誰在什麼情境下最受益？
- **核心賣點**：**「零安裝、連飛航模式都能打的職業級本將棋教練盤」**。靠 `LiteAI`（Lv.1–Lv.5 零冷啟動）搭單執行緒 `YaneuraOu NNUE` WASM（Lv.6 特級大師與 MultiPV 評估），外加 12 題定跡／詰將棋打譜與雙人 P2P。
- **最受益對象**：通勤／離線想隨時下一盤的將棋愛好者、需要即時看 MultiPV 箭頭與依對手強度換算勝率的進階學習者，以及想帶着單一 HTML 檔直接開盤的朋友。

### 2. 功能有達到宣稱嗎？（功能核實）
核心棋規（二歩、打歩詰、連續王手千日手、27 點入玉宣告、500 手持將棋）與 AI／打譜／SFEN·KIF·CSA 解析皆有紮實實作，但比對 `index.html`、`app.js`、`ai.js` 與 `pvp.js` 後，抓出 **6 處具體半成品或漏接邏輯**：

1. **孤兒元件 `#pvpDrawResignBar` 與 `#pvpOppAssistBar`（`index.html` L74–83 vs `app.js` 全檔）**：
   - `index.html` 明確寫了「提和（`#pvpBarDrawBtn`）／認輸（`#pvpBarResignBtn`）／取消（`#pvpBarCancelBtn`）」整條操控列與 `#pvpOppAssistBar`，但 `app.js` **從頭到尾零引用、零綁定事件、也從不顯示**。結果就是：對方送來 `req_draw`／`resign` 時 `handlePvpMessage` 會處理，但**你自己完全找不到按鈕可以認輸或提和**！
2. **「面對面（平板）」是假選項（`index.html` L48 vs `app.js` L1423–1429）**：
   - `#localOrientSelect` 提供 `face`（面對面）、`same`（同方向）、`flip`（自動翻轉），但 `app.js` 只處理 `localOrient === 'flip'`，`face` 與 `same` 行為 100% 完全一樣（上方的後手駒台、狀態列與棋子都沒有針對面對面做任何區隔調整）。
3. **「↺ 新局」在雙人／連線模式下會無預警毀局跳回打 AI（`app.js` L1506–1513）**：
   - 在 `local`（本機雙人）或 `online`（P2P 連線）模式按 `#newGameQuickBtn` → 點先手或後手，會無條件執行 `startFreshGame('ai', ...)`，直接關閉 P2P 房間並強制切換回單人對 AI，連確認視窗都沒有。
4. **P2P 連線中的「入玉宣告」只改自己本地畫面（`app.js` L1445–1452）**：
   - `#impasseBtn` 按下後只改本地 `states[viewPly]` 與 `localStorage`，完全沒有 `pvpSession.send(...)`，造成自己看到「入玉勝利」，對手與觀戰者畫面卻停在原地。
5. **P2P「電腦輔助等級上限」對 YaneuraOu WASM 無效（`ai.js` L250–285 vs `pvp.js` L50–56）**：
   - `BoardPvP.assistCapToEvalOptions(1)` 回傳 `{ maxDepth: 2, timeMs: 320 }`，但 `ai.js` 的 `evaluatePositionAsync` 只讀取 `timeMs`，**完全忽略 `maxDepth` 與 `selfLevel`**；在 WASM 跑 320ms NNUE 照樣能搜到 8–12 層（約 2500+ 分棋力），讓房主設定的「輔助上限 Lv.1」形同虛設。
6. **其他小漏洞**：
   - **YaneuraOu 搜不到千日手歷史（`ai.js` L219）**：`position sfen ${sfen}` 未帶入先前的 `moves`，Lv.6 在均勢或劣勢重複局面時無法避開千日手或連續王手犯規。
   - **快速切換無中斷機制（`ai.js` L200–224）**：開啟「◎ 評估」下棋或連按悔棋／換邊時，舊的 `runUsiSearch` 無法發送 `stop` 取消，只能排隊等前一個 450ms–2800ms 搜尋跑完。
   - **匯出／匯入小錯愕（`app.js` L1402 vs `engine.js` L1018）**：`#ioExportArea` 把「當前盤面 SFEN」與「整局 KIF」塞在同一個文字框；若使用者整段複製貼回 `#ioImportArea`，`parseRecord` 會優先吃到第一行的單盤 SFEN 而忽略底下整串 KIF 手順。
   - **殘局設盤「22×22px」過小按鈕（`style.css` L329）**：進入 `#setupBar` 後，上下駒台的加減按鈕 `.hand-setup-ctrl button` 只有 `22px × 22px`，觸控極易誤按。

### 3. 操作方式、任務流程與介面配置合理且最佳化了嗎？
- **主流程「打開 → 落子 → 評估／悔棋 → 分享／新局」**：
  - 優點：開站即戰、落子綠點／吃子框提示明確、升變有原生 `#promoDialog` 決策、上方 `#moveLog` 可隨時點手數時光回溯並從該手分岐開新線。
  - **關鍵痛點 1（手機棋盤被擠縮）**：在 `390×844` 手機螢幕上，為了讓底下 **3 整排** `.action-bar` 同時塞進一屏，`style.css` 將 `.board-wrap` 限制為 `max-width: 342px`。換算 SVG `viewBox 460` 內的 `CELL_W=44`，**每一格棋盤只剩 `32.7px × 35.7px`**，明顯低於 44px 觸控舒適底線，高密度 9×9 下棋很容易按歪。
  - **關鍵痛點 2（本機雙人點「規則」看見連線大廳）**：在 `local` 模式按頂部 `#pvpRulesBtn` 會打開 `#pvpDialog`，但彈窗上半部是「建立房間／加入房間／觀戰」，真正要改的「悔棋／輔助規則」反而被擠在分隔線下方。
  - **關鍵痛點 3（棋譜卡片缺說明與語系殘留）**：`#studyDialog` 列表只顯示標題與「`18 moves`」（硬編碼英文 `moves`），看不到 `desc` 介紹，得點進棋局才知道這題講什麼。

### 4. KISS 了嗎？最簡了嗎？
- **做得好的地方**：無教學遮罩、無登入牆、低頻工具（打譜、設盤、KIF/CSA 匯出入、棋子字體切換）皆妥善收進 `#menuDialog` 與 `#helpDialog`。
- **還不夠 KISS 的地方**：
  1. **主畫面常駐 2 顆低頻下拉**：`#evalSelfSelect`（快速／深度／極限）與 `#evalOpponentSelect`（對手 Lv.X）在「◎ 評估」**還沒打開時**就一直佔據 `.action-bar` 第二排，初學者根本不知道那兩個下拉在調什麼。
  2. **頂部擠進 `#language`**：語系屬於設定一次就很少動的選項，在手機寬度把 `.top-controls` 撐成第二排，間接吃掉棋盤高度。
  3. **行動列按鈕缺乏主次層級**：底排 7 個主要控件（`悔棋`、`前進`、`換邊`、`評估` + 2 下拉、`新局`、`模式`）全用同一套白底框，沒有視覺引導。

### 5. 有更好的做法嗎？
1. **讓「評估細項」按需展開**：未開啟「◎ 評估」時，`.action-bar` 第二排或可合併精簡，只在 `evalActive === true` 時展開「快速／深度／極限」與「假想對手強度」兩顆微調膠囊；甚至將「換邊」收進棋盤旁小浮動／狀態列，把底部行動列從 3 排縮成 **2 排**，手機棋盤就能立刻放大回 `~374px`（每格約 `35.8px`），手感和視覺瞬間爽一倍。
2. **補齊「認輸／提和」與真正保護誤觸的新局流**：在 `online` / `local` 模式於 `#playBar` 或頂部狀態列提供明確的「認輸／提和」入口接上既有 `#pvpDrawResignBar`；按 `#newGameQuickBtn` 時若在 `local` 就重開雙人局，若在 `online` 或對局進行中應先確認，避免一鍵毀掉整盤與房間。

---

## 3. 六大評審犀利點評

- **🎨 美學與視覺總監**：和紙底色配五角木駒的立體微投影非常有日本將棋道場的安靜氣質，但 `#pvpRoomBadge` 裡的 `👁` 算偷渡 emoji，且設盤模式那一排 `22×22px` 駒台加減鈕像臨時拼上去的工程表格。
- **🖐️ 互動／流程與介面合理性審查員**：`#pvpDrawResignBar` 寫在 HTML 卻完全沒接線、P2P 入玉宣告沒送封包、按「↺ 新局」會直接把連線房間拆掉切回 AI——這三處是實打實的操作斷鏈，發版前必修。
- **✂️ 80/20 減法極簡師**：把 `#language` 跟還沒開評估就一直露臉的 `#evalSelfSelect`／`#evalOpponentSelect` 請出主畫面吧！省下來的一排高度直接還給 9×9 棋盤，手機大拇指才不會一直點到隔壁格。
- **🚀 病毒傳播與分享顧問**：既有 QR Code、原生分享又有 `?sfen=` 盤面直連，基礎設施已經 90 分了；但 `#quickShareBtn` 的右轉箭頭圖示看起來像「重做／轉寄」，而且分享時只丟一條冷冰冰的網址，如果能帶上「第 42 手・勝率 68%」或「詰將棋挑戰」，朋友圈轉發率會高很多。
- **😈 魔鬼代言人**：你都內建了世界級 YaneuraOu NNUE 引擎，結果連千日手歷史都沒餵給它（`position sfen` 缺 `moves`），遇到要避開重複局面的殘局不就傻了？而且 P2P 設定「輔助上限 Lv.1」還照跑 NNUE 320ms，這根本是在作弊吧？
- **🎯 領域／目標族群專家（將棋玩家）**：二歩、打歩詰、27 點入玉宣告、持駒順序（飛角金銀桂香歩）與國際／漢字雙切換都做對了，甚至連羽生流名手跟 1–5 手詰將棋都有，懂棋的人一摸就知道作者有下苦功；就是手機版 `342px` 棋盤對 9×9 來說真的太小了。

> ⚡ **評審衝突點**：**領域專家／棋類憲法派**堅持 `◎ 評估` 與對手實力模型必須在主畫面一眼可調、且「我們提供，使用者可以不用」；**減法極簡師與互動審查員**則認為未開評估前把 2 顆微調下拉常駐在手機拇指熱區，直接犧牲了 9×9 棋盤每格 3px 的點擊面積，兩者應以「開評估後才展開微調選項」折衷調和。

---

## 4. 🏆 Top 3 最該改的高槓桿升級建議

### 🥇 Top 1：修補「線上認輸／提和斷鏈」＋「新局防誤拆房」（投入小 × 止損極高）
- **位置與元素**：`#pvpDrawResignBar`（`index.html` L76）、`#newGameQuickBtn` / `#newSenteBtn` / `#newGoteBtn`（`app.js` L1506–1513）、`#impasseBtn`（`app.js` L1445）。
- **具體改法**：
  1. 在 `online`（與 `local`）模式下提供觸發鈕顯示 `#pvpDrawResignBar`，接上 `#pvpBarDrawBtn`（發 `req_draw`）、`#pvpBarResignBtn`（確認後發 `resign` 並判負）與 `#pvpBarCancelBtn`；順手清理無用的 `#pvpOppAssistBar`。
  2. `#newGameQuickBtn` 在 `local` 模式應開出重開本機雙人局（而非強制跳回 `ai`）；在 `online` 已連線或已走多手時加上二次確認，避免誤觸毀掉整盤或斷開房間。
  3. `#impasseBtn` 宣告成功時，在 `online` 模式下同步發送 `{ type: 'impasse' }` 並廣播觀戰者。

### 🥈 Top 2：收納未啟用的評估下拉與語系，釋放手機 9×9 棋盤點擊面積（投入小 × 手感爽度暴增）
- **位置與元素**：`#evalSelfSelect`、`#evalOpponentSelect`（`index.html` L117–118）、`#language`（L52）、`.board-wrap`（`style.css` L495）。
- **具體改法**：
  1. 在 `evalActive === false` 時隱藏 `#evalSelfSelect` 與 `#evalOpponentSelect`，點擊「◎ 評估」啟動後才展開；`#language` 移入 `#menuDialog`（或頂部縮為簡短語碼鈕如 `繁中`），消除手機頂部雙排換行。
  2. 把省下的垂直高度還給 `.board-wrap`，讓 `390×844` 手機版的棋盤寬度從 `342px` 放寬至 `370px+`（單格從 32.7px 提升至 35.5px+），大幅降低 9×9 誤觸率。

### 🥉 Top 3：把假選項與引擎細節補圓滿（`face` 模式、KIF 貼上優先序、評估防卡頓）（投入中 × 專業度封頂）
- **位置與元素**：`#localOrientSelect` (`face`)、`#ioExportArea` / `parseRecord()`（`engine.js` L1018）、`ai.js` `runUsiSearch`。
- **具體改法**：
  1. `localOrient === 'face'` 時將 `#komadaiTop` 與對家提示微調為 180° 倒置（或若無意實作面對面倒置 UI，就直接移除 `face` 選項，別留假控件）。
  2. `parseRecord()` 若偵測到開頭同時有單盤 SFEN 與完整 KIF（正是 `#ioExportArea` 輸出格式），應提示或優先解析完整手順；`ai.js` 傳入 `position startpos moves ...`（或初始 SFEN + moves）讓 YaneuraOu 看懂千日手，並於切換手數／取消評估時發送 `stop` 與真正以 `LiteAI` 執行低等級 `assistCap`。

---

## 5. 💎 最值得保留、千萬別改壞的原亮點

1. **單執行緒 YaneuraOu NNUE WASM ＋ 零冷啟動 `lite-ai.js` 雙引擎架構**：不用 `SharedArrayBuffer` / COOP / COEP 就能在瀏覽器與單檔 `offline.html` 跑出特級大師棋力與 MultiPV 實時箭頭，L1–L5 又保持毫秒級即時回應，這是整支產品最硬核的靈魂。
2. **「假想對手強度」勝率換算模型（`#evalOpponentSelect` + `scoreToWinPct`）**：不只顯示客觀職業勝率，還能依你正在打的 Lv.1–Lv.6 對手校準真實期待勝率，極度貼合自學練棋需求。
3. **極致克制的和風棋具視覺與防禦性工程底線**：和紙米色、五角木駒陰影、SVG 向量棋盤、18 語系全本地化、`schemaVersion: 1` 本地存檔防護與 `#errorRescueBanner` 逃生列，既有匠氣又有產品穩定度。

---

## 6. 📋 給開發窗口的討論起手式（精準改版指令）

> 我們剛完成 `shogi-master (v002)` 的深度評審，引擎與視覺基底非常強（82 分），但抓出幾處「HTML 有做、JS 沒接」或手機版空間被吃掉的高優先問題，建議按這 3 步收斂到 90+ 精品：
> 1. **先補齊雙人模式斷鏈與防呆**：把 `index.html` 既有的 `#pvpDrawResignBar`（認輸／提和／取消）接到 `app.js` 的 `online`/`local` 流程中（並清理沒用到的 `#pvpOppAssistBar`）；修正 `online` 下 `#impasseBtn` 沒發送 P2P 同步訊息的問題；修正 `#newGameQuickBtn` 在 `local`/`online` 誤觸會直接關房並強制切回 `ai` 模式的行為（`local` 重開雙人局、`online`/對局中先確認）。
> 2. **幫手機首屏減負、放大 9×9 棋盤**：將 `#evalSelfSelect` 與 `#evalOpponentSelect` 改為「開啟 `◎ 評估` 後才展開」，並評估把 `#language` 收進 `#menuDialog`（或縮窄頂部），把省出的垂直高度還給 `.board-wrap`，讓手機 `390×844` 棋盤突破 `342px` 限制、減少 9×9 誤觸；同時把設盤模式 `.hand-setup-ctrl button` 從 `22×22px` 放大至適合觸控的尺寸，移除 `#pvpRoomBadge` 的 `👁` emoji 改用文字或 SVG。
> 3. **清理假選項與引擎小瑕疵**：確認 `#localOrientSelect` 的 `face`（面對面）是否要真實旋轉上方駒台，否則移除該選項；在 `ai.js` 的 `runUsiSearch` 帶入走法歷史以辨識千日手，並讓 P2P `assistCap <= 5` 確實尊重等級上限（改走 `LiteAI`）而非一律跑 NNUE 320ms。
> ※ 提醒：`shogi-master` 採單向同步，改版定案後請記得同步評估是否回流 `../shogi`（`v002` 變更亦同）。

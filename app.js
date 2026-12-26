'use strict';

// Shogi (Japanese Chess) Application Controller
// Aligned with xiangqi baseline UI + Shogi Komadai (hand racks), Promotion modal,
// Nyugyoku Impasse Declaration, Study/Tsume-Shogi, Endgame Setup, SFEN/KIF/CSA I/O,
// Online P2P + Spectators, and opponentLevel-aware Evaluation.

(() => {
  const E = ShogiEngine;
  const AI = ShogiAI;
  const C = ShogiClassics;
  const CFG = typeof ShogiConfig !== 'undefined' ? ShogiConfig : {
    id: 'shogi', publicUrl: 'https://peterkuo.github.io/shogi/', shortUrlLabel: 'peterkuo.github.io/shogi',
    downloadPrefix: 'shogi', levels: [1, 2, 3, 4, 5, 6], defaultLevel: 2
  };
  const STORAGE_KEY = 'taione:' + CFG.id + ':v1';
  const SCHEMA_VERSION = 1;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const LANG_NAMES = {
    en: 'English', 'zh-TW': '繁體中文', 'zh-CN': '简体中文', ja: '日本語', ko: '한국어',
    es: 'Español', pt: 'Português', fr: 'Français', de: 'Deutsch', it: 'Italiano',
    ru: 'Русский', tr: 'Türkçe', ar: 'العربية', hi: 'हिन्दी', bn: 'বাংলা',
    id: 'Bahasa Indonesia', vi: 'Tiếng Việt', th: 'ไทย'
  };

  // Board SVG geometry (460 x 500, 9x9 rectangular Shogi cells 44 x 48)
  const CELL_W = 44;
  const CELL_H = 48;
  const BOARD_X = 24;
  const BOARD_Y = 34;
  const BOARD_W = CELL_W * 9; // 396
  const BOARD_H = CELL_H * 9; // 432

  // App state
  let langPref = 'auto';
  let currentLang = 'en';
  let level = CFG.defaultLevel || 2;
  let pieceStyle = 'kanji'; // 'kanji' | 'intl'
  let mode = 'ai'; // 'ai' | 'local' | 'online' | 'spectate' | 'study' | 'setup'
  let humanSide = 'b'; // 'b' (Sente) or 'w' (Gote)
  let flipped = false; // true = Gote at bottom
  let localOrient = 'same'; // 'same' | 'face' | 'flip'

  // Game timeline (supports full Undo / Forward / click-to-jump / branching)
  let initialSfen = E.INITIAL_SFEN;
  let states = [E.createInitialState()];
  let moves = []; // array of move objects, length = states.length - 1
  let viewPly = 0; // index into `states`

  // Selection & pending promotion
  let selectedSq = -1;
  let selectedHandPt = 0;
  let legalMovesCache = [];
  let pendingPromo = null; // { from, to, moves: [proMove, unproMove] }

  // AI & Evaluation state
  let aiBusy = false;
  let aiToken = 0;
  let evalActive = false;
  let evalToken = 0;
  let evalProfile = 'fast';
  let evalOppOverride = 'auto'; // 'auto' | '1'..'6'
  let lastEval = null;

  // Study state
  let studyGame = null;
  let studyReturnSnapshot = null;
  let studyAutoTimer = null;
  let studyGuessMode = false;
  let evalPausedByGuess = false;
  let guessHintStage = 0; // 0 = none, 1 = source circle/hand, 2 = full answer arrow/target
  let guessHintUsedThisStep = false;
  let guessWrongThisStep = false;
  let guessPureHits = 0;
  let guessTotalSteps = 0;
  let guessHintCount = 0;
  let studyCategory = 'all';

  function resetGuessStep() {
    guessHintStage = 0;
    guessHintUsedThisStep = false;
    guessWrongThisStep = false;
  }

  function exitGuessMode({ restoreEval = true } = {}) {
    studyGuessMode = false;
    resetGuessStep();
    const shouldRestore = restoreEval && evalPausedByGuess;
    evalPausedByGuess = false;
    if (shouldRestore) evalActive = true;
    return shouldRestore;
  }

  function getExpectedStudyMove(st) {
    if (mode !== 'study' || !studyGame || viewPly >= studyGame.moves.length) return null;
    const expectedUsi = studyGame.moves[viewPly];
    return expectedUsi ? E.usiToMove(st, expectedUsi) : null;
  }

  // Setup state
  let setupBoard = null;
  let setupHands = null;
  let setupTurn = 'b';
  let setupSelectedPiece = 1; // signed piece code, or 0 for erase, or 'flip'
  let setupTool = 'place'; // 'place' | 'erase' | 'flip'

  // Online P2P state
  let pvpSession = null;
  let pvpRole = null; // 'host' | 'guest' | 'spectator'
  let pvpMySide = 'b';
  let pvpRoomCode = '';
  let pvpRules = BoardPvP.defaultRules();
  let pvpPendingRequest = null; // { type: 'undo'|'draw'|'rules', payload }
  let pvpWaitingConsent = false;
  let pvpSpectatorCount = 0;
  let resignConfirmTimer = null;

  function resetResignConfirm() {
    if (resignConfirmTimer) { clearTimeout(resignConfirmTimer); resignConfirmTimer = null; }
    const btn = $('pvpBarResignBtn');
    if (btn) {
      delete btn.dataset.confirm;
      btn.textContent = t('pvpResign');
    }
  }

  // DOM helpers
  const $ = id => document.getElementById(id);

  function t(key, vars = null) {
    const pack = messages[currentLang] || messages.en;
    let str = pack[key] || messages.en[key] || key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replaceAll('{' + k + '}', String(v));
      }
    }
    return str;
  }

  function currentState() {
    return states[viewPly];
  }

  function isViewingLatest() {
    return viewPly === states.length - 1;
  }

  // Toast near trigger button (Top-layer popover="manual", ~1.8s fade-out, zero layout shift)
  let toastTimer = null;
  let toastFadeTimer = null;
  function showToast(text, anchorEl = null) {
    const el = $('appToast');
    if (!el) return;
    clearTimeout(toastTimer);
    clearTimeout(toastFadeTimer);
    el.classList.remove('is-leaving');
    el.textContent = text;
    try {
      if (el.matches(':popover-open')) el.hidePopover();
      el.showPopover();
    } catch {
      el.style.display = 'block';
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let x = vw / 2 - el.offsetWidth / 2;
    let y = vh - 70;
    if (anchorEl && anchorEl.getBoundingClientRect) {
      const r = anchorEl.getBoundingClientRect();
      x = Math.max(10, Math.min(vw - el.offsetWidth - 10, r.left + r.width / 2 - el.offsetWidth / 2));
      y = r.top - el.offsetHeight - 8;
      if (y < 10) y = Math.min(vh - el.offsetHeight - 10, r.bottom + 8);
    }
    el.style.left = Math.round(x) + 'px';
    el.style.top = Math.round(y) + 'px';
    toastFadeTimer = setTimeout(() => {
      el.classList.add('is-leaving');
    }, 1550);
    toastTimer = setTimeout(() => {
      try { if (el.matches(':popover-open')) el.hidePopover(); } catch { el.style.display = 'none'; }
      el.classList.remove('is-leaving');
    }, 1800);
  }

  async function copyText(text, anchorEl = null) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await Promise.race([
          navigator.clipboard.writeText(text),
          new Promise((_, rej) => setTimeout(() => rej(new Error('clipboard-timeout')), 300))
        ]);
        showToast(t('shareCopied'), anchorEl);
        return true;
      }
    } catch {}
    // Fallback 1: execCommand('copy') inside the active modal (so top-layer inert never blocks selection).
    try {
      const host = document.querySelector('dialog[open]') || document.body;
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.left = '-9999px';
      host.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand && document.execCommand('copy');
      ta.remove();
      if (ok) {
        showToast(t('shareCopied'), anchorEl);
        return true;
      }
    } catch {}
    // Fallback 2: visible readonly input row (and highlight visible share URL if inside an open modal)
    const activeDlg = document.querySelector('dialog[open]');
    if (activeDlg && activeDlg.id === 'shareDialog' && $('shareUrlLabel') && window.getSelection) {
      try {
        const range = document.createRange();
        range.selectNodeContents($('shareUrlLabel'));
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      } catch {}
    }
    const row = $('copyFallbackRow');
    const inp = $('copyFallbackInput');
    if (row && inp) {
      $('copyFallbackLabel').textContent = t('shareCopyLink');
      inp.value = text;
      row.hidden = false;
      if (!activeDlg) {
        inp.focus();
        inp.select();
      }
    }
    return false;
  }

  function renderQrInto(container, url) {
    if (!container) return;
    container.innerHTML = '';
    if (typeof QrEncode === 'function') {
      try {
        const svgStr = QrEncode(url, 'svg', { border: 2 });
        container.innerHTML = svgStr;
      } catch {}
    }
  }

  // Persistence (versioned schema + safe fallback on corrupted JSON or restricted storage)
  function saveLocal() {
    try {
      const payload = {
        schemaVersion: SCHEMA_VERSION,
        langPref, level, pieceStyle, localOrient,
        mode: (mode === 'online' || mode === 'spectate' || mode === 'setup') ? 'ai' : mode,
        humanSide, initialSfen,
        movesUsi: moves.map(m => E.moveToUsi(m)),
        viewPly
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {}
  }

  function loadLocal() {
    let raw = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch {
      return;
    }
    if (!raw) return;
    let d = null;
    try {
      d = JSON.parse(raw);
    } catch {
      try { localStorage.removeItem(STORAGE_KEY); } catch {}
      return;
    }
    if (!d || typeof d !== 'object' || Array.isArray(d)) {
      try { localStorage.removeItem(STORAGE_KEY); } catch {}
      return;
    }
    // Seamlessly accept legacy records without schemaVersion (migrated on next save).
    const ver = Number(d.schemaVersion) || 0;
    if (ver > SCHEMA_VERSION) return;
    if (typeof d.langPref === 'string' && (d.langPref === 'auto' || messages[d.langPref])) langPref = d.langPref;
    if (Number.isInteger(Number(d.level)) && Number(d.level) >= 1 && Number(d.level) <= 6) level = Number(d.level);
    if (d.pieceStyle === 'kanji' || d.pieceStyle === 'intl') pieceStyle = d.pieceStyle;
    if (d.localOrient === 'same' || d.localOrient === 'face' || d.localOrient === 'flip') localOrient = d.localOrient;
    if (d.humanSide === 'b' || d.humanSide === 'w') humanSide = d.humanSide;
    if (d.mode === 'ai' || d.mode === 'local') mode = d.mode;
    if (typeof d.initialSfen === 'string' && Array.isArray(d.movesUsi)) {
      const parsed = loadFromSfenAndUsi(d.initialSfen, d.movesUsi);
      if (parsed) {
        viewPly = Math.max(0, Math.min(states.length - 1, Number(d.viewPly) || states.length - 1));
      }
    }
  }

  function loadFromSfenAndUsi(sfen, usiList) {
    try {
      let st = E.fromSfen(sfen);
      const newStates = [st];
      const newMoves = [];
      for (const u of usiList) {
        const m = E.usiToMove(st, u);
        if (!m) break;
        newMoves.push(m);
        st = E.applyMove(st, m, { trusted: true });
        newStates.push(st);
      }
      initialSfen = sfen;
      states = newStates;
      moves = newMoves;
      viewPly = states.length - 1;
      return true;
    } catch {
      return false;
    }
  }

  // Language & UI labels
  function resolveLanguage() {
    const urlLang = new URLSearchParams(location.search).get('lang');
    if (urlLang && messages[urlLang]) return urlLang;
    if (langPref !== 'auto' && messages[langPref]) return langPref;
    return detectLanguage(navigator.languages, navigator.language);
  }

  function populateSelectors() {
    const langSel = $('language');
    if (langSel) {
      langSel.innerHTML = '';
      const autoOpt = document.createElement('option');
      autoOpt.value = 'auto';
      autoOpt.textContent = t('autoLang');
      langSel.appendChild(autoOpt);
      for (const code of Object.keys(messages)) {
        const opt = document.createElement('option');
        opt.value = code;
        opt.textContent = LANG_NAMES[code] || code;
        langSel.appendChild(opt);
      }
      langSel.value = langPref;
    }

    const lvSel = $('levelSelect');
    if (lvSel) {
      lvSel.innerHTML = '';
      for (const lv of CFG.levels) {
        const opt = document.createElement('option');
        opt.value = String(lv);
        opt.textContent = t('level' + lv);
        lvSel.appendChild(opt);
      }
      lvSel.value = String(level);
    }

    const evalSelfSel = $('evalSelfSelect');
    if (evalSelfSel) {
      evalSelfSel.innerHTML = '';
      for (const [k, tk] of [['fast', 'evalFast'], ['deep', 'evalDeep'], ['ultra', 'evalUltra']]) {
        const opt = document.createElement('option');
        opt.value = k;
        opt.textContent = t(tk);
        evalSelfSel.appendChild(opt);
      }
      evalSelfSel.value = evalProfile;
    }

    const evalOppSel = $('evalOpponentSelect');
    if (evalOppSel) {
      evalOppSel.innerHTML = '';
      const autoOpt = document.createElement('option');
      autoOpt.value = 'auto';
      autoOpt.textContent = mode === 'ai'
        ? t('evalOpponentPrefix', { lv: 'Lv.' + level })
        : t('evalObjective');
      evalOppSel.appendChild(autoOpt);
      for (let i = 1; i <= 6; i++) {
        const opt = document.createElement('option');
        opt.value = String(i);
        opt.textContent = i === 6 ? t('evalObjective') : t('evalOpponentPrefix', { lv: 'Lv.' + i });
        evalOppSel.appendChild(opt);
      }
      evalOppSel.value = evalOppOverride;
    }

    const psSel = $('pieceStyleSelect');
    if (psSel) psSel.value = pieceStyle;
  }

  function applyTexts() {
    currentLang = resolveLanguage();
    document.documentElement.lang = currentLang;
    document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
    document.title = t('appTitle');
    document.querySelectorAll('[data-text]').forEach(el => {
      const key = el.getAttribute('data-text');
      if (key) el.textContent = t(key);
    });
    document.querySelectorAll('[data-html]').forEach(el => {
      const key = el.getAttribute('data-html');
      if (key) el.innerHTML = t(key);
    });
    document.querySelectorAll('[data-placeholder]').forEach(el => {
      const key = el.getAttribute('data-placeholder');
      if (key) el.setAttribute('placeholder', t(key));
    });
    if ($('quickShareBtn')) {
      $('quickShareBtn').setAttribute('aria-label', t('share'));
      $('quickShareBtn').setAttribute('title', t('share'));
    }
    if ($('help')) {
      $('help').setAttribute('aria-label', t('help'));
      $('help').setAttribute('title', t('help') + ' (?)');
    }
    document.querySelectorAll('.icon-close').forEach(btn => {
      btn.setAttribute('aria-label', t('close'));
    });
    if ($('version') && typeof RELEASE !== 'undefined') $('version').textContent = RELEASE;
    populateSelectors();
    renderAll();
  }

  // Piece display label
  function pieceLabel(p) {
    const pt = E.pieceType(p);
    if (pieceStyle === 'intl') return E.INTL_LABEL[pt] || '?';
    if (pt === E.KING && p < 0) return E.KANJI_GOTE_KING;
    return E.KANJI_ONE[pt] || '?';
  }

  function formatMoveLabel(stateBefore, m, prevToSq) {
    return pieceStyle === 'intl' ? E.moveToIntl(stateBefore, m) : E.moveToKif(stateBefore, m, prevToSq);
  }

  // Coordinate mapping respecting `flipped`
  function sqToDisplayRC(sq) {
    const r = (sq / 9) | 0;
    const c = sq % 9;
    return flipped ? { dr: 8 - r, dc: 8 - c } : { dr: r, dc: c };
  }

  function displayRCToSq(dr, dc) {
    const r = flipped ? 8 - dr : dr;
    const c = flipped ? 8 - dc : dc;
    return r * 9 + c;
  }

  function effectiveOpponentLevel() {
    if (evalOppOverride !== 'auto') return Number(evalOppOverride);
    if (mode === 'ai') return level;
    return 6;
  }

  // Render SVG Board
  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  function renderBoard() {
    const svg = $('boardSvg');
    if (!svg) return;
    svg.innerHTML = '';

    const st = mode === 'setup'
      ? { board: setupBoard, hands: setupHands, turn: setupTurn, lastMove: null, winner: null }
      : currentState();

    // Background wood gradient
    const defs = svgEl('defs');
    const grad = svgEl('linearGradient', { id: 'woodGrad', x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
    grad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': '#edd29c' }));
    grad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': '#d6ae6c' }));
    defs.appendChild(grad);

    // Arrowhead marker for Eval best move & Guess hint
    const marker = svgEl('marker', { id: 'evalArrow', markerWidth: '6', markerHeight: '6', refX: '4.5', refY: '3', orient: 'auto' });
    marker.appendChild(svgEl('path', { d: 'M0,0 L6,3 L0,6 Z', fill: 'rgba(56, 87, 74, 0.85)' }));
    defs.appendChild(marker);
    const hintMarker = svgEl('marker', { id: 'hintArrow', markerWidth: '6', markerHeight: '6', refX: '4.5', refY: '3', orient: 'auto' });
    hintMarker.appendChild(svgEl('path', { d: 'M0,0 L6,3 L0,6 Z', fill: 'rgba(194, 109, 0, 0.92)' }));
    defs.appendChild(hintMarker);
    svg.appendChild(defs);

    // Outer wood slab
    svg.appendChild(svgEl('rect', { x: 0, y: 0, width: 460, height: 500, fill: 'url(#woodGrad)' }));
    svg.appendChild(svgEl('rect', { x: BOARD_X - 2, y: BOARD_Y - 2, width: BOARD_W + 4, height: BOARD_H + 4, fill: 'none', stroke: '#5a4222', 'stroke-width': 2.2 }));

    // Coordinates: Files 9..1 along top, Ranks 一..九 along right
    for (let dc = 0; dc < 9; dc++) {
      const fileNum = flipped ? (dc + 1) : (9 - dc);
      const tx = svgEl('text', {
        x: BOARD_X + dc * CELL_W + CELL_W / 2,
        y: BOARD_Y - 10,
        'text-anchor': 'middle',
        'font-size': '13',
        'font-weight': '600',
        fill: '#4d3a1f'
      });
      tx.textContent = String(fileNum);
      svg.appendChild(tx);
    }
    for (let dr = 0; dr < 9; dr++) {
      const rankIdx = flipped ? (8 - dr) : dr;
      const tx = svgEl('text', {
        x: BOARD_X + BOARD_W + 17,
        y: BOARD_Y + dr * CELL_H + CELL_H / 2 + 5,
        'text-anchor': 'middle',
        'font-size': '13',
        'font-weight': '600',
        fill: '#4d3a1f'
      });
      tx.textContent = pieceStyle === 'intl' ? String.fromCharCode(97 + rankIdx) : E.RANK_KANJI[rankIdx];
      svg.appendChild(tx);
    }

    // Last move highlight
    if (st.lastMove) {
      const squares = st.lastMove.drop ? [st.lastMove.to] : [st.lastMove.from, st.lastMove.to];
      for (const sq of squares) {
        if (sq < 0) continue;
        const { dr, dc } = sqToDisplayRC(sq);
        svg.appendChild(svgEl('rect', {
          x: BOARD_X + dc * CELL_W + 1,
          y: BOARD_Y + dr * CELL_H + 1,
          width: CELL_W - 2,
          height: CELL_H - 2,
          fill: 'rgba(218, 165, 32, 0.34)'
        }));
      }
    }

    // Selected square highlight
    if (selectedSq >= 0 && mode !== 'setup') {
      const { dr, dc } = sqToDisplayRC(selectedSq);
      svg.appendChild(svgEl('rect', {
        x: BOARD_X + dc * CELL_W + 1,
        y: BOARD_Y + dr * CELL_H + 1,
        width: CELL_W - 2,
        height: CELL_H - 2,
        fill: 'rgba(56, 87, 74, 0.32)'
      }));
    }

    // King in check glow
    if (mode !== 'setup' && E.isInCheck(st.board, st.turn)) {
      const ksq = E.findKing(st.board, st.turn);
      if (ksq >= 0) {
        const { dr, dc } = sqToDisplayRC(ksq);
        svg.appendChild(svgEl('rect', {
          x: BOARD_X + dc * CELL_W + 1,
          y: BOARD_Y + dr * CELL_H + 1,
          width: CELL_W - 2,
          height: CELL_H - 2,
          fill: 'rgba(181, 43, 39, 0.32)'
        }));
      }
    }

    // Grid lines
    for (let i = 0; i <= 9; i++) {
      const x = BOARD_X + i * CELL_W;
      const y = BOARD_Y + i * CELL_H;
      svg.appendChild(svgEl('line', { x1: x, y1: BOARD_Y, x2: x, y2: BOARD_Y + BOARD_H, stroke: '#5a4222', 'stroke-width': 1 }));
      svg.appendChild(svgEl('line', { x1: BOARD_X, y1: y, x2: BOARD_X + BOARD_W, y2: y, stroke: '#5a4222', 'stroke-width': 1 }));
    }

    // 4 Star points (Hoshi)
    for (const [sc, sr] of [[3, 3], [6, 3], [3, 6], [6, 6]]) {
      svg.appendChild(svgEl('circle', {
        cx: BOARD_X + sc * CELL_W,
        cy: BOARD_Y + sr * CELL_H,
        r: 3,
        fill: '#4d3a1f'
      }));
    }

    // Legal destination markers
    const destSqs = new Set();
    if (mode !== 'setup') {
      if (selectedSq >= 0) {
        for (const m of legalMovesCache) if (!m.drop && m.from === selectedSq) destSqs.add(m.to);
      } else if (selectedHandPt > 0) {
        for (const m of legalMovesCache) if (m.drop === selectedHandPt) destSqs.add(m.to);
      }
    }

    // Pieces
    for (let sq = 0; sq < 81; sq++) {
      const p = st.board[sq];
      const { dr, dc } = sqToDisplayRC(sq);
      const cx = BOARD_X + dc * CELL_W + CELL_W / 2;
      const cy = BOARD_Y + dr * CELL_H + CELL_H / 2;

      if (p !== 0) {
        const isBottomOwner = (p > 0) !== flipped;
        const g = svgEl('g', {
          transform: isBottomOwner
            ? `translate(${cx},${cy})`
            : `translate(${cx},${cy}) rotate(180)`
        });

        // Subtle drop shadow + Pentagonal Shogi Koma polygon
        const shadow = svgEl('polygon', {
          points: '0,-18.5 15,-10.5 18.2,20.8 -18.2,20.8 -15,-10.5',
          fill: 'rgba(58, 40, 18, 0.24)'
        });
        g.appendChild(shadow);

        const poly = svgEl('polygon', {
          points: '0,-20 15,-12 18,19 -18,19 -15,-12',
          fill: '#f7edd4',
          stroke: '#6e5229',
          'stroke-width': 1.35,
          'stroke-linejoin': 'round'
        });
        g.appendChild(poly);

        const inner = svgEl('polygon', {
          points: '0,-18.2 13.4,-11 16.2,17.2 -16.2,17.2 -13.4,-11',
          fill: 'none',
          stroke: 'rgba(255, 252, 240, 0.72)',
          'stroke-width': 0.9,
          'pointer-events': 'none'
        });
        g.appendChild(inner);

        const pt = E.pieceType(p);
        const promoted = E.isPromoted(pt);
        const txt = svgEl('text', {
          x: 0,
          y: pieceStyle === 'intl' ? 7 : 8,
          'text-anchor': 'middle',
          'font-size': pieceStyle === 'intl' ? (promoted ? '14' : '17') : '21',
          'font-weight': '700',
          fill: promoted ? '#b52b27' : '#241f1a',
          'pointer-events': 'none'
        });
        txt.textContent = pieceLabel(p);
        g.appendChild(txt);
        svg.appendChild(g);
      }

      if (destSqs.has(sq)) {
        if (p === 0) {
          svg.appendChild(svgEl('circle', {
            cx, cy, r: 6.5,
            fill: 'rgba(56, 87, 74, 0.55)',
            'pointer-events': 'none'
          }));
        } else {
          svg.appendChild(svgEl('rect', {
            x: BOARD_X + dc * CELL_W + 2,
            y: BOARD_Y + dr * CELL_H + 2,
            width: CELL_W - 4,
            height: CELL_H - 4,
            fill: 'none',
            stroke: '#38574a',
            'stroke-width': 3,
            rx: 4,
            'pointer-events': 'none'
          }));
        }
      }

      // Transparent click hitbox
      const hit = svgEl('rect', {
        x: BOARD_X + dc * CELL_W,
        y: BOARD_Y + dr * CELL_H,
        width: CELL_W,
        height: CELL_H,
        fill: 'transparent',
        cursor: 'pointer'
      });
      hit.addEventListener('click', () => handleSquareClick(sq));
      svg.appendChild(hit);
    }

    // Evaluation best move arrow or drop ring (hidden/suppressed in Guess mode to prevent spoilers)
    if (evalActive && !(mode === 'study' && studyGuessMode) && lastEval && lastEval.topMoves && lastEval.topMoves.length > 0 && mode !== 'setup') {
      const bm = lastEval.topMoves[0].move;
      if (bm) {
        const toRC = sqToDisplayRC(bm.to);
        const tx = BOARD_X + toRC.dc * CELL_W + CELL_W / 2;
        const ty = BOARD_Y + toRC.dr * CELL_H + CELL_H / 2;
        if (bm.drop) {
          svg.appendChild(svgEl('circle', {
            cx: tx, cy: ty, r: 17,
            fill: 'none',
            stroke: 'rgba(56, 87, 74, 0.85)',
            'stroke-width': 3.5,
            'stroke-dasharray': '5 3',
            'pointer-events': 'none'
          }));
        } else {
          const frRC = sqToDisplayRC(bm.from);
          const fx = BOARD_X + frRC.dc * CELL_W + CELL_W / 2;
          const fy = BOARD_Y + frRC.dr * CELL_H + CELL_H / 2;
          svg.appendChild(svgEl('line', {
            x1: fx, y1: fy, x2: tx, y2: ty,
            stroke: 'rgba(56, 87, 74, 0.82)',
            'stroke-width': 5,
            'stroke-linecap': 'round',
            'marker-end': 'url(#evalArrow)',
            'pointer-events': 'none'
          }));
        }
      }
    }

    // Two-stage Guess hint overlay (Stage 1: dashed source circle; Stage 2: dashed answer arrow / drop target)
    if (mode === 'study' && studyGuessMode && guessHintStage > 0) {
      const hm = getExpectedStudyMove(st);
      if (hm) {
        const toRC = sqToDisplayRC(hm.to);
        const tx = BOARD_X + toRC.dc * CELL_W + CELL_W / 2;
        const ty = BOARD_Y + toRC.dr * CELL_H + CELL_H / 2;
        if (!hm.drop) {
          const frRC = sqToDisplayRC(hm.from);
          const fx = BOARD_X + frRC.dc * CELL_W + CELL_W / 2;
          const fy = BOARD_Y + frRC.dr * CELL_H + CELL_H / 2;
          svg.appendChild(svgEl('circle', {
            cx: fx, cy: fy, r: 19,
            fill: 'none',
            stroke: '#c26d00',
            'stroke-width': 3,
            'stroke-dasharray': '5 3',
            'pointer-events': 'none'
          }));
          if (guessHintStage >= 2) {
            svg.appendChild(svgEl('line', {
              x1: fx, y1: fy, x2: tx, y2: ty,
              stroke: 'rgba(194, 109, 0, 0.9)',
              'stroke-width': 4.5,
              'stroke-dasharray': '6 4',
              'stroke-linecap': 'round',
              'marker-end': 'url(#hintArrow)',
              'pointer-events': 'none'
            }));
          }
        } else if (guessHintStage >= 2) {
          svg.appendChild(svgEl('circle', {
            cx: tx, cy: ty, r: 17,
            fill: 'none',
            stroke: '#c26d00',
            'stroke-width': 3.5,
            'stroke-dasharray': '5 3',
            'pointer-events': 'none'
          }));
        }
      }
    }
  }

  // Render Komadai (hand racks)
  function renderKomadai() {
    const topSide = flipped ? 'b' : 'w';
    const botSide = flipped ? 'w' : 'b';
    const topEl = $('komadaiTop');
    if (topEl) topEl.classList.toggle('is-face-top', mode === 'local' && localOrient === 'face');
    renderSingleKomadai(topEl, topSide);
    renderSingleKomadai($('komadaiBottom'), botSide);
  }

  function renderSingleKomadai(container, side) {
    if (!container) return;
    container.innerHTML = '';
    const lbl = document.createElement('span');
    lbl.className = 'komadai-label';
    lbl.textContent = side === 'b' ? t('handLabelSente') : t('handLabelGote');
    container.appendChild(lbl);

    const hands = mode === 'setup' ? setupHands : currentState().hands;
    const myHand = hands[side];

    if (mode === 'setup') {
      for (const pt of E.HAND_TYPES) {
        const wrap = document.createElement('span');
        wrap.className = 'hand-setup-ctrl';
        const minus = document.createElement('button');
        minus.type = 'button';
        minus.textContent = '−';
        minus.onclick = () => {
          if (setupHands[side][pt] > 0) { setupHands[side][pt]--; renderKomadai(); }
        };
        const txt = document.createElement('span');
        txt.textContent = `${pieceStyle === 'intl' ? E.INTL_LABEL[pt] : E.KANJI_ONE[pt]}×${myHand[pt]}`;
        const plus = document.createElement('button');
        plus.type = 'button';
        plus.textContent = '+';
        plus.onclick = () => {
          if (setupHands[side][pt] < E.MAX_PIECE_COUNTS[pt]) { setupHands[side][pt]++; renderKomadai(); }
        };
        wrap.append(minus, txt, plus);
        container.appendChild(wrap);
      }
      return;
    }

    const st = currentState();
    const canDropNow = !st.winner && st.turn === side && canHumanControl(side);
    const hintMove = (mode === 'study' && studyGuessMode && guessHintStage > 0) ? getExpectedStudyMove(st) : null;
    let any = false;
    for (const pt of E.HAND_TYPES) {
      const cnt = myHand[pt];
      if (cnt <= 0) continue;
      any = true;
      const btn = document.createElement('button');
      btn.type = 'button';
      const isHintDrop = Boolean(hintMove && hintMove.drop === pt && st.turn === side);
      btn.className = 'hand-btn' + (selectedHandPt === pt && st.turn === side ? ' selected' : '') + (isHintDrop ? ' is-hint-source' : '');
      btn.disabled = !canDropNow;
      btn.innerHTML = `<span>${pieceStyle === 'intl' ? E.INTL_LABEL[pt] : E.KANJI_ONE[pt]}</span>` +
        (cnt > 1 ? `<span class="hand-count">×${cnt}</span>` : '');
      btn.onclick = () => {
        if (!canDropNow) return;
        selectedSq = -1;
        selectedHandPt = (selectedHandPt === pt) ? 0 : pt;
        renderBoard();
        renderKomadai();
      };
      container.appendChild(btn);
    }
    if (!any) {
      const empty = document.createElement('span');
      empty.className = 'komadai-empty';
      empty.textContent = t('handEmpty');
      container.appendChild(empty);
    }
  }

  function renderMoveLog() {
    const log = $('moveLog');
    if (!log) return;
    log.innerHTML = '';

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'move-chip' + (viewPly === 0 ? ' active' : '');
    startBtn.textContent = '0.';
    startBtn.onclick = () => jumpToPly(0);
    log.appendChild(startBtn);

    let prevTo = -1;
    for (let i = 0; i < moves.length; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'move-chip' + (viewPly === i + 1 ? ' active' : '');
      btn.textContent = `${i + 1}.${formatMoveLabel(states[i], moves[i], prevTo)}`;
      prevTo = moves[i].to;
      btn.onclick = () => jumpToPly(i + 1);
      log.appendChild(btn);
    }
    const active = log.querySelector('.move-chip.active');
    if (active && active.scrollIntoView) {
      active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  function renderStatusAndControls() {
    const st = currentState();
    const badge = $('modeBadge');
    const badgeMap = {
      ai: 'modeAi', local: 'modeLocal', online: 'modeOnline',
      spectate: 'modeSpectate', study: 'modeStudy', setup: 'modeSetup'
    };
    if (badge) badge.textContent = t(badgeMap[mode] || 'modeAi');

    // Top controls visibility
    $('levelSelect').hidden = (mode !== 'ai');
    $('localOrientSelect').hidden = (mode !== 'local');
    $('pvpRulesBtn').hidden = !(mode === 'local' || mode === 'online');
    $('pvpRoomBadge').hidden = !(mode === 'online' || mode === 'spectate');
    if (mode === 'online' || mode === 'spectate') {
      $('pvpRoomBadge').textContent = `#${pvpRoomCode}` + (pvpSpectatorCount > 0 ? ` · ${pvpSpectatorCount}` : '');
    }

    // Mode bars
    $('playBar').hidden = (mode === 'setup');
    $('studyBar').hidden = (mode !== 'study');
    $('setupBar').hidden = (mode !== 'setup');

    // Status text
    const statusEl = $('statusText');
    if (mode === 'setup') {
      statusEl.textContent = t('modeSetup') + ' · ' + t('setupTurn', { side: t(setupTurn === 'b' ? 'sente' : 'gote') });
    } else if (st.winner) {
      if (st.winner === 'draw') {
        statusEl.textContent = st.reason === 'sennichite' ? t('drawSennichite')
          : st.reason === 'jishogi' ? t('drawJishogi') : t('drawAgreement');
      } else {
        const wName = t(st.winner === 'b' ? 'sente' : 'gote');
        const map = {
          checkmate: 'winCheckmate', stalemate: 'winStalemate',
          perpetual_check: 'winPerpetual', impasse_win: 'winImpasse', resign: 'winResign'
        };
        statusEl.textContent = t(map[st.reason] || 'winCheckmate', { winner: wName });
      }
    } else if (aiBusy) {
      statusEl.textContent = t('aiThinking');
    } else {
      const turnStr = st.turn === 'b' ? t('turnSente') : t('turnGote');
      const chk = E.isInCheck(st.board, st.turn) ? ' · ' + t('inCheck') : '';
      statusEl.textContent = turnStr + chk;
    }

    // Draw / Resign toggle pill (Local 2P or connected Online P2P, game still active)
    const canDrawResign = !st.winner && (
      mode === 'local' || (mode === 'online' && pvpSession && pvpSession.isConnected())
    );
    if ($('pvpActionsBtn')) {
      $('pvpActionsBtn').hidden = !canDrawResign;
    }
    if (!canDrawResign && $('pvpDrawResignBar')) {
      $('pvpDrawResignBar').hidden = true;
      resetResignConfirm();
    }

    // Nyugyoku Impasse button
    const impasseBtn = $('impasseBtn');
    if (impasseBtn) {
      impasseBtn.hidden = !(mode !== 'setup' && mode !== 'spectate' && isViewingLatest() && E.canDeclareImpasse(st) && canHumanControl(st.turn));
    }

    // Resume AI / Back to Study pills
    $('resumeAiBtn').hidden = !(mode === 'ai' && !st.winner && !aiBusy && (!isViewingLatest() || st.turn !== humanSide));
    $('backToStudyBtn').hidden = !(studyReturnSnapshot && mode !== 'study');

    // Eval metadata (suppressed during Guess mode)
    const metaEl = $('statusMeta');
    if (evalActive && !(mode === 'study' && studyGuessMode) && lastEval && mode !== 'setup') {
      let txt = lastEval.mate !== null
        ? (lastEval.mate > 0 ? t('evalMateIn', { n: Math.abs(lastEval.mate) }) : t('evalMateAgainst', { n: Math.abs(lastEval.mate) }))
        : t('evalWinRate', { pct: lastEval.winPct });
      if (lastEval.topMoves && lastEval.topMoves[0]) {
        const bmLabel = formatMoveLabel(st, lastEval.topMoves[0].move, st.lastMove ? st.lastMove.to : -1);
        txt += ' · ' + t('evalBest', { move: bmLabel });
      }
      metaEl.textContent = txt;
    } else if (mode === 'study' && studyGame) {
      metaEl.textContent = t('studyStep', { cur: viewPly, total: studyGame.moves.length });
    } else {
      metaEl.textContent = '';
    }

    // PlayBar buttons
    const canUndo = mode !== 'spectate' && viewPly > 0 && !(mode === 'online' && pvpRules.undo === 'none');
    const canRedo = mode !== 'spectate' && mode !== 'online' && viewPly < states.length - 1;
    $('undoBtn').disabled = !canUndo;
    $('redoBtn').disabled = !canRedo;
    $('swapBtn').disabled = (mode === 'online' || mode === 'spectate');

    // Evaluate button (respect 2P assist rules & lock in Study Guess mode to prevent spoilers)
    const evalBtn = $('evalBtn');
    const guessLocked = (mode === 'study' && studyGuessMode);
    const assistAllowed = !guessLocked && (
      (mode === 'ai' || mode === 'study') ||
      (mode === 'local' && BoardPvP.canUseAssist(pvpRules, st.turn)) ||
      (mode === 'online' && BoardPvP.canUseAssist(pvpRules, pvpMySide))
    );
    evalBtn.disabled = !assistAllowed;
    evalBtn.setAttribute('aria-pressed', (!guessLocked && evalActive) ? 'true' : 'false');
    evalBtn.querySelector('.btn-label').textContent = (!guessLocked && evalActive) ? t('evalStop') : t('evaluate');
    $('evalSelfSelect').hidden = guessLocked || !evalActive || (mode === 'online');
    $('evalOpponentSelect').hidden = guessLocked || !evalActive || (mode !== 'ai');

    // Study bar info
    if (mode === 'study' && studyGame) {
      $('studyTitle').textContent = studyGame.title[currentLang] || studyGame.title.en;
      $('studyMeta').textContent = `${studyGame.players[currentLang] || studyGame.players.en} · ${t('studyStep', { cur: viewPly, total: studyGame.moves.length })}`;
      $('studyDesc').textContent = studyGame.desc[currentLang] || studyGame.desc.en;
      $('studyAutoBtn').textContent = studyAutoTimer ? t('studyPause') : t('studyAuto');
      $('studyGuessBtn').classList.toggle('primary-btn', studyGuessMode);
      if ($('studyHintBtn')) {
        $('studyHintBtn').hidden = !studyGuessMode;
        $('studyHintBtn').disabled = !studyGuessMode || viewPly >= studyGame.moves.length || guessHintStage >= 2;
      }
      if ($('studyGuessStats')) {
        $('studyGuessStats').hidden = !studyGuessMode;
        if (studyGuessMode) {
          const pct = guessTotalSteps > 0 ? Math.round((guessPureHits / guessTotalSteps) * 100) : 0;
          $('studyGuessStats').textContent = t('studyGuessStats', {
            hits: guessPureHits,
            total: guessTotalSteps,
            pct,
            hints: guessHintCount
          });
        }
      }
    }

    // Setup bar info
    if (mode === 'setup') {
      $('setupTurnBtn').textContent = t('setupTurn', { side: t(setupTurn === 'b' ? 'sente' : 'gote') });
      $('setupFlipToolBtn').classList.toggle('active', setupTool === 'flip');
      $('setupEraseToolBtn').classList.toggle('active', setupTool === 'erase');
    }
  }

  function renderAll() {
    legalMovesCache = mode === 'setup' ? [] : E.generateLegalMoves(currentState());
    renderBoard();
    renderKomadai();
    renderMoveLog();
    renderStatusAndControls();
  }

  function canHumanControl(side) {
    if (mode === 'spectate' || mode === 'setup') return false;
    if (mode === 'study') return studyGuessMode;
    if (mode === 'ai') return !aiBusy && side === humanSide;
    if (mode === 'local') return true;
    if (mode === 'online') return pvpSession && pvpSession.isConnected() && side === pvpMySide && isViewingLatest();
    return false;
  }

  // Board click handling
  function handleSquareClick(sq) {
    if (mode === 'setup') {
      handleSetupSquareClick(sq);
      return;
    }

    const st = currentState();
    if (st.winner) return;
    if (!canHumanControl(st.turn)) return;

    // 1. If a hand piece is selected -> attempt drop
    if (selectedHandPt > 0) {
      const dropMove = legalMovesCache.find(m => m.drop === selectedHandPt && m.to === sq);
      if (dropMove) {
        selectedHandPt = 0;
        commitHumanMove(dropMove);
        return;
      }
      // Clicked another own piece on board? Switch selection
      const clickedP = st.board[sq];
      if (clickedP !== 0 && E.pieceSide(clickedP) === st.turn) {
        selectedHandPt = 0;
        selectedSq = sq;
        renderBoard();
        renderKomadai();
        return;
      }
      selectedHandPt = 0;
      renderBoard();
      renderKomadai();
      return;
    }

    // 2. If a board square is already selected -> attempt move
    if (selectedSq >= 0) {
      const matching = legalMovesCache.filter(m => !m.drop && m.from === selectedSq && m.to === sq);
      if (matching.length === 1) {
        selectedSq = -1;
        commitHumanMove(matching[0]);
        return;
      }
      if (matching.length === 2) {
        // Optional promotion! Open promotion dialog
        pendingPromo = {
          pro: matching.find(m => m.promote),
          unpro: matching.find(m => !m.promote)
        };
        $('promoDialog').showModal();
        return;
      }
      if (sq === selectedSq) {
        selectedSq = -1;
        renderBoard();
        return;
      }
    }

    // 3. Select own piece
    const p = st.board[sq];
    if (p !== 0 && E.pieceSide(p) === st.turn) {
      selectedSq = sq;
      selectedHandPt = 0;
      renderBoard();
      renderKomadai();
    } else {
      selectedSq = -1;
      renderBoard();
    }
  }

  function commitHumanMove(move) {
    // Study guess mode check
    if (mode === 'study' && studyGuessMode && studyGame) {
      const expectedUsi = studyGame.moves[viewPly];
      if (expectedUsi && E.moveToUsi(move) === expectedUsi) {
        const lbl = formatMoveLabel(currentState(), move, currentState().lastMove ? currentState().lastMove.to : -1);
        guessTotalSteps++;
        if (!guessWrongThisStep && !guessHintUsedThisStep) {
          guessPureHits++;
        }
        viewPly++;
        selectedSq = -1;
        selectedHandPt = 0;
        resetGuessStep();
        renderAll();
        showToast(t('studyGuessRight', { move: lbl }), $('studyGuessBtn'));
      } else if (expectedUsi) {
        guessWrongThisStep = true;
        const expMove = E.usiToMove(currentState(), expectedUsi);
        const hint = expMove ? (expMove.drop ? E.KANJI_ONE[expMove.drop] + '打' : E.KANJI_ONE[E.pieceType(expMove.piece)]) : expectedUsi;
        showToast(t('studyGuessWrong', { hint }), $('studyGuessBtn'));
      }
      return;
    }

    // Branching if viewing history
    if (!isViewingLatest()) {
      states = states.slice(0, viewPly + 1);
      moves = moves.slice(0, viewPly);
    }

    const next = E.applyMove(currentState(), move);
    if (!next) return;
    moves.push(move);
    states.push(next);
    viewPly = states.length - 1;
    selectedSq = -1;
    selectedHandPt = 0;
    lastEval = null;

    if (mode === 'local' && localOrient === 'flip') {
      flipped = (next.turn === 'w');
    }

    if (mode === 'online' && pvpSession) {
      pvpSession.send({ type: 'move', usi: E.moveToUsi(move), ply: viewPly });
      broadcastSpectatorState();
    }

    saveLocal();
    renderAll();

    if (evalActive) triggerEval();
    if (mode === 'ai' && !next.winner && next.turn !== humanSide) {
      triggerAiMove();
    }
  }

  function jumpToPly(ply) {
    if (mode === 'online' && pvpSession && pvpSession.isConnected()) return;
    stopStudyAuto();
    aiToken++;
    aiBusy = false;
    if (typeof AI.cancelSearch === 'function') AI.cancelSearch();
    viewPly = Math.max(0, Math.min(states.length - 1, ply));
    selectedSq = -1;
    selectedHandPt = 0;
    lastEval = null;
    resetGuessStep();
    renderAll();
    if (evalActive && !(mode === 'study' && studyGuessMode)) triggerEval();
  }

  async function triggerAiMove() {
    if (mode !== 'ai') return;
    const st = currentState();
    if (st.winner || st.turn === humanSide) return;
    const myTok = ++aiToken;
    aiBusy = true;
    renderStatusAndControls();

    // Small visual yield so user's move renders immediately
    await new Promise(r => setTimeout(r, 35));
    if (myTok !== aiToken) return;

    try {
      const m = await AI.chooseMoveAsync(st, level, {
        initialSfen,
        movesUsi: moves.slice(0, viewPly).map(mv => E.moveToUsi(mv))
      });
      if (myTok !== aiToken) return;
      aiBusy = false;
      if (!m) { renderAll(); return; }
      if (!isViewingLatest()) {
        states = states.slice(0, viewPly + 1);
        moves = moves.slice(0, viewPly);
      }
      const next = E.applyMove(currentState(), m);
      if (next) {
        moves.push(m);
        states.push(next);
        viewPly = states.length - 1;
        lastEval = null;
        saveLocal();
      }
      renderAll();
      if (evalActive) triggerEval();
    } catch {
      if (myTok === aiToken) { aiBusy = false; renderAll(); }
    }
  }

  async function triggerEval() {
    if (mode === 'study' && studyGuessMode) return;
    const myTok = ++evalToken;
    const st = currentState();
    const oppLv = effectiveOpponentLevel();
    const historyOpts = {
      initialSfen,
      movesUsi: moves.slice(0, viewPly).map(mv => E.moveToUsi(mv))
    };
    const opts = (mode === 'online' || mode === 'local')
      ? {
          ...BoardPvP.assistCapToEvalOptions(pvpRules.assistCap),
          ...historyOpts,
          assistCap: pvpRules.assistCap,
          selfLevel: pvpRules.assistCap,
          opponentLevel: 6
        }
      : {
          ...historyOpts,
          profile: evalProfile,
          opponentLevel: oppLv,
          onProgress: res => {
            if (myTok !== evalToken || !evalActive) return;
            lastEval = res;
            renderBoard();
            renderStatusAndControls();
          }
        };
    try {
      const res = await AI.evaluatePositionAsync(st, opts);
      if (myTok !== evalToken || !evalActive) return;
      lastEval = res;
      renderBoard();
      renderStatusAndControls();
    } catch {}
  }

  // Study mode functions
  function stopStudyAuto() {
    if (studyAutoTimer) { clearInterval(studyAutoTimer); studyAutoTimer = null; }
  }

  function renderStudyDialogList() {
    const list = $('studyList');
    if (!list) return;
    const q = ($('studySearchInput').value || '').trim().toLowerCase();
    list.innerHTML = '';
    for (const g of C.GAMES) {
      if (studyCategory !== 'all' && g.cat !== studyCategory) continue;
      const title = g.title[currentLang] || g.title.en;
      const players = g.players[currentLang] || g.players.en;
      const desc = g.desc[currentLang] || g.desc.en;
      if (q && !(title + ' ' + players + ' ' + desc).toLowerCase().includes(q)) continue;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'study-card';
      const titleEl = document.createElement('span');
      titleEl.className = 'study-card-title';
      titleEl.textContent = title;
      const metaEl = document.createElement('span');
      metaEl.className = 'study-card-meta';
      metaEl.textContent = `${players} · ${t('studyMovesCount', { n: g.moves.length })}`;
      const descEl = document.createElement('span');
      descEl.className = 'study-card-desc';
      descEl.textContent = desc;
      btn.append(titleEl, metaEl, descEl);
      btn.onclick = () => {
        $('studyDialog').close();
        enterStudyGame(g);
      };
      list.appendChild(btn);
    }
  }

  function enterStudyGame(game) {
    stopStudyAuto();
    closePvpIfOpen();
    const shouldRestoreEval = exitGuessMode({ restoreEval: true });
    guessPureHits = 0;
    guessTotalSteps = 0;
    guessHintCount = 0;
    studyGame = game;
    mode = 'study';
    flipped = false;
    loadFromSfenAndUsi(game.sfen, game.moves);
    viewPly = 0;
    selectedSq = -1;
    selectedHandPt = 0;
    lastEval = null;
    renderAll();
    if (shouldRestoreEval || evalActive) triggerEval();
  }

  // Setup mode functions
  function enterSetupMode() {
    stopStudyAuto();
    closePvpIfOpen();
    exitGuessMode({ restoreEval: false });
    const st = currentState();
    setupBoard = new Int8Array(st.board);
    setupHands = { b: new Int8Array(st.hands.b), w: new Int8Array(st.hands.w) };
    setupTurn = st.turn;
    setupTool = 'place';
    setupSelectedPiece = E.PAWN;
    mode = 'setup';
    renderSetupTrays();
    renderAll();
  }

  function renderSetupTrays() {
    const order = [E.KING, E.ROOK, E.BISHOP, E.GOLD, E.SILVER, E.KNIGHT, E.LANCE, E.PAWN];
    for (const [elId, sign] of [['trayGote', -1], ['traySente', 1]]) {
      const tray = $(elId);
      if (!tray) continue;
      tray.innerHTML = '';
      for (const pt of order) {
        const code = sign * pt;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tray-piece' + (setupTool === 'place' && setupSelectedPiece === code ? ' selected' : '');
        btn.textContent = (sign > 0 ? '☗' : '☖') + pieceLabel(code);
        btn.onclick = () => {
          setupTool = 'place';
          setupSelectedPiece = code;
          renderSetupTrays();
          renderStatusAndControls();
        };
        tray.appendChild(btn);
      }
    }
  }

  function handleSetupSquareClick(sq) {
    const cur = setupBoard[sq];
    if (setupTool === 'erase') {
      setupBoard[sq] = 0;
      renderBoard();
      return;
    }
    if (setupTool === 'flip') {
      if (cur !== 0) {
        const s = cur > 0 ? 1 : -1;
        const pt = E.pieceType(cur);
        if (E.isPromoted(pt)) setupBoard[sq] = s * E.baseType(pt);
        else if (E.canPromoteType(pt)) setupBoard[sq] = s * E.promoteType(pt);
        renderBoard();
      }
      return;
    }
    if (cur === setupSelectedPiece) {
      // Tap same piece again -> toggle promotion or remove
      const s = cur > 0 ? 1 : -1;
      const pt = E.pieceType(cur);
      if (E.canPromoteType(pt)) setupBoard[sq] = s * E.promoteType(pt);
      else setupBoard[sq] = 0;
    } else if (cur !== 0 && E.baseType(E.pieceType(cur)) === E.pieceType(setupSelectedPiece) && (cur > 0) === (setupSelectedPiece > 0)) {
      setupBoard[sq] = 0;
    } else {
      setupBoard[sq] = setupSelectedPiece;
    }
    renderBoard();
  }

  function finishSetupAndPlay(anchorEl) {
    const v = E.validateSetup(setupBoard, setupHands, setupTurn);
    if (!v.ok) {
      const errMap = {
        needTwoKings: 'setupErrNeedKings', nifu: 'setupErrNifu',
        deadSquare: 'setupErrDeadSquare', opponentInCheck: 'setupErrOppCheck', tooManyPieces: 'setupErrTooMany'
      };
      showToast(t(errMap[v.error] || 'setupErrNeedKings'), anchorEl);
      return;
    }
    const sfen = E.positionKey(setupBoard, setupHands, setupTurn) + ' 1';
    mode = 'ai';
    humanSide = setupTurn;
    flipped = (humanSide === 'w');
    loadFromSfenAndUsi(sfen, []);
    saveLocal();
    renderAll();
  }

  // P2P Online + Spectators
  function closePvpIfOpen() {
    if (pvpSession) {
      pvpSession.close();
      pvpSession = null;
    }
    pvpRole = null;
    pvpRoomCode = '';
    pvpSpectatorCount = 0;
    pvpWaitingConsent = false;
    pvpPendingRequest = null;
    $('pvpConsentBanner').hidden = true;
    $('pvpActiveInfo').hidden = true;
    if ($('pvpDrawResignBar')) $('pvpDrawResignBar').hidden = true;
    resetResignConfirm();
  }

  function buildShareUrl(extraParams = {}) {
    const base = location.protocol === 'file:' ? CFG.publicUrl : (location.origin + location.pathname);
    const u = new URL(base);
    for (const [k, v] of Object.entries(extraParams)) {
      if (v) u.searchParams.set(k, v);
    }
    return u.toString();
  }

  function broadcastSpectatorState() {
    if (pvpSession && pvpRole === 'host') {
      const st = currentState();
      pvpSession.broadcastSpectators({
        type: 'sync',
        initialSfen,
        movesUsi: moves.map(m => E.moveToUsi(m)),
        rules: pvpRules,
        winner: st.winner || null,
        reason: st.reason || null
      });
    }
  }

  function startPvpSession(role, code) {
    closePvpIfOpen();
    stopStudyAuto();
    exitGuessMode({ restoreEval: false });
    pvpRole = role;
    pvpRoomCode = BoardPvP.sanitizeRoomCode(code || BoardPvP.generateRoomCode());
    pvpMySide = role === 'host' ? 'b' : 'w';
    mode = role === 'spectator' ? 'spectate' : 'online';
    flipped = (role === 'guest');

    if (role !== 'spectator') {
      loadFromSfenAndUsi(E.INITIAL_SFEN, []);
    }

    $('pvpActiveInfo').hidden = false;
    $('pvpDialogRoomCode').textContent = `#${pvpRoomCode}`;
    $('pvpDialogStatus').textContent = t('pvpStatusWaiting');
    const inviteUrl = buildShareUrl({ room: pvpRoomCode });
    renderQrInto($('pvpQrBox'), inviteUrl);

    pvpSession = BoardPvP.openSession(role, 'shogi', pvpRoomCode, {
      onStatus(status) {
        const statusMap = {
          waiting: 'pvpStatusWaiting', connected: 'pvpStatusConnected',
          disconnected: 'pvpStatusDisconnected', local_offline: 'pvpStatusLocalLost',
          peer_timeout: 'pvpStatusOppTimeout'
        };
        $('pvpDialogStatus').textContent = t(statusMap[status] || 'pvpStatusDisconnected');
        if (status === 'connected' && role === 'host') {
          pvpSession.send({ type: 'sync', initialSfen, movesUsi: moves.map(m => E.moveToUsi(m)), rules: pvpRules });
        }
        renderStatusAndControls();
      },
      onSpectator(peerId, count) {
        pvpSpectatorCount = count;
        $('pvpDialogSpectators').textContent = t('pvpSpectators', { n: count });
        if (peerId && pvpRole === 'host') {
          pvpSession.sendToSpectator(peerId, { type: 'sync', initialSfen, movesUsi: moves.map(m => E.moveToUsi(m)), rules: pvpRules });
        }
        renderStatusAndControls();
      },
      onMessage(msg) {
        handlePvpMessage(msg);
      }
    });
    renderAll();
  }

  function handlePvpMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'sync') {
      if (msg.rules) pvpRules = BoardPvP.normalizeRules(msg.rules);
      if (msg.initialSfen && Array.isArray(msg.movesUsi)) {
        loadFromSfenAndUsi(msg.initialSfen, msg.movesUsi);
      }
      if (msg.winner && !currentState().winner) {
        currentState().winner = msg.winner;
        currentState().reason = msg.reason || 'resign';
      }
      renderAll();
    } else if (msg.type === 'move' && typeof msg.usi === 'string') {
      const st = currentState();
      const m = E.usiToMove(st, msg.usi);
      if (m) {
        moves.push(m);
        states.push(E.applyMove(st, m, { trusted: true }));
        viewPly = states.length - 1;
        lastEval = null;
        broadcastSpectatorState();
        renderAll();
      }
    } else if (msg.type === 'req_undo' || msg.type === 'req_draw' || msg.type === 'req_rules') {
      pvpPendingRequest = msg;
      const textKey = msg.type === 'req_undo' ? 'pvpConsentUndo'
        : msg.type === 'req_draw' ? 'pvpConsentDraw' : 'pvpConsentRules';
      $('pvpConsentText').textContent = t(textKey);
      $('pvpConsentBanner').hidden = false;
    } else if (msg.type === 'resp_consent') {
      pvpWaitingConsent = false;
      $('pvpRulesNote').textContent = '';
      if (msg.accepted) {
        if (msg.reqType === 'req_undo' && states.length > 1) {
          states.pop(); moves.pop(); viewPly = states.length - 1;
        } else if (msg.reqType === 'req_draw') {
          currentState().winner = 'draw'; currentState().reason = 'agreement';
        } else if (msg.reqType === 'req_rules' && msg.rules) {
          pvpRules = BoardPvP.normalizeRules(msg.rules);
          if ($('pvpDialog').open) $('pvpDialog').close();
        }
        broadcastSpectatorState();
        renderAll();
      }
    } else if (msg.type === 'resign') {
      const st = currentState();
      if (!st.winner) {
        st.winner = pvpMySide;
        st.reason = 'resign';
        broadcastSpectatorState();
        renderAll();
      }
    } else if (msg.type === 'impasse') {
      const st = currentState();
      if (!st.winner) {
        const next = E.declareImpasse(st);
        if (next) {
          states[viewPly] = next;
        } else {
          st.winner = msg.side || E.otherSide(pvpMySide);
          st.reason = 'impasse_win';
        }
        broadcastSpectatorState();
        renderAll();
      }
    }
  }

  function getCleanShareUrl() {
    const st = mode === 'setup'
      ? { board: setupBoard, hands: setupHands, turn: setupTurn, moveNumber: 1 }
      : currentState();
    if (mode === 'online' || mode === 'spectate') {
      return buildShareUrl({ room: pvpRoomCode });
    }
    const sfen = E.toSfen(st);
    return sfen === E.INITIAL_SFEN ? buildShareUrl() : buildShareUrl({ sfen });
  }

  // Share dialog
  function openShareDialog() {
    const url = getCleanShareUrl();
    $('shareUrlLabel').textContent = url;
    renderQrInto($('shareQrBox'), url);
    $('shareRoomRow').hidden = !(mode === 'online' || mode === 'spectate');
    $('shareDialog').showModal();
  }

  async function triggerNativeOrCopyShare(anchorEl) {
    const url = $('shareUrlLabel').textContent || getCleanShareUrl();
    if (navigator.share) {
      try {
        await navigator.share({ title: t('appTitle'), text: t('appTitle'), url });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    await copyText(url, anchorEl);
  }

  // I/O Dialog (Export & Import SFEN / USI / KIF / CSA)
  function openIoDialog() {
    const st = currentState();
    $('ioExportArea').value = E.toSfen(st) + '\n\n' + E.exportKif(initialSfen, moves.slice(0, viewPly));
    $('ioImportStatus').textContent = '';
    $('ioDialog').showModal();
  }

  // Event bindings
  function bindEvents() {
    document.querySelectorAll('[data-close-dialog]').forEach(btn => {
      btn.addEventListener('click', () => {
        const dlg = $(btn.getAttribute('data-close-dialog'));
        if (dlg && dlg.open) dlg.close();
      });
    });

    $('language').addEventListener('change', e => {
      langPref = e.target.value;
      saveLocal();
      applyTexts();
    });

    $('levelSelect').addEventListener('change', e => {
      level = Number(e.target.value);
      saveLocal();
      populateSelectors();
      if (evalActive) triggerEval();
    });

    $('localOrientSelect').addEventListener('change', e => {
      localOrient = e.target.value;
      if (localOrient === 'flip') flipped = (currentState().turn === 'w');
      else flipped = false;
      saveLocal();
      renderAll();
    });

    $('quickShareBtn').addEventListener('click', openShareDialog);
    $('help').addEventListener('click', () => $('helpDialog').showModal());
    $('copyFallbackClose').addEventListener('click', () => { $('copyFallbackRow').hidden = true; });

    // Promotion modal
    $('promoYesBtn').addEventListener('click', () => {
      $('promoDialog').close();
      if (pendingPromo && pendingPromo.pro) {
        const m = pendingPromo.pro;
        pendingPromo = null;
        selectedSq = -1;
        commitHumanMove(m);
      }
    });
    $('promoNoBtn').addEventListener('click', () => {
      $('promoDialog').close();
      if (pendingPromo && pendingPromo.unpro) {
        const m = pendingPromo.unpro;
        pendingPromo = null;
        selectedSq = -1;
        commitHumanMove(m);
      }
    });

    // Impasse declaration
    $('impasseBtn').addEventListener('click', () => {
      const st = currentState();
      const next = E.declareImpasse(st);
      if (next) {
        states[viewPly] = next;
        if (mode === 'online' && pvpSession) {
          pvpSession.send({ type: 'impasse', side: st.turn });
          broadcastSpectatorState();
        }
        saveLocal();
        renderAll();
      }
    });

    // Draw / Resign bar (Online P2P & Local 2P)
    if ($('pvpActionsBtn')) {
      $('pvpActionsBtn').addEventListener('click', () => {
        const bar = $('pvpDrawResignBar');
        if (!bar) return;
        bar.hidden = !bar.hidden;
        if (bar.hidden) resetResignConfirm();
      });
    }
    if ($('pvpBarCancelBtn')) {
      $('pvpBarCancelBtn').addEventListener('click', () => {
        $('pvpDrawResignBar').hidden = true;
        resetResignConfirm();
      });
    }
    if ($('pvpBarDrawBtn')) {
      $('pvpBarDrawBtn').addEventListener('click', e => {
        const st = currentState();
        if (st.winner) return;
        $('pvpDrawResignBar').hidden = true;
        resetResignConfirm();
        if (mode === 'online' && pvpSession && pvpSession.isConnected()) {
          pvpSession.send({ type: 'req_draw' });
          showToast(t('pvpWaitingConsent'), e.currentTarget);
        } else if (mode === 'local') {
          st.winner = 'draw';
          st.reason = 'agreement';
          saveLocal();
          renderAll();
        }
      });
    }
    if ($('pvpBarResignBtn')) {
      $('pvpBarResignBtn').addEventListener('click', e => {
        const st = currentState();
        if (st.winner) return;
        const btn = e.currentTarget;
        if (!btn.dataset.confirm) {
          btn.dataset.confirm = '1';
          btn.textContent = t('pvpResignConfirm');
          if (resignConfirmTimer) clearTimeout(resignConfirmTimer);
          resignConfirmTimer = setTimeout(resetResignConfirm, 3500);
          return;
        }
        $('pvpDrawResignBar').hidden = true;
        resetResignConfirm();
        if (mode === 'online' && pvpSession && pvpSession.isConnected()) {
          st.winner = E.otherSide(pvpMySide);
          st.reason = 'resign';
          pvpSession.send({ type: 'resign' });
          broadcastSpectatorState();
          renderAll();
        } else if (mode === 'local') {
          st.winner = E.otherSide(st.turn);
          st.reason = 'resign';
          saveLocal();
          renderAll();
        }
      });
    }

    // Resume AI & Back to Study
    $('resumeAiBtn').addEventListener('click', () => {
      if (!isViewingLatest()) {
        states = states.slice(0, viewPly + 1);
        moves = moves.slice(0, viewPly);
      }
      humanSide = E.otherSide(currentState().turn);
      triggerAiMove();
    });
    $('backToStudyBtn').addEventListener('click', () => {
      if (studyReturnSnapshot) {
        const snap = studyReturnSnapshot;
        studyReturnSnapshot = null;
        enterStudyGame(snap.game);
        jumpToPly(snap.ply);
      }
    });

    // PlayBar controls
    $('undoBtn').addEventListener('click', () => {
      if (mode === 'online' && pvpSession) {
        pvpSession.send({ type: 'req_undo' });
        showToast(t('pvpWaitingConsent'), $('undoBtn'));
        return;
      }
      if (viewPly > 0) {
        const step = (mode === 'ai' && isViewingLatest() && currentState().turn === humanSide && viewPly >= 2) ? 2 : 1;
        jumpToPly(viewPly - step);
      }
    });
    $('redoBtn').addEventListener('click', () => {
      if (viewPly < states.length - 1) jumpToPly(viewPly + 1);
    });
    $('swapBtn').addEventListener('click', () => {
      flipped = !flipped;
      if (mode === 'ai') {
        humanSide = E.otherSide(humanSide);
        renderAll();
        if (!currentState().winner && currentState().turn !== humanSide && isViewingLatest()) {
          triggerAiMove();
        }
      } else {
        renderAll();
      }
    });

    $('evalBtn').addEventListener('click', () => {
      evalActive = !evalActive;
      if (!evalActive) {
        evalToken++;
        lastEval = null;
        if (typeof AI.cancelSearch === 'function') AI.cancelSearch();
        renderAll();
      } else {
        renderStatusAndControls();
        triggerEval();
      }
    });
    $('evalSelfSelect').addEventListener('change', e => {
      evalProfile = e.target.value;
      if (evalActive) triggerEval();
    });
    $('evalOpponentSelect').addEventListener('change', e => {
      evalOppOverride = e.target.value;
      if (evalActive) triggerEval();
    });

    $('newGameQuickBtn').addEventListener('click', () => {
      const warn = $('newGameWarn');
      const localBtn = $('newLocalRestartBtn');
      const senteBtn = $('newSenteBtn');
      if (localBtn) localBtn.hidden = (mode !== 'local');
      if (senteBtn) senteBtn.classList.toggle('primary-btn', mode !== 'local');
      if (warn) {
        if (mode === 'online' && pvpSession) {
          warn.textContent = t('newGameLeaveOnlineWarn');
          warn.hidden = false;
        } else if (moves.length > 0 && !currentState().winner) {
          warn.textContent = t('newGameInProgressWarn');
          warn.hidden = false;
        } else {
          warn.hidden = true;
        }
      }
      $('newGameDialog').showModal();
    });
    $('menuBtn').addEventListener('click', () => $('menuDialog').showModal());

    // New Game dialog
    if ($('newLocalRestartBtn')) {
      $('newLocalRestartBtn').addEventListener('click', () => {
        $('newGameDialog').close();
        startFreshGame('local', 'b');
      });
    }
    $('newSenteBtn').addEventListener('click', () => {
      $('newGameDialog').close();
      startFreshGame('ai', 'b');
    });
    $('newGoteBtn').addEventListener('click', () => {
      $('newGameDialog').close();
      startFreshGame('ai', 'w');
    });

    // Menu dialog
    $('menuVsAiBtn').addEventListener('click', () => { $('menuDialog').close(); startFreshGame('ai', 'b'); });
    $('menuLocal2pBtn').addEventListener('click', () => { $('menuDialog').close(); startFreshGame('local', 'b'); });
    $('menuOnline2pBtn').addEventListener('click', () => { $('menuDialog').close(); $('pvpDialog').showModal(); });
    $('menuStudyBtn').addEventListener('click', () => {
      $('menuDialog').close();
      renderStudyDialogList();
      $('studyDialog').showModal();
    });
    $('menuSetupBtn').addEventListener('click', () => { $('menuDialog').close(); enterSetupMode(); });
    $('menuIoBtn').addEventListener('click', () => { $('menuDialog').close(); openIoDialog(); });
    $('pieceStyleSelect').addEventListener('change', e => {
      pieceStyle = e.target.value;
      saveLocal();
      renderAll();
    });

    // Study dialog & bar
    $('studySearchInput').addEventListener('input', renderStudyDialogList);
    $('studyCats').addEventListener('click', e => {
      const btn = e.target.closest('[data-cat]');
      if (!btn) return;
      studyCategory = btn.getAttribute('data-cat');
      $('studyCats').querySelectorAll('[data-cat]').forEach(b => b.classList.toggle('active', b === btn));
      renderStudyDialogList();
    });
    $('studyFirstBtn').addEventListener('click', () => jumpToPly(0));
    $('studyPrevBtn').addEventListener('click', () => jumpToPly(viewPly - 1));
    $('studyNextBtn').addEventListener('click', () => jumpToPly(viewPly + 1));
    $('studyLastBtn').addEventListener('click', () => jumpToPly(states.length - 1));
    $('studyAutoBtn').addEventListener('click', () => {
      let shouldRestoreEval = false;
      if (studyAutoTimer) {
        stopStudyAuto();
      } else {
        if (studyGuessMode) {
          shouldRestoreEval = exitGuessMode({ restoreEval: true });
        }
        studyAutoTimer = setInterval(() => {
          if (viewPly < states.length - 1) {
            viewPly++;
            resetGuessStep();
            renderAll();
          } else {
            stopStudyAuto();
            renderStatusAndControls();
          }
        }, 1200);
      }
      renderAll();
      if (shouldRestoreEval) triggerEval();
    });
    $('studyGuessBtn').addEventListener('click', () => {
      if (!studyGuessMode) {
        stopStudyAuto();
        guessPureHits = 0;
        guessTotalSteps = 0;
        guessHintCount = 0;
        resetGuessStep();
        studyGuessMode = true;
        if (evalActive) {
          evalPausedByGuess = true;
          evalActive = false;
          evalToken++;
          lastEval = null;
          if (typeof AI.cancelSearch === 'function') AI.cancelSearch();
        }
        renderAll();
      } else {
        const shouldRestoreEval = exitGuessMode({ restoreEval: true });
        renderAll();
        if (shouldRestoreEval) triggerEval();
      }
    });
    if ($('studyHintBtn')) {
      $('studyHintBtn').addEventListener('click', () => {
        if (mode !== 'study' || !studyGuessMode || !studyGame || viewPly >= studyGame.moves.length) return;
        const hm = getExpectedStudyMove(currentState());
        if (!hm) return;
        if (guessHintStage < 2) {
          guessHintStage++;
          if (!guessHintUsedThisStep) {
            guessHintUsedThisStep = true;
            guessHintCount++;
          }
          renderAll();
        }
      });
    }
    $('studyPlayFromHereBtn').addEventListener('click', () => {
      stopStudyAuto();
      const shouldRestoreEval = exitGuessMode({ restoreEval: true });
      studyReturnSnapshot = { game: studyGame, ply: viewPly };
      const st = currentState();
      mode = 'ai';
      humanSide = st.turn;
      states = states.slice(0, viewPly + 1);
      moves = moves.slice(0, viewPly);
      renderAll();
      if (shouldRestoreEval) triggerEval();
    });
    $('studyPickBtn').addEventListener('click', () => { renderStudyDialogList(); $('studyDialog').showModal(); });
    $('studyExitBtn').addEventListener('click', () => {
      stopStudyAuto();
      studyGame = null;
      studyReturnSnapshot = null;
      startFreshGame('ai', 'b');
    });

    // Setup bar
    $('setupTurnBtn').addEventListener('click', () => {
      setupTurn = E.otherSide(setupTurn);
      renderStatusAndControls();
    });
    $('setupFlipToolBtn').addEventListener('click', () => {
      setupTool = (setupTool === 'flip') ? 'place' : 'flip';
      renderSetupTrays();
      renderStatusAndControls();
    });
    $('setupEraseToolBtn').addEventListener('click', () => {
      setupTool = (setupTool === 'erase') ? 'place' : 'erase';
      renderSetupTrays();
      renderStatusAndControls();
    });
    $('setupShareBtn').addEventListener('click', openShareDialog);
    $('setupClearBtn').addEventListener('click', () => {
      setupBoard = new Int8Array(81);
      setupHands = { b: new Int8Array(8), w: new Int8Array(8) };
      setupBoard[4] = -E.KING;  // 5a
      setupBoard[76] = E.KING;  // 5i
      renderAll();
    });
    $('setupResetBtn').addEventListener('click', () => {
      const init = E.createInitialState();
      setupBoard = new Int8Array(init.board);
      setupHands = { b: new Int8Array(8), w: new Int8Array(8) };
      setupTurn = 'b';
      renderAll();
    });
    $('setupStartBtn').addEventListener('click', e => finishSetupAndPlay(e.currentTarget));
    $('setupCancelBtn').addEventListener('click', () => { mode = 'ai'; renderAll(); });

    // I/O dialog
    $('ioCopySfenBtn').addEventListener('click', e => copyText(E.toSfen(currentState()), e.currentTarget));
    $('ioCopyKifBtn').addEventListener('click', e => copyText(E.exportKif(initialSfen, moves.slice(0, viewPly)), e.currentTarget));
    $('ioCopyCsaBtn').addEventListener('click', e => copyText(E.exportCsa(initialSfen, moves.slice(0, viewPly)), e.currentTarget));
    $('ioDownloadBtn').addEventListener('click', () => {
      const content = E.exportKif(initialSfen, moves.slice(0, viewPly));
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.setAttribute('href', url);
      a.setAttribute('download', `${CFG.downloadPrefix}-record.txt`);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    $('ioImportBtn').addEventListener('click', e => {
      const res = E.parseRecord($('ioImportArea').value);
      if (!res.ok) {
        $('ioImportStatus').textContent = t('ioImportErr');
        return;
      }
      closePvpIfOpen();
      stopStudyAuto();
      mode = 'ai';
      loadFromSfenAndUsi(res.initialSfen, res.moves.map(m => E.moveToUsi(m)));
      saveLocal();
      renderAll();
      $('ioDialog').close();
      showToast(t('ioImportOk', { n: res.moves.length }), e.currentTarget);
    });

    // Share dialog
    if ($('shareNativeBtn')) {
      $('shareNativeBtn').addEventListener('click', e => triggerNativeOrCopyShare(e.currentTarget));
    }
    $('shareCopyLinkBtn').addEventListener('click', e => copyText($('shareUrlLabel').textContent, e.currentTarget));
    $('shareCopySfenBtn').addEventListener('click', e => {
      const st = mode === 'setup' ? { board: setupBoard, hands: setupHands, turn: setupTurn, moveNumber: 1 } : currentState();
      copyText(E.toSfen(st), e.currentTarget);
    });
    $('shareCopyKifBtn').addEventListener('click', e => copyText(E.exportKif(initialSfen, moves.slice(0, viewPly)), e.currentTarget));
    $('shareRoomInviteBtn').addEventListener('click', e => copyText(buildShareUrl({ room: pvpRoomCode }), e.currentTarget));
    $('shareRoomSpectateBtn').addEventListener('click', e => copyText(buildShareUrl({ spectate: pvpRoomCode }), e.currentTarget));

    // Backdrop click to dismiss non-forced dialogs
    document.querySelectorAll('dialog.modal').forEach(dlg => {
      if (dlg.id === 'promoDialog') return;
      dlg.addEventListener('click', e => {
        if (e.target === dlg) dlg.close();
      });
    });

    // Unified keyboard shortcuts (? opens help, Esc clears selection when no modal is open)
    document.addEventListener('keydown', e => {
      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable);
      if (e.key === '?' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const helpDlg = $('helpDialog');
        if (helpDlg && !helpDlg.open) {
          e.preventDefault();
          helpDlg.showModal();
        }
      } else if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
        if (selectedSq >= 0 || selectedHandPt > 0) {
          selectedSq = -1;
          selectedHandPt = 0;
          renderBoard();
          renderKomadai();
        }
      }
    });

    // Error rescue actions
    if ($('errorResetBtn')) {
      $('errorResetBtn').addEventListener('click', () => {
        try { localStorage.removeItem(STORAGE_KEY); } catch {}
        if ($('errorRescueBanner')) $('errorRescueBanner').hidden = true;
        document.querySelectorAll('dialog[open]').forEach(d => d.close());
        startFreshGame('ai', 'b');
      });
    }
    if ($('errorReloadBtn')) {
      $('errorReloadBtn').addEventListener('click', () => {
        history.go(0);
      });
    }
    if ($('errorRescueClose')) {
      $('errorRescueClose').addEventListener('click', () => {
        if ($('errorRescueBanner')) $('errorRescueBanner').hidden = true;
      });
    }

    // P2P dialog & banners
    $('pvpRulesBtn').addEventListener('click', () => {
      $('ruleUndoSelect').value = pvpRules.undo;
      $('ruleAssistSelect').value = pvpRules.assist;
      $('ruleAssistCapSelect').value = String(pvpRules.assistCap);
      $('pvpDialog').showModal();
    });
    $('pvpCreateBtn').addEventListener('click', () => startPvpSession('host', BoardPvP.generateRoomCode()));
    $('pvpJoinBtn').addEventListener('click', () => startPvpSession('guest', $('pvpJoinInput').value));
    $('pvpSpectateBtn').addEventListener('click', () => startPvpSession('spectator', $('pvpJoinInput').value));
    $('pvpCopyInviteBtn').addEventListener('click', e => copyText(buildShareUrl({ room: pvpRoomCode }), e.currentTarget));
    $('pvpCopySpectateBtn').addEventListener('click', e => copyText(buildShareUrl({ spectate: pvpRoomCode }), e.currentTarget));
    $('pvpLeaveBtn').addEventListener('click', () => {
      closePvpIfOpen();
      mode = 'ai';
      renderAll();
    });
    $('pvpApplyRulesBtn').addEventListener('click', () => {
      const nextRules = BoardPvP.normalizeRules({
        undo: $('ruleUndoSelect').value,
        assist: $('ruleAssistSelect').value,
        assistCap: Number($('ruleAssistCapSelect').value)
      });
      if (mode === 'online' && pvpSession && pvpSession.isConnected()) {
        pvpWaitingConsent = true;
        $('pvpRulesNote').textContent = t('pvpWaitingConsent');
        pvpSession.send({ type: 'req_rules', rules: nextRules });
      } else {
        pvpRules = nextRules;
        $('pvpDialog').close();
        renderAll();
      }
    });
    $('pvpAcceptBtn').addEventListener('click', () => {
      $('pvpConsentBanner').hidden = true;
      if (!pvpPendingRequest || !pvpSession) return;
      const req = pvpPendingRequest;
      pvpPendingRequest = null;
      pvpSession.send({ type: 'resp_consent', reqType: req.type, accepted: true, rules: req.rules });
      if (req.type === 'req_undo' && states.length > 1) {
        states.pop(); moves.pop(); viewPly = states.length - 1;
      } else if (req.type === 'req_draw') {
        currentState().winner = 'draw'; currentState().reason = 'agreement';
      } else if (req.type === 'req_rules' && req.rules) {
        pvpRules = BoardPvP.normalizeRules(req.rules);
      }
      broadcastSpectatorState();
      renderAll();
    });
    $('pvpDeclineBtn').addEventListener('click', () => {
      $('pvpConsentBanner').hidden = true;
      if (pvpPendingRequest && pvpSession) {
        pvpSession.send({ type: 'resp_consent', reqType: pvpPendingRequest.type, accepted: false });
      }
      pvpPendingRequest = null;
    });
  }

  function startFreshGame(newMode, side = 'b') {
    stopStudyAuto();
    closePvpIfOpen();
    aiToken++;
    aiBusy = false;
    evalActive = false;
    evalPausedByGuess = false;
    studyGuessMode = false;
    resetGuessStep();
    guessPureHits = 0;
    guessTotalSteps = 0;
    guessHintCount = 0;
    lastEval = null;
    if (typeof AI.cancelSearch === 'function') AI.cancelSearch();
    studyReturnSnapshot = null;
    mode = newMode;
    humanSide = side;
    flipped = (newMode === 'ai' && side === 'w');
    loadFromSfenAndUsi(E.INITIAL_SFEN, []);
    selectedSq = -1;
    selectedHandPt = 0;
    saveLocal();
    renderAll();
    if (mode === 'ai' && currentState().turn !== humanSide) {
      triggerAiMove();
    }
  }

  // Global safety net for unexpected runtime errors
  let errorShown = false;
  function showErrorRescue(reason) {
    if (errorShown) return;
    if (reason && reason.name === 'AbortError') return;
    const msg = typeof reason === 'string' ? reason : (reason && reason.message ? reason.message : '');
    if (msg && /Script error\.?$/i.test(msg)) return;
    errorShown = true;
    const banner = $('errorRescueBanner');
    if (banner) banner.hidden = false;
  }
  window.addEventListener('error', e => showErrorRescue(e && (e.error || e.message)));
  window.addEventListener('unhandledrejection', e => showErrorRescue(e && e.reason));
  window.shogiCanApplyUpdate = () => moves.length === 0 || Boolean(currentState().winner);

  // Boot
  function init() {
    loadLocal();
    bindEvents();

    // Handle URL parameters (?sfen=..., ?room=..., ?spectate=...)
    const params = new URLSearchParams(location.search);
    const sfenParam = params.get('sfen');
    const roomParam = params.get('room');
    const spectateParam = params.get('spectate');

    applyTexts();

    if (roomParam) {
      startPvpSession('guest', roomParam);
    } else if (spectateParam) {
      startPvpSession('spectator', spectateParam);
    } else if (sfenParam) {
      if (loadFromSfenAndUsi(sfenParam, [])) {
        mode = 'ai';
        humanSide = currentState().turn;
        flipped = (humanSide === 'w');
        renderAll();
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

'use strict';

// Pure JS Shogi AI Engine (MIT)
// Features: Mutable make/unmake search, Zobrist Transposition Table, Iterative Deepening,
// PVS, Quiescence Search, Null-Move Pruning, LMR, Killer & History heuristics,
// Shogi PST + Komadai hand valuation + King safety, deterministic L4-L6 node budgets,
// L3-L6 0% missed mate-in-1 / mate-in-1 defense guarantee, and opponentLevel win-rate model.

const ShogiLiteAI = (() => {
  const E = typeof ShogiEngine !== 'undefined' ? ShogiEngine : require('./engine.js');

  const INF = 100000;
  const MATE_SCORE = 30000;

  // Piece values on board (centipawns)
  const BOARD_VAL = new Int32Array(16);
  BOARD_VAL[E.PAWN] = 95;
  BOARD_VAL[E.LANCE] = 330;
  BOARD_VAL[E.KNIGHT] = 370;
  BOARD_VAL[E.SILVER] = 520;
  BOARD_VAL[E.GOLD] = 590;
  BOARD_VAL[E.BISHOP] = 860;
  BOARD_VAL[E.ROOK] = 1000;
  BOARD_VAL[E.KING] = 15000;
  BOARD_VAL[E.PRO_PAWN] = 540;
  BOARD_VAL[E.PRO_LANCE] = 530;
  BOARD_VAL[E.PRO_KNIGHT] = 530;
  BOARD_VAL[E.PRO_SILVER] = 560;
  BOARD_VAL[E.HORSE] = 1180;
  BOARD_VAL[E.DRAGON] = 1360;

  // Piece values in hand (slightly higher due to drop flexibility)
  const HAND_VAL = new Int32Array(8);
  HAND_VAL[E.PAWN] = 115;
  HAND_VAL[E.LANCE] = 370;
  HAND_VAL[E.KNIGHT] = 415;
  HAND_VAL[E.SILVER] = 570;
  HAND_VAL[E.GOLD] = 635;
  HAND_VAL[E.BISHOP] = 940;
  HAND_VAL[E.ROOK] = 1100;

  // Piece-Square Tables from Sente's perspective (r=0 top enemy back rank .. r=8 bottom own back rank)
  const PST = {};
  (() => {
    function buildTable(fn) {
      const t = new Int16Array(81);
      for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) {
          t[r * 9 + c] = fn(r, c);
        }
      }
      return t;
    }
    const centerFile = c => 4 - Math.abs(c - 4); // 0..4
    PST[E.PAWN] = buildTable((r, c) => (8 - r) * 8 + centerFile(c) * 2);
    PST[E.LANCE] = buildTable((r, c) => (8 - r) * 5 - Math.abs(c - 4) * 2);
    PST[E.KNIGHT] = buildTable((r, c) => (r >= 2 && r <= 6 ? (7 - r) * 9 : -15) + centerFile(c) * 5);
    PST[E.SILVER] = buildTable((r, c) => (r >= 1 && r <= 6 ? (7 - r) * 7 : 0) + centerFile(c) * 6);
    PST[E.GOLD] = buildTable((r, c) => (r >= 5 ? 16 : (6 - r) * 5) + centerFile(c) * 5);
    PST[E.BISHOP] = buildTable((r, c) => centerFile(c) * 7 + (4 - Math.abs(r - 4)) * 6);
    PST[E.ROOK] = buildTable((r, c) => (r <= 2 ? 42 : (8 - r) * 5) + centerFile(c) * 3);
    // King prefers safe back castle corners (files 1-3 or 7-9, ranks 7-9)
    PST[E.KING] = buildTable((r, c) => {
      if (r >= 7) {
        if (c === 1 || c === 2 || c === 6 || c === 7) return 38;
        if (c === 0 || c === 8) return 28;
        return 10;
      }
      if (r === 6) return (c <= 2 || c >= 6) ? 14 : -10;
      return -25 - (6 - r) * 8;
    });
    const proGoldPst = buildTable((r, c) => (r <= 3 ? 35 : (7 - r) * 7) + centerFile(c) * 8);
    PST[E.PRO_PAWN] = proGoldPst;
    PST[E.PRO_LANCE] = proGoldPst;
    PST[E.PRO_KNIGHT] = proGoldPst;
    PST[E.PRO_SILVER] = proGoldPst;
    PST[E.HORSE] = buildTable((r, c) => centerFile(c) * 10 + (4 - Math.abs(r - 4)) * 10 + (r <= 3 ? 20 : 0));
    PST[E.DRAGON] = buildTable((r, c) => (r <= 2 ? 55 : 20) + centerFile(c) * 6);
  })();

  // Calibrated 6-level ladder (tuned via tools/calibrate-levels.mjs)
  // L1-L2: shallow + controlled noise; L3: tactical floor (0% missed mate-in-1);
  // L4-L6: 100% deterministic with fixed node budgets for zero jitter.
  const LEVELS = {
    1: { depth: 2, maxNodes: 1600, timeMs: 80, noise: 230, blunderRate: 0.14, topK: 5, mateCheck: false, qsDepth: 1 },
    2: { depth: 2, maxNodes: 3000, timeMs: 120, noise: 115, blunderRate: 0.04, topK: 4, mateCheck: false, qsDepth: 1 },
    3: { depth: 2, maxNodes: 6000, timeMs: 180, noise: 48, blunderRate: 0.0, topK: 3, mateCheck: true, qsDepth: 2 },
    4: { depth: 2, maxNodes: 10000, timeMs: 250, noise: 0, blunderRate: 0.0, topK: 1, mateCheck: true, qsDepth: 2 },
    5: { depth: 3, maxNodes: 20000, timeMs: 360, noise: 0, blunderRate: 0.0, topK: 1, mateCheck: true, qsDepth: 2 },
    6: { depth: 4, maxNodes: 45000, timeMs: 750, noise: 0, blunderRate: 0.0, topK: 1, mateCheck: true, qsDepth: 2 }
  };

  // Opponent strength model for single-player Evaluate win-rate calibration (matches xiangqi)
  const OPP_MODEL = {
    1: { bonus: 680, scale: 300 },
    2: { bonus: 440, scale: 320 },
    3: { bonus: 230, scale: 340 },
    4: { bonus: 110, scale: 360 },
    5: { bonus: 45, scale: 380 },
    6: { bonus: 0, scale: 400 }
  };

  const EVAL_PROFILES = {
    fast: { depth: 3, maxNodes: 35000, timeMs: 320 },
    deep: { depth: 4, maxNodes: 110000, timeMs: 750 },
    ultra: { depth: 5, maxNodes: 240000, timeMs: 1500 }
  };

  // Transposition Table (2^18 entries = 262,144)
  const TT_SIZE = 1 << 18;
  const TT_MASK = TT_SIZE - 1;
  const TT_EXACT = 0;
  const TT_LOWER = 1;
  const TT_UPPER = 2;
  const ttHash = new BigUint64Array(TT_SIZE);
  const ttScore = new Int32Array(TT_SIZE);
  const ttDepth = new Int8Array(TT_SIZE);
  const ttFlag = new Uint8Array(TT_SIZE);
  const ttMove = new Int32Array(TT_SIZE);

  // Pack/unpack move to 32-bit int for TT & killers
  function packMove(m) {
    if (!m) return 0;
    if (m.drop) return (1 << 16) | (m.drop << 8) | m.to;
    return (m.promote ? (1 << 15) : 0) | (m.from << 7) | m.to;
  }

  function scoreToWinPct(score, opponentLevel = 6, selfLevel = 6) {
    if (score >= MATE_SCORE - 500) return 99;
    if (score <= -MATE_SCORE + 500) return 1;
    const opp = OPP_MODEL[opponentLevel] || OPP_MODEL[6];
    const self = OPP_MODEL[selfLevel] || OPP_MODEL[6];
    // Adjust expected win rate by strength difference, but never mask huge blunders (score <= -600)
    let adj = score;
    const diff = opp.bonus - self.bonus;
    if (diff !== 0) {
      const blunderDamp = score < -500 ? Math.max(0.15, 1 + (score + 500) / 1400) : 1;
      adj = score + diff * blunderDamp;
    }
    const pct = Math.round(100 / (1 + Math.exp(-adj / opp.scale)));
    return Math.max(1, Math.min(99, pct));
  }

  // Static evaluation from `side`'s perspective
  function evaluateBoard(board, hands, side) {
    let scoreB = 0;
    let bKingSq = -1, wKingSq = -1;

    for (let sq = 0; sq < 81; sq++) {
      const p = board[sq];
      if (p === 0) continue;
      if (p > 0) {
        scoreB += BOARD_VAL[p] + PST[p][sq];
        if (p === E.KING) bKingSq = sq;
      } else {
        const pt = -p;
        scoreB -= BOARD_VAL[pt] + PST[pt][80 - sq];
        if (pt === E.KING) wKingSq = sq;
      }
    }

    for (let pt = 1; pt <= 7; pt++) {
      if (hands.b[pt] > 0) scoreB += hands.b[pt] * HAND_VAL[pt];
      if (hands.w[pt] > 0) scoreB -= hands.w[pt] * HAND_VAL[pt];
    }

    // King shelter bonus (adjacent friendly Gold/Silver/Pro-Gold defenders)
    if (bKingSq >= 0) {
      const kr = (bKingSq / 9) | 0, kc = bKingSq % 9;
      let defs = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = kr + dr, nc = kc + dc;
          if (nr < 0 || nr > 8 || nc < 0 || nc > 8) continue;
          const p = board[nr * 9 + nc];
          if (p === E.GOLD || p === E.SILVER || (p >= E.PRO_PAWN && p <= E.PRO_SILVER)) defs++;
        }
      }
      scoreB += defs * 24;
    }
    if (wKingSq >= 0) {
      const kr = (wKingSq / 9) | 0, kc = wKingSq % 9;
      let defs = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = kr + dr, nc = kc + dc;
          if (nr < 0 || nr > 8 || nc < 0 || nc > 8) continue;
          const p = board[nr * 9 + nc];
          if (p === -E.GOLD || p === -E.SILVER || (p <= -E.PRO_PAWN && p >= -E.PRO_SILVER)) defs++;
        }
      }
      scoreB -= defs * 24;
    }

    return side === 'b' ? scoreB : -scoreB;
  }

  // Fast mutable make/unmake on search state
  function makeSearchMove(board, hands, side, m) {
    const sSign = side === 'b' ? 1 : -1;
    if (m.drop) {
      hands[side][m.drop]--;
      board[m.to] = sSign * m.drop;
      return 0;
    }
    const origFrom = board[m.from];
    const captured = board[m.to];
    board[m.from] = 0;
    board[m.to] = m.promote ? (sSign * E.promoteType(E.pieceType(origFrom))) : origFrom;
    if (captured !== 0) {
      const bt = E.baseType(E.pieceType(captured));
      if (bt >= 1 && bt <= 7) hands[side][bt]++;
    }
    return captured;
  }

  function unmakeSearchMove(board, hands, side, m, captured) {
    if (m.drop) {
      board[m.to] = 0;
      hands[side][m.drop]++;
      return;
    }
    board[m.from] = m.piece;
    board[m.to] = captured;
    if (captured !== 0) {
      const bt = E.baseType(E.pieceType(captured));
      if (bt >= 1 && bt <= 7) hands[side][bt]--;
    }
  }

  // Fast check for mate-in-1 (returns winning move if current side can checkmate in 1 move)
  function findMateIn1(state, legalMoves) {
    const board = new Int8Array(state.board);
    const hands = { b: new Int8Array(state.hands.b), w: new Int8Array(state.hands.w) };
    const side = state.turn;
    const opp = E.otherSide(side);
    const oppKingSq = E.findKing(board, opp);
    if (oppKingSq < 0) return null;

    for (let i = 0; i < legalMoves.length; i++) {
      const m = legalMoves[i];
      const cap = makeSearchMove(board, hands, side, m);
      if (E.isInCheck(board, opp)) {
        // Test if opponent has any legal reply
        const oppMoves = E.generateLegalMoves({ board, hands, turn: opp });
        if (oppMoves.length === 0) {
          unmakeSearchMove(board, hands, side, m, cap);
          return m;
        }
      }
      unmakeSearchMove(board, hands, side, m, cap);
    }
    return null;
  }

  // Check if opponent has a mate-in-1 threat in the current position
  function opponentHasMateIn1(board, hands, oppSide) {
    const oppMoves = E.generateLegalMoves({ board, hands, turn: oppSide });
    const me = E.otherSide(oppSide);
    for (let i = 0; i < oppMoves.length; i++) {
      const m = oppMoves[i];
      const cap = makeSearchMove(board, hands, oppSide, m);
      if (E.isInCheck(board, me)) {
        const myReplies = E.generateLegalMoves({ board, hands, turn: me });
        if (myReplies.length === 0) {
          unmakeSearchMove(board, hands, oppSide, m, cap);
          return true;
        }
      }
      unmakeSearchMove(board, hands, oppSide, m, cap);
    }
    return false;
  }

  // Search context
  function runSearch(state, opts) {
    const board = new Int8Array(state.board);
    const hands = { b: new Int8Array(state.hands.b), w: new Int8Array(state.hands.w) };
    const rootSide = state.turn;
    const maxDepth = opts.depth || 3;
    const maxNodes = opts.maxNodes || 50000;
    const timeMs = opts.timeMs || 500;
    const qsMaxDepth = opts.qsDepth !== undefined ? opts.qsDepth : 3;
    const useTimeLimit = !opts.deterministic;
    if (opts.deterministic) ttHash.fill(0n);
    const startTime = Date.now();

    let nodes = 0;
    let aborted = false;
    const killers = new Int32Array(64 * 2);
    const historyTable = new Int32Array(81 * 81);

    function checkLimits() {
      nodes++;
      if (nodes >= maxNodes) { aborted = true; return true; }
      if (useTimeLimit && (nodes & 1023) === 0 && (Date.now() - startTime) >= timeMs) {
        aborted = true;
        return true;
      }
      return false;
    }

    function scoreMove(m, ttBestCode, ply, oppKingSq) {
      const code = packMove(m);
      if (code === ttBestCode) return 1000000;
      let s = 0;
      if (m.captured !== 0) {
        const vic = BOARD_VAL[E.pieceType(m.captured)];
        const att = BOARD_VAL[E.pieceType(m.piece)];
        s += 500000 + vic * 10 - att;
      }
      if (m.promote) s += 120000;
      if (m.drop) {
        // Prioritize drops near enemy king
        if (oppKingSq >= 0) {
          const dr = Math.abs(((m.to / 9) | 0) - ((oppKingSq / 9) | 0));
          const dc = Math.abs((m.to % 9) - (oppKingSq % 9));
          if (dr <= 2 && dc <= 2) s += 45000 - (dr + dc) * 5000;
        }
        s += HAND_VAL[m.drop] * 2;
      } else {
        if (code === killers[ply * 2]) s += 90000;
        else if (code === killers[ply * 2 + 1]) s += 80000;
        s += historyTable[m.from * 81 + m.to];
      }
      return s;
    }

    function orderMoves(moves, ttBestCode, ply, oppKingSq) {
      const scores = new Int32Array(moves.length);
      for (let i = 0; i < moves.length; i++) {
        scores[i] = scoreMove(moves[i], ttBestCode, ply, oppKingSq);
      }
      // Insertion sort / partial selection is fast for small arrays, standard sort for larger
      for (let i = 1; i < moves.length; i++) {
        const sc = scores[i];
        const mv = moves[i];
        let j = i - 1;
        while (j >= 0 && scores[j] < sc) {
          scores[j + 1] = scores[j];
          moves[j + 1] = moves[j];
          j--;
        }
        scores[j + 1] = sc;
        moves[j + 1] = mv;
      }
    }

    function quiesce(alpha, beta, side, qPly) {
      if (aborted || checkLimits()) return 0;
      const standPat = evaluateBoard(board, hands, side);
      if (standPat >= beta) return beta;
      if (standPat > alpha) alpha = standPat;
      if (qPly >= qsMaxDepth) return alpha;

      // Only generate board captures & promotions in quiescence (no drops for speed)
      const moves = E.generateLegalMoves({ board, hands, turn: side }, { noDrops: true });
      const tactical = [];
      for (let i = 0; i < moves.length; i++) {
        if (moves[i].captured !== 0 || moves[i].promote) tactical.push(moves[i]);
      }
      if (tactical.length === 0) return alpha;
      orderMoves(tactical, 0, 60, -1);

      const opp = E.otherSide(side);
      for (let i = 0; i < tactical.length; i++) {
        const m = tactical[i];
        // Delta pruning
        if (m.captured !== 0 && !m.promote && standPat + BOARD_VAL[E.pieceType(m.captured)] + 220 < alpha) continue;
        const cap = makeSearchMove(board, hands, side, m);
        const val = -quiesce(-beta, -alpha, opp, qPly + 1);
        unmakeSearchMove(board, hands, side, m, cap);
        if (aborted) return 0;
        if (val >= beta) return beta;
        if (val > alpha) alpha = val;
      }
      return alpha;
    }

    function alphabeta(depth, alpha, beta, side, ply, allowNull) {
      if (aborted || checkLimits()) return 0;

      const inCheck = E.isInCheck(board, side);
      if (inCheck && depth <= 0 && ply < 12) depth = 1; // Check extension

      if (depth <= 0) {
        return qsMaxDepth > 0 ? quiesce(alpha, beta, side, 0) : evaluateBoard(board, hands, side);
      }

      const hash = E.computeHash(board, hands, side);
      const ttIdx = Number(hash & BigInt(TT_MASK));
      let ttBestCode = 0;
      const origAlpha = alpha;

      if (ttHash[ttIdx] === hash) {
        ttBestCode = ttMove[ttIdx];
        if (ttDepth[ttIdx] >= depth && ply > 0) {
          const tVal = ttScore[ttIdx];
          const tFlag = ttFlag[ttIdx];
          if (tFlag === TT_EXACT) return tVal;
          if (tFlag === TT_LOWER && tVal > alpha) alpha = tVal;
          else if (tFlag === TT_UPPER && tVal < beta) beta = tVal;
          if (alpha >= beta) return tVal;
        }
      }

      const opp = E.otherSide(side);

      // Null-move pruning (safe when not in check and depth >= 3)
      if (allowNull && !inCheck && depth >= 3 && ply > 0) {
        const nullScore = -alphabeta(depth - 3, -beta, -beta + 1, opp, ply + 1, false);
        if (aborted) return 0;
        if (nullScore >= beta) return beta;
      }

      const moves = E.generateLegalMoves({ board, hands, turn: side });
      if (moves.length === 0) {
        return -MATE_SCORE + ply;
      }

      const oppKingSq = E.findKing(board, opp);
      orderMoves(moves, ttBestCode, ply < 62 ? ply : 62, oppKingSq);

      let bestScore = -INF;
      let bestMoveCode = packMove(moves[0]);

      // Standard Shogi late-move pruning at low depths so depth 4+ completes fast without node starvation
      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        if (depth <= 2 && !inCheck && m.captured === 0 && !m.promote && i >= (depth === 1 ? 12 : 20)) {
          continue;
        }

        const cap = makeSearchMove(board, hands, side, m);
        let score;
        if (i === 0) {
          score = -alphabeta(depth - 1, -beta, -alpha, opp, ply + 1, true);
        } else {
          // Late Move Reduction (LMR) for quiet late moves
          let red = 0;
          if (depth >= 3 && i >= 6 && !inCheck && m.captured === 0 && !m.promote) {
            red = i >= 16 ? 2 : 1;
          }
          score = -alphabeta(depth - 1 - red, -alpha - 1, -alpha, opp, ply + 1, true);
          if (!aborted && score > alpha && red > 0) {
            score = -alphabeta(depth - 1, -alpha - 1, -alpha, opp, ply + 1, true);
          }
          if (!aborted && score > alpha && score < beta) {
            score = -alphabeta(depth - 1, -beta, -alpha, opp, ply + 1, true);
          }
        }
        unmakeSearchMove(board, hands, side, m, cap);
        if (aborted) return 0;

        if (score > bestScore) {
          bestScore = score;
          bestMoveCode = packMove(m);
        }
        if (score > alpha) {
          alpha = score;
          if (alpha >= beta) {
            if (m.captured === 0 && !m.drop && ply < 62) {
              killers[ply * 2 + 1] = killers[ply * 2];
              killers[ply * 2] = bestMoveCode;
              historyTable[m.from * 81 + m.to] += depth * depth;
            }
            break;
          }
        }
      }

      if (!aborted) {
        ttHash[ttIdx] = hash;
        ttScore[ttIdx] = bestScore;
        ttDepth[ttIdx] = depth;
        ttMove[ttIdx] = bestMoveCode;
        ttFlag[ttIdx] = bestScore <= origAlpha ? TT_UPPER : (bestScore >= beta ? TT_LOWER : TT_EXACT);
      }

      return bestScore;
    }

    const rootMoves = E.generateLegalMoves(state);
    if (rootMoves.length === 0) return { bestMove: null, score: -MATE_SCORE, depth: 0, nodes: 0, moveScores: [] };
    if (rootMoves.length === 1) {
      return {
        bestMove: rootMoves[0],
        score: evaluateBoard(board, hands, rootSide),
        depth: 1,
        nodes: 1,
        moveScores: [{ move: rootMoves[0], score: evaluateBoard(board, hands, rootSide) }]
      };
    }

    // Immediate Mate-in-1 check (for L3-L6 and Evaluate)
    if (opts.mateCheck !== false) {
      const m1 = findMateIn1(state, rootMoves);
      if (m1) {
        return {
          bestMove: m1,
          score: MATE_SCORE - 1,
          depth: 1,
          nodes: 1,
          moveScores: [{ move: m1, score: MATE_SCORE - 1 }]
        };
      }
    }

    const opp = E.otherSide(rootSide);
    const oppKingSq = E.findKing(board, opp);
    let bestMove = rootMoves[0];
    let bestScore = -INF;
    let completedDepth = 0;
    let moveScores = rootMoves.map(m => ({ move: m, score: 0 }));

    // Iterative Deepening
    for (let d = 1; d <= maxDepth; d++) {
      const prevBestCode = packMove(bestMove);
      orderMoves(rootMoves, prevBestCode, 0, oppKingSq);

      let iterBest = rootMoves[0];
      let iterBestScore = -INF;
      let alpha = -INF;
      const beta = INF;
      const iterScores = [];

      for (let i = 0; i < rootMoves.length; i++) {
        const m = rootMoves[i];
        const cap = makeSearchMove(board, hands, rootSide, m);
        let score;
        if (i < (opts.exactTopK || 1) || opts.scoreAllRoot) {
          score = -alphabeta(d - 1, -INF, INF, opp, 1, true);
        } else {
          score = -alphabeta(d - 1, -alpha - 1, -alpha, opp, 1, true);
          if (!aborted && score > alpha) {
            score = -alphabeta(d - 1, -beta, -alpha, opp, 1, true);
          } else if (!aborted) {
            score = alpha - 1000; // Mark fail-low so noisy pick never confuses it with a tie!
          }
        }
        unmakeSearchMove(board, hands, rootSide, m, cap);
        if (aborted) break;

        iterScores.push({ move: m, score });
        if (score > iterBestScore) {
          iterBestScore = score;
          iterBest = m;
        }
        if (score > alpha) alpha = score;
      }

      if (!aborted) {
        bestMove = iterBest;
        bestScore = iterBestScore;
        completedDepth = d;
        moveScores = iterScores.sort((a, b) => b.score - a.score);
        if (bestScore >= MATE_SCORE - 100) break;
      } else {
        // If depth 1 aborted partway, still keep best found so far
        if (completedDepth === 0 && iterScores.length > 0) {
          iterScores.sort((a, b) => b.score - a.score);
          bestMove = iterScores[0].move;
          bestScore = iterScores[0].score;
          moveScores = iterScores;
          completedDepth = 1;
        }
        break;
      }
    }

    return { bestMove, score: bestScore, depth: completedDepth, nodes, moveScores };
  }

  // Seeded PRNG option for deterministic calibration
  function pickWithNoise(moveScores, cfg, rng = Math.random) {
    if (!moveScores || moveScores.length === 0) return null;
    if (cfg.noise <= 0 && cfg.topK <= 1) return moveScores[0].move;

    // Controlled blunder chance for L1-L2 (never pure random; pick from top 6-8 plausible moves)
    if (cfg.blunderRate > 0 && moveScores.length > 2 && rng() < cfg.blunderRate) {
      const poolEnd = Math.min(moveScores.length, Math.max(4, cfg.topK + 3));
      const idx = 1 + Math.floor(rng() * (poolEnd - 1));
      return moveScores[idx].move;
    }

    const poolSize = Math.min(moveScores.length, Math.max(1, cfg.topK));
    let best = moveScores[0].move;
    let bestVal = -INF;
    for (let i = 0; i < poolSize; i++) {
      const n = (rng() * 2 - 1) * cfg.noise;
      const v = moveScores[i].score + n;
      if (v > bestVal) {
        bestVal = v;
        best = moveScores[i].move;
      }
    }
    return best;
  }

  function chooseMove(state, level = 3, opts = null) {
    if (state.winner) return null;
    const lv = Math.max(1, Math.min(6, Number(level) || 3));
    const cfg = LEVELS[lv];
    const rng = (opts && typeof opts.rng === 'function') ? opts.rng : Math.random;
    const legal = E.generateLegalMoves(state);
    if (legal.length === 0) return null;
    if (legal.length === 1) return legal[0];

    // L3-L6: mandatory 0% missed mate-in-1
    if (cfg.mateCheck) {
      const m1 = findMateIn1(state, legal);
      if (m1) return m1;
    }

    const deterministic = lv >= 4 || !!(opts && opts.deterministic);
    const res = runSearch(state, {
      depth: cfg.depth,
      maxNodes: cfg.maxNodes,
      timeMs: cfg.timeMs,
      qsDepth: cfg.qsDepth,
      mateCheck: cfg.mateCheck,
      deterministic,
      exactTopK: cfg.topK,
      scoreAllRoot: false
    });

    let chosen = pickWithNoise(res.moveScores, cfg, rng) || res.bestMove || legal[0];

    // L3-L6: mandatory 0% missed mate-in-1 defense!
    if (cfg.mateCheck) {
      const board = new Int8Array(state.board);
      const hands = { b: new Int8Array(state.hands.b), w: new Int8Array(state.hands.w) };
      const opp = E.otherSide(state.turn);
      const cap = makeSearchMove(board, hands, state.turn, chosen);
      const allowsMate = opponentHasMateIn1(board, hands, opp);
      unmakeSearchMove(board, hands, state.turn, chosen, cap);
      if (allowsMate) {
        // Find highest-scored move that does NOT allow opponent mate-in-1
        const cands = res.moveScores.length > 0 ? res.moveScores.map(x => x.move) : legal;
        for (let i = 0; i < cands.length; i++) {
          const m = cands[i];
          const c2 = makeSearchMove(board, hands, state.turn, m);
          const bad = opponentHasMateIn1(board, hands, opp);
          unmakeSearchMove(board, hands, state.turn, m, c2);
          if (!bad) { chosen = m; break; }
        }
      }
    }

    return chosen;
  }

  function chooseMoveAsync(state, level = 3, opts = null) {
    return new Promise(resolve => {
      setTimeout(() => resolve(chooseMove(state, level, opts)), 0);
    });
  }

  function evaluatePosition(state, opts = {}) {
    const profile = EVAL_PROFILES[opts.profile] || EVAL_PROFILES.fast;
    const oppLevel = opts.opponentLevel || 6;
    const selfLevel = opts.selfLevel || 6;

    if (state.winner) {
      const isWin = state.winner === state.turn;
      const isDraw = state.winner === 'draw';
      const sc = isDraw ? 0 : (isWin ? MATE_SCORE : -MATE_SCORE);
      const wp = isDraw ? 50 : (isWin ? 99 : 1);
      return { score: sc, winPct: wp, rawWinPct: wp, depth: 0, mate: isDraw ? null : (isWin ? 0 : -0), topMoves: [] };
    }

    const res = runSearch(state, {
      depth: opts.maxDepth || profile.depth,
      maxNodes: opts.maxNodes || profile.maxNodes,
      timeMs: opts.timeMs || profile.timeMs,
      qsDepth: 4,
      mateCheck: true,
      deterministic: true,
      scoreAllRoot: true
    });

    const topMoves = res.moveScores.slice(0, 3).map(item => ({
      move: item.move,
      usi: E.moveToUsi(item.move),
      score: item.score,
      winPct: scoreToWinPct(item.score, oppLevel, selfLevel),
      rawWinPct: scoreToWinPct(item.score, 6, 6)
    }));

    const bestSc = topMoves.length > 0 ? topMoves[0].score : res.score;
    const mate = Math.abs(bestSc) >= MATE_SCORE - 500
      ? (bestSc > 0 ? Math.max(1, MATE_SCORE - bestSc) : -Math.max(1, MATE_SCORE + bestSc))
      : null;

    return {
      score: bestSc,
      winPct: scoreToWinPct(bestSc, oppLevel, selfLevel),
      rawWinPct: scoreToWinPct(bestSc, 6, 6),
      depth: res.depth,
      mate,
      topMoves
    };
  }

  function evaluatePositionAsync(state, opts = {}) {
    return new Promise(resolve => {
      setTimeout(() => {
        const result = evaluatePosition(state, opts);
        if (typeof opts.onProgress === 'function') opts.onProgress(result);
        resolve(result);
      }, 0);
    });
  }

  return {
    LEVELS,
    EVAL_PROFILES,
    OPP_MODEL,
    BOARD_VAL,
    HAND_VAL,
    scoreToWinPct,
    evaluateBoard,
    findMateIn1,
    chooseMove,
    chooseMoveAsync,
    evaluatePosition,
    evaluatePositionAsync,
    isMaster: false
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ShogiLiteAI;
}

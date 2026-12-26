'use strict';

// Standard Hon-Shogi (9x9 Japanese Chess) Rules Engine
// Pure JS, zero dependencies, browser & Node.js compatible.
// Board: Int8Array(81), sq = r * 9 + c (r=0..8 top..bottom, c=0..8 left..right, i.e., file 9..1, rank a..i).
// Positive (+1..+15) = Sente ('b', Black, moves UP r-1); Negative (-1..-15) = Gote ('w', White, moves DOWN r+1).

const ShogiEngine = (() => {
  const ROWS = 9;
  const COLS = 9;
  const BOARD_SIZE = 81;

  // Base piece types (1..8)
  const EMPTY = 0;
  const PAWN = 1;       // P 歩
  const LANCE = 2;      // L 香
  const KNIGHT = 3;     // N 桂
  const SILVER = 4;     // S 銀
  const GOLD = 5;       // G 金
  const BISHOP = 6;     // B 角
  const ROOK = 7;       // R 飛
  const KING = 8;       // K 玉/王

  // Promoted piece types (base | 8)
  const PROMOTED_FLAG = 8;
  const PRO_PAWN = 9;    // +P と
  const PRO_LANCE = 10;  // +L 杏 (成香)
  const PRO_KNIGHT = 11; // +N 圭 (成桂)
  const PRO_SILVER = 12; // +S 全 (成銀)
  const HORSE = 14;      // +B 馬 (龍馬)
  const DRAGON = 15;     // +R 龍 (龍王)

  const HAND_TYPES = [ROOK, BISHOP, GOLD, SILVER, KNIGHT, LANCE, PAWN]; // standard display order
  const MAX_PIECE_COUNTS = { 1: 18, 2: 4, 3: 4, 4: 4, 5: 4, 6: 2, 7: 2, 8: 2 };

  const INITIAL_SFEN = 'lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1';

  const TYPE_TO_CHAR = {
    1: 'P', 2: 'L', 3: 'N', 4: 'S', 5: 'G', 6: 'B', 7: 'R', 8: 'K',
    9: '+P', 10: '+L', 11: '+N', 12: '+S', 14: '+B', 15: '+R'
  };
  const CHAR_TO_TYPE = {
    P: 1, L: 2, N: 3, S: 4, G: 5, B: 6, R: 7, K: 8
  };

  // Kanji labels (Sente uses 玉, Gote uses 王 by tradition)
  const KANJI_ONE = {
    1: '歩', 2: '香', 3: '桂', 4: '銀', 5: '金', 6: '角', 7: '飛', 8: '玉',
    9: 'と', 10: '杏', 11: '圭', 12: '全', 14: '馬', 15: '龍'
  };
  const KANJI_GOTE_KING = '王';
  const KANJI_FULL = {
    1: '歩兵', 2: '香車', 3: '桂馬', 4: '銀將', 5: '金將', 6: '角行', 7: '飛車', 8: '玉將',
    9: 'と金', 10: '成香', 11: '成桂', 12: '成銀', 14: '龍馬', 15: '龍王'
  };
  const INTL_LABEL = {
    1: 'P', 2: 'L', 3: 'N', 4: 'S', 5: 'G', 6: 'B', 7: 'R', 8: 'K',
    9: '+P', 10: '+L', 11: '+N', 12: '+S', 14: '+B', 15: '+R'
  };
  const RANK_KANJI = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const FILE_FULLWIDTH = ['９', '８', '７', '６', '５', '４', '３', '２', '１'];
  const CSA_CODE = {
    1: 'FU', 2: 'KY', 3: 'KE', 4: 'GI', 5: 'KI', 6: 'KA', 7: 'HI', 8: 'OU',
    9: 'TO', 10: 'NY', 11: 'NK', 12: 'NG', 14: 'UM', 15: 'RY'
  };
  const CSA_TO_TYPE = Object.fromEntries(Object.entries(CSA_CODE).map(([k, v]) => [v, Number(k)]));

  // Direction offsets (dr, dc) for Sente ('b', moving toward r=0). For Gote ('w'), negate both dr and dc.
  const GOLD_DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, 0]];
  const SILVER_DIRS = [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 1]];
  const KING_DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const KNIGHT_DIRS = [[-2, -1], [-2, 1]];
  const ORTHO_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const DIAG_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

  function sideSign(side) { return side === 'b' ? 1 : -1; }
  function otherSide(side) { return side === 'b' ? 'w' : 'b'; }
  function pieceSide(p) { return p > 0 ? 'b' : (p < 0 ? 'w' : null); }
  function pieceType(p) { return p < 0 ? -p : p; }
  function isPromoted(pt) { return pt > 8; }
  function baseType(pt) { return pt > 8 ? (pt & 7) : pt; }
  function canPromoteType(pt) { return pt >= 1 && pt <= 7 && pt !== GOLD; }
  function promoteType(pt) { return canPromoteType(pt) ? (pt | PROMOTED_FLAG) : pt; }
  function inPromoZone(side, r) { return side === 'b' ? r <= 2 : r >= 6; }

  function mustPromote(side, pt, toR) {
    if (pt === PAWN || pt === LANCE) return side === 'b' ? toR === 0 : toR === 8;
    if (pt === KNIGHT) return side === 'b' ? toR <= 1 : toR >= 7;
    return false;
  }

  function isDeadDropSquare(side, basePt, r) {
    if (basePt === PAWN || basePt === LANCE) return side === 'b' ? r === 0 : r === 8;
    if (basePt === KNIGHT) return side === 'b' ? r <= 1 : r >= 7;
    return false;
  }

  // Deterministic 32-bit xorshift PRNG for Zobrist hashing (two 32-bit halves -> BigInt 64-bit)
  const ZOBRIST_BOARD = new Array(81);
  const ZOBRIST_HAND = { b: new Array(8), w: new Array(8) };
  let ZOBRIST_TURN = 0n;
  (() => {
    let s = 0x9e3779b9;
    function next32() {
      s ^= (s << 13) >>> 0;
      s ^= (s >>> 17) >>> 0;
      s ^= (s << 5) >>> 0;
      return s >>> 0;
    }
    function next64() {
      return (BigInt(next32()) << 32n) | BigInt(next32());
    }
    for (let sq = 0; sq < 81; sq++) {
      ZOBRIST_BOARD[sq] = new Array(32);
      for (let i = 0; i < 32; i++) ZOBRIST_BOARD[sq][i] = next64();
    }
    for (let pt = 0; pt < 8; pt++) {
      ZOBRIST_HAND.b[pt] = new Array(20);
      ZOBRIST_HAND.w[pt] = new Array(20);
      for (let c = 0; c < 20; c++) {
        ZOBRIST_HAND.b[pt][c] = next64();
        ZOBRIST_HAND.w[pt][c] = next64();
      }
    }
    ZOBRIST_TURN = next64();
  })();

  function pieceIndex(p) {
    // Map signed piece (-15..+15, excluding 0) to 0..31
    return p > 0 ? p : (16 + (-p));
  }

  function computeHash(board, hands, turn) {
    let h = turn === 'w' ? ZOBRIST_TURN : 0n;
    for (let sq = 0; sq < 81; sq++) {
      const p = board[sq];
      if (p !== 0) h ^= ZOBRIST_BOARD[sq][pieceIndex(p)];
    }
    for (let pt = 1; pt <= 7; pt++) {
      const cb = hands.b[pt];
      const cw = hands.w[pt];
      if (cb > 0) h ^= ZOBRIST_HAND.b[pt][cb < 20 ? cb : 19];
      if (cw > 0) h ^= ZOBRIST_HAND.w[pt][cw < 20 ? cw : 19];
    }
    return h;
  }

  function sqToFileRank(sq) {
    const r = (sq / 9) | 0;
    const c = sq % 9;
    return { file: 9 - c, rank: r + 1, r, c };
  }

  function fileRankToSq(file, rank) {
    if (file < 1 || file > 9 || rank < 1 || rank > 9) return -1;
    return (rank - 1) * 9 + (9 - file);
  }

  function sqToUsi(sq) {
    const r = (sq / 9) | 0;
    const c = sq % 9;
    return String(9 - c) + String.fromCharCode(97 + r);
  }

  function usiToSq(str) {
    if (!str || str.length !== 2) return -1;
    const file = str.charCodeAt(0) - 48;
    const r = str.charCodeAt(1) - 97;
    if (file < 1 || file > 9 || r < 0 || r > 8) return -1;
    return r * 9 + (9 - file);
  }

  function moveToUsi(m) {
    if (!m) return '';
    if (m.drop) return TYPE_TO_CHAR[m.drop] + '*' + sqToUsi(m.to);
    return sqToUsi(m.from) + sqToUsi(m.to) + (m.promote ? '+' : '');
  }

  function positionKey(board, hands, turn) {
    // Canonical SFEN without move number: exact key for Sennichite
    let out = '';
    for (let r = 0; r < 9; r++) {
      if (r > 0) out += '/';
      let empty = 0;
      for (let c = 0; c < 9; c++) {
        const p = board[r * 9 + c];
        if (p === 0) {
          empty++;
        } else {
          if (empty > 0) { out += empty; empty = 0; }
          const sym = TYPE_TO_CHAR[p > 0 ? p : -p];
          out += p > 0 ? sym : sym.toLowerCase();
        }
      }
      if (empty > 0) out += empty;
    }
    out += ' ' + turn + ' ';
    let handStr = '';
    for (const pt of HAND_TYPES) {
      const n = hands.b[pt];
      if (n > 0) handStr += (n > 1 ? String(n) : '') + TYPE_TO_CHAR[pt];
    }
    for (const pt of HAND_TYPES) {
      const n = hands.w[pt];
      if (n > 0) handStr += (n > 1 ? String(n) : '') + TYPE_TO_CHAR[pt].toLowerCase();
    }
    out += handStr || '-';
    return out;
  }

  function toSfen(state) {
    return positionKey(state.board, state.hands, state.turn) + ' ' + state.moveNumber;
  }

  function findKing(board, side) {
    const target = side === 'b' ? KING : -KING;
    for (let sq = 0; sq < 81; sq++) {
      if (board[sq] === target) return sq;
    }
    return -1;
  }

  // Fast attack detection: is `sq` attacked by any piece of `attackerSide`?
  function isSquareAttacked(board, sq, attackerSide) {
    const r = (sq / 9) | 0;
    const c = sq % 9;
    const aSign = attackerSide === 'b' ? 1 : -1;
    // Direction from victim square `sq` toward attacker (opposite of attacker's forward):
    // Sente attacks UP (dr = -1), so a Sente pawn attacking `sq` stands at r + 1.
    const fwd = aSign === 1 ? -1 : 1; // attacker forward dr

    // 1. Pawn attack: attacker stands at (r - fwd, c)
    const pr = r - fwd;
    if (pr >= 0 && pr < 9) {
      const p = board[pr * 9 + c];
      if (p === aSign * PAWN) return true;
    }

    // 2. Knight attack: attacker stands at (r - 2*fwd, c +- 1)
    const kr = r - 2 * fwd;
    if (kr >= 0 && kr < 9) {
      if (c > 0 && board[kr * 9 + c - 1] === aSign * KNIGHT) return true;
      if (c < 8 && board[kr * 9 + c + 1] === aSign * KNIGHT) return true;
    }

    // 3. Adjacent 8 squares: King, Gold/Pro-Gold, Silver, Horse (ortho), Dragon (diag)
    for (let i = 0; i < 8; i++) {
      const dr = KING_DIRS[i][0];
      const dc = KING_DIRS[i][1];
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr > 8 || nc < 0 || nc > 8) continue;
      const p = board[nr * 9 + nc];
      if (p === 0 || (p > 0) !== (aSign > 0)) continue;
      const pt = p > 0 ? p : -p;
      if (pt === KING) return true;
      const isOrtho = (dr === 0 || dc === 0);
      if (isOrtho && pt === HORSE) return true;
      if (!isOrtho && pt === DRAGON) return true;
      // Vector from attacker (nr, nc) to sq (r, c) is (-dr, -dc).
      // In attacker's frame (where forward is `fwd`), relative forward step is (-dr) * fwd (positive = attacker moving forward).
      //Wait: if aSign===1 (fwd=-1), attacker at r+1 moving to r has -dr = -1, (-dr)*fwd = +1 (forward!).
      // If aSign===-1 (fwd=+1), attacker at r-1 moving to r has -dr = +1, (-dr)*fwd = +1 (forward!).
      const relFwd = (-dr) * fwd; // +1 = forward, 0 = sideways, -1 = backward
      if (pt === GOLD || pt === PRO_PAWN || pt === PRO_LANCE || pt === PRO_KNIGHT || pt === PRO_SILVER) {
        // Gold attacks: forward (all 3), sideways (2), backward ortho (1) — i.e., everything except backward diagonal!
        if (!(relFwd === -1 && dc !== 0)) return true;
      } else if (pt === SILVER) {
        // Silver attacks: forward (all 3) and backward diagonal (2)
        if (relFwd === 1 || (relFwd === -1 && dc !== 0)) return true;
      }
    }

    // 4. Sliding orthogonal: Rook, Dragon, and Lance (only from behind in attacker's forward direction, i.e., stepping by -fwd)
    for (let i = 0; i < 4; i++) {
      const dr = ORTHO_DIRS[i][0];
      const dc = ORTHO_DIRS[i][1];
      let nr = r + dr;
      let nc = c + dc;
      while (nr >= 0 && nr < 9 && nc >= 0 && nc < 9) {
        const p = board[nr * 9 + nc];
        if (p !== 0) {
          if ((p > 0) === (aSign > 0)) {
            const pt = p > 0 ? p : -p;
            if (pt === ROOK || pt === DRAGON) return true;
            if (pt === LANCE && dc === 0 && dr === -fwd) return true;
          }
          break;
        }
        nr += dr;
        nc += dc;
      }
    }

    // 5. Sliding diagonal: Bishop, Horse
    for (let i = 0; i < 4; i++) {
      const dr = DIAG_DIRS[i][0];
      const dc = DIAG_DIRS[i][1];
      let nr = r + dr;
      let nc = c + dc;
      while (nr >= 0 && nr < 9 && nc >= 0 && nc < 9) {
        const p = board[nr * 9 + nc];
        if (p !== 0) {
          if ((p > 0) === (aSign > 0)) {
            const pt = p > 0 ? p : -p;
            if (pt === BISHOP || pt === HORSE) return true;
          }
          break;
        }
        nr += dr;
        nc += dc;
      }
    }

    return false;
  }

  function isInCheck(board, side) {
    const ksq = findKing(board, side);
    if (ksq < 0) return false;
    return isSquareAttacked(board, ksq, otherSide(side));
  }

  function hasPawnOnFile(board, side, c) {
    const target = side === 'b' ? PAWN : -PAWN;
    for (let r = 0; r < 9; r++) {
      if (board[r * 9 + c] === target) return true;
    }
    return false;
  }

  // Generate pseudo-legal board moves (no drops) for `side`
  function generatePseudoBoardMoves(board, side, out) {
    const sSign = side === 'b' ? 1 : -1;
    const fwd = sSign === 1 ? -1 : 1;

    function pushStep(from, fromR, to, p, pt) {
      const target = board[to];
      if (target !== 0 && (target > 0) === (sSign > 0)) return false; // blocked by own piece
      const toR = (to / 9) | 0;
      const canPro = canPromoteType(pt) && (inPromoZone(side, fromR) || inPromoZone(side, toR));
      if (canPro) {
        out.push({ from, to, promote: true, drop: 0, piece: p, captured: target });
        if (!mustPromote(side, pt, toR)) {
          out.push({ from, to, promote: false, drop: 0, piece: p, captured: target });
        }
      } else {
        out.push({ from, to, promote: false, drop: 0, piece: p, captured: target });
      }
      return target === 0; // continue sliding if empty
    }

    for (let sq = 0; sq < 81; sq++) {
      const p = board[sq];
      if (p === 0 || (p > 0) !== (sSign > 0)) continue;
      const pt = p > 0 ? p : -p;
      const r = (sq / 9) | 0;
      const c = sq % 9;

      if (pt === PAWN) {
        const nr = r + fwd;
        if (nr >= 0 && nr < 9) pushStep(sq, r, nr * 9 + c, p, pt);
      } else if (pt === LANCE) {
        let nr = r + fwd;
        while (nr >= 0 && nr < 9) {
          if (!pushStep(sq, r, nr * 9 + c, p, pt)) break;
          nr += fwd;
        }
      } else if (pt === KNIGHT) {
        const nr = r + 2 * fwd;
        if (nr >= 0 && nr < 9) {
          if (c > 0) pushStep(sq, r, nr * 9 + c - 1, p, pt);
          if (c < 8) pushStep(sq, r, nr * 9 + c + 1, p, pt);
        }
      } else if (pt === SILVER) {
        for (let i = 0; i < 5; i++) {
          const nr = r + SILVER_DIRS[i][0] * sSign;
          const nc = c + SILVER_DIRS[i][1] * sSign;
          if (nr >= 0 && nr < 9 && nc >= 0 && nc < 9) pushStep(sq, r, nr * 9 + nc, p, pt);
        }
      } else if (pt === GOLD || pt === PRO_PAWN || pt === PRO_LANCE || pt === PRO_KNIGHT || pt === PRO_SILVER) {
        for (let i = 0; i < 6; i++) {
          const nr = r + GOLD_DIRS[i][0] * sSign;
          const nc = c + GOLD_DIRS[i][1] * sSign;
          if (nr >= 0 && nr < 9 && nc >= 0 && nc < 9) pushStep(sq, r, nr * 9 + nc, p, pt);
        }
      } else if (pt === KING) {
        for (let i = 0; i < 8; i++) {
          const nr = r + KING_DIRS[i][0];
          const nc = c + KING_DIRS[i][1];
          if (nr >= 0 && nr < 9 && nc >= 0 && nc < 9) pushStep(sq, r, nr * 9 + nc, p, pt);
        }
      } else if (pt === BISHOP || pt === HORSE) {
        for (let i = 0; i < 4; i++) {
          const dr = DIAG_DIRS[i][0], dc = DIAG_DIRS[i][1];
          let nr = r + dr, nc = c + dc;
          while (nr >= 0 && nr < 9 && nc >= 0 && nc < 9) {
            if (!pushStep(sq, r, nr * 9 + nc, p, pt)) break;
            nr += dr; nc += dc;
          }
        }
        if (pt === HORSE) {
          for (let i = 0; i < 4; i++) {
            const nr = r + ORTHO_DIRS[i][0], nc = c + ORTHO_DIRS[i][1];
            if (nr >= 0 && nr < 9 && nc >= 0 && nc < 9) pushStep(sq, r, nr * 9 + nc, p, pt);
          }
        }
      } else if (pt === ROOK || pt === DRAGON) {
        for (let i = 0; i < 4; i++) {
          const dr = ORTHO_DIRS[i][0], dc = ORTHO_DIRS[i][1];
          let nr = r + dr, nc = c + dc;
          while (nr >= 0 && nr < 9 && nc >= 0 && nc < 9) {
            if (!pushStep(sq, r, nr * 9 + nc, p, pt)) break;
            nr += dr; nc += dc;
          }
        }
        if (pt === DRAGON) {
          for (let i = 0; i < 4; i++) {
            const nr = r + DIAG_DIRS[i][0], nc = c + DIAG_DIRS[i][1];
            if (nr >= 0 && nr < 9 && nc >= 0 && nc < 9) pushStep(sq, r, nr * 9 + nc, p, pt);
          }
        }
      }
    }
  }

  // Test if a board move leaves own king safe (temporarily mutates board and restores)
  function isMoveKingSafe(board, side, m) {
    const sSign = side === 'b' ? 1 : -1;
    if (m.drop) {
      board[m.to] = sSign * m.drop;
      const safe = !isInCheck(board, side);
      board[m.to] = EMPTY;
      return safe;
    }
    const origFrom = board[m.from];
    const origTo = board[m.to];
    const placed = m.promote ? (sSign * promoteType(pieceType(origFrom))) : origFrom;
    board[m.from] = EMPTY;
    board[m.to] = placed;
    const safe = !isInCheck(board, side);
    board[m.from] = origFrom;
    board[m.to] = origTo;
    return safe;
  }

  // Check if opponent has ANY legal response after a pawn drop directly in front of opponent's king (Uchifuzume test)
  function isUchifuzume(board, hands, side, dropSq) {
    const opp = otherSide(side);
    const sSign = side === 'b' ? 1 : -1;
    const oppKingSq = findKing(board, opp);
    if (oppKingSq < 0) return false;
    const fwd = sSign === 1 ? -1 : 1;
    // Pawn only checks opponent king if dropSq is directly in front of oppKingSq (from mover's perspective, i.e., dropSq + fwd*9 === oppKingSq)
    const oppR = (oppKingSq / 9) | 0;
    const oppC = oppKingSq % 9;
    const dropR = (dropSq / 9) | 0;
    const dropC = dropSq % 9;
    if (dropC !== oppC || dropR + fwd !== oppR) return false;

    // Place pawn temporarily and test if opponent has any legal reply (either king move or capturing the dropped pawn).
    // Note: dropping a piece cannot interpose an adjacent pawn check! So only opponent's board moves need to be checked!
    board[dropSq] = sSign * PAWN;
    let oppHasLegal = false;

    // 1. Can opponent king escape to any adjacent square?
    for (let i = 0; i < 8; i++) {
      const nr = oppR + KING_DIRS[i][0];
      const nc = oppC + KING_DIRS[i][1];
      if (nr < 0 || nr > 8 || nc < 0 || nc > 8) continue;
      const nsq = nr * 9 + nc;
      const target = board[nsq];
      if (target !== 0 && (target > 0) === (sSign < 0)) continue; // own piece of opp
      const origK = board[oppKingSq];
      board[oppKingSq] = EMPTY;
      board[nsq] = origK;
      const safe = !isSquareAttacked(board, nsq, side);
      board[oppKingSq] = origK;
      board[nsq] = target;
      if (safe) { oppHasLegal = true; break; }
    }

    // 2. If king cannot escape, can any non-king opponent piece capture the dropped pawn at dropSq without exposing opp king?
    if (!oppHasLegal) {
      const oppPseudo = [];
      generatePseudoBoardMoves(board, opp, oppPseudo);
      for (let i = 0; i < oppPseudo.length; i++) {
        const rm = oppPseudo[i];
        if (rm.to !== dropSq) continue;
        if (isMoveKingSafe(board, opp, rm)) {
          oppHasLegal = true;
          break;
        }
      }
    }

    board[dropSq] = EMPTY;
    return !oppHasLegal;
  }

  function generateLegalMoves(state, opts = null) {
    const board = state.board;
    const hands = state.hands;
    const side = state.turn;
    const sSign = side === 'b' ? 1 : -1;
    const legal = [];

    // 1. Board moves
    const pseudo = [];
    generatePseudoBoardMoves(board, side, pseudo);
    for (let i = 0; i < pseudo.length; i++) {
      const m = pseudo[i];
      if (isMoveKingSafe(board, side, m)) {
        legal.push(m);
      }
    }

    // 2. Drop moves
    const myHand = hands[side];
    if (!opts || !opts.noDrops) {
      // Precompute Nifu files if we hold a pawn
      let pawnFiles = null;
      if (myHand[PAWN] > 0) {
        pawnFiles = new Uint8Array(9);
        for (let c = 0; c < 9; c++) {
          if (hasPawnOnFile(board, side, c)) pawnFiles[c] = 1;
        }
      }

      for (let idx = 0; idx < HAND_TYPES.length; idx++) {
        const pt = HAND_TYPES[idx];
        if (myHand[pt] <= 0) continue;
        for (let sq = 0; sq < 81; sq++) {
          if (board[sq] !== EMPTY) continue;
          const r = (sq / 9) | 0;
          const c = sq % 9;
          if (isDeadDropSquare(side, pt, r)) continue;
          if (pt === PAWN && pawnFiles[c]) continue; // Nifu!
          const m = { from: -1, to: sq, promote: false, drop: pt, piece: sSign * pt, captured: 0 };
          if (!isMoveKingSafe(board, side, m)) continue;
          if (pt === PAWN && isUchifuzume(board, hands, side, sq)) continue; // Uchifuzume!
          legal.push(m);
        }
      }
    }

    return legal;
  }

  function cloneState(state) {
    return {
      board: new Int8Array(state.board),
      hands: {
        b: new Int8Array(state.hands.b),
        w: new Int8Array(state.hands.w)
      },
      turn: state.turn,
      moveNumber: state.moveNumber,
      hash: state.hash,
      winner: state.winner,
      reason: state.reason,
      lastMove: state.lastMove ? { ...state.lastMove } : null,
      history: state.history.map(h => ({ ...h })),
      posCounts: new Map(state.posCounts)
    };
  }

  function createEmptyState(turn = 'b') {
    const board = new Int8Array(81);
    const hands = { b: new Int8Array(8), w: new Int8Array(8) };
    const key = positionKey(board, hands, turn);
    const posCounts = new Map([[key, 1]]);
    return {
      board,
      hands,
      turn,
      moveNumber: 1,
      hash: computeHash(board, hands, turn),
      winner: null,
      reason: null,
      lastMove: null,
      history: [{ posKey: key, mover: null, inCheck: false, usi: null }],
      posCounts
    };
  }

  function fromSfen(sfen) {
    if (typeof sfen !== 'string') throw Error('Invalid SFEN');
    const trimmed = sfen.trim().replace(/^sfen\s+/i, '');
    const parts = trimmed.split(/\s+/);
    if (parts.length < 3) throw Error('Invalid SFEN format');
    const [boardStr, turnStr, handStr, moveStr] = parts;
    if (turnStr !== 'b' && turnStr !== 'w') throw Error('Invalid turn in SFEN');

    const rows = boardStr.split('/');
    if (rows.length !== 9) throw Error('SFEN must have 9 ranks');

    const board = new Int8Array(81);
    for (let r = 0; r < 9; r++) {
      const row = rows[r];
      let c = 0;
      let promoted = false;
      for (let i = 0; i < row.length; i++) {
        const ch = row[i];
        if (ch === '+') {
          if (promoted) throw Error('Double + in SFEN');
          promoted = true;
          continue;
        }
        if (ch >= '1' && ch <= '9') {
          if (promoted) throw Error('Dangling + before digit in SFEN');
          c += Number(ch);
          continue;
        }
        const upper = ch.toUpperCase();
        const bt = CHAR_TO_TYPE[upper];
        if (!bt) throw Error('Unknown piece in SFEN: ' + ch);
        if (promoted && !canPromoteType(bt)) throw Error('Cannot promote ' + ch);
        const pt = promoted ? (bt | PROMOTED_FLAG) : bt;
        const sign = (ch === upper) ? 1 : -1;
        if (c >= 9) throw Error('Rank overflow in SFEN');
        board[r * 9 + c] = sign * pt;
        c++;
        promoted = false;
      }
      if (promoted || c !== 9) throw Error('Rank width mismatch in SFEN');
    }

    const hands = { b: new Int8Array(8), w: new Int8Array(8) };
    if (handStr !== '-') {
      let num = 0;
      for (let i = 0; i < handStr.length; i++) {
        const ch = handStr[i];
        if (ch >= '0' && ch <= '9') {
          num = num * 10 + Number(ch);
          if (num > 18) throw Error('Hand count overflow');
        } else {
          const upper = ch.toUpperCase();
          const bt = CHAR_TO_TYPE[upper];
          if (!bt || bt === KING) throw Error('Invalid hand piece: ' + ch);
          const count = num === 0 ? 1 : num;
          const side = (ch === upper) ? 'b' : 'w';
          hands[side][bt] += count;
          num = 0;
        }
      }
      if (num !== 0) throw Error('Trailing number in SFEN hands');
    }

    const moveNumber = moveStr ? Math.max(1, parseInt(moveStr, 10) || 1) : 1;
    const key = positionKey(board, hands, turnStr);
    const state = {
      board,
      hands,
      turn: turnStr,
      moveNumber,
      hash: computeHash(board, hands, turnStr),
      winner: null,
      reason: null,
      lastMove: null,
      history: [{ posKey: key, mover: null, inCheck: isInCheck(board, turnStr), usi: null }],
      posCounts: new Map([[key, 1]])
    };

    // Check immediate terminal status (no legal moves)
    const moves = generateLegalMoves(state);
    if (moves.length === 0) {
      state.winner = otherSide(turnStr);
      state.reason = isInCheck(board, turnStr) ? 'checkmate' : 'stalemate';
    }
    return state;
  }

  function createInitialState() {
    return fromSfen(INITIAL_SFEN);
  }

  // Validate a custom endgame/tsume setup
  function validateSetup(board, hands, turn) {
    let bKing = 0, wKing = 0;
    const counts = new Int32Array(9);
    for (let sq = 0; sq < 81; sq++) {
      const p = board[sq];
      if (p === 0) continue;
      const pt = p > 0 ? p : -p;
      const bt = baseType(pt);
      counts[bt]++;
      const side = p > 0 ? 'b' : 'w';
      const r = (sq / 9) | 0;
      if (pt === KING) {
        if (side === 'b') bKing++; else wKing++;
      } else if (!isPromoted(pt) && isDeadDropSquare(side, bt, r)) {
        return { ok: false, error: 'deadSquare' };
      }
    }
    if (bKing !== 1 || wKing !== 1) return { ok: false, error: 'needTwoKings' };

    for (let pt = 1; pt <= 7; pt++) {
      counts[pt] += hands.b[pt] + hands.w[pt];
      if (counts[pt] > MAX_PIECE_COUNTS[pt]) return { ok: false, error: 'tooManyPieces' };
    }

    // Check Nifu on both sides
    for (const side of ['b', 'w']) {
      const target = side === 'b' ? PAWN : -PAWN;
      for (let c = 0; c < 9; c++) {
        let cnt = 0;
        for (let r = 0; r < 9; r++) {
          if (board[r * 9 + c] === target) cnt++;
        }
        if (cnt > 1) return { ok: false, error: 'nifu' };
      }
    }

    // Non-moving side cannot already be in check
    if (isInCheck(board, otherSide(turn))) {
      return { ok: false, error: 'opponentInCheck' };
    }

    return { ok: true, error: null };
  }

  // Check Nyugyoku (27-point CSA / JSA Impasse Declaration rule)
  function canDeclareImpasse(state) {
    if (state.winner) return false;
    const side = state.turn;
    if (isInCheck(state.board, side)) return false;
    const ksq = findKing(state.board, side);
    if (ksq < 0) return false;
    const kr = (ksq / 9) | 0;
    if (!inPromoZone(side, kr)) return false;

    const sSign = side === 'b' ? 1 : -1;
    let inZoneCount = 0;
    let points = 0;
    for (let sq = 0; sq < 81; sq++) {
      const p = state.board[sq];
      if (p === 0 || (p > 0) !== (sSign > 0)) continue;
      const pt = p > 0 ? p : -p;
      if (pt === KING) continue;
      const r = (sq / 9) | 0;
      if (inPromoZone(side, r)) {
        inZoneCount++;
        const bt = baseType(pt);
        points += (bt === ROOK || bt === BISHOP) ? 5 : 1;
      }
    }
    if (inZoneCount < 10) return false;

    const myHand = state.hands[side];
    for (let pt = 1; pt <= 7; pt++) {
      points += myHand[pt] * ((pt === ROOK || pt === BISHOP) ? 5 : 1);
    }
    const threshold = side === 'b' ? 28 : 27;
    return points >= threshold;
  }

  function declareImpasse(state) {
    if (!canDeclareImpasse(state)) return null;
    const next = cloneState(state);
    next.winner = state.turn;
    next.reason = 'impasse_win';
    return next;
  }

  function sameMove(a, b) {
    if (!a || !b) return false;
    return a.from === b.from && a.to === b.to && !!a.promote === !!b.promote && (a.drop || 0) === (b.drop || 0);
  }

  function applyMove(state, move, opts = null) {
    if (state.winner) return null;
    let matched = move;
    if (!opts || !opts.trusted) {
      const legal = generateLegalMoves(state);
      matched = legal.find(m => sameMove(m, move));
      if (!matched) return null;
    }

    const next = cloneState(state);
    const side = state.turn;
    const sSign = side === 'b' ? 1 : -1;
    const opp = otherSide(side);

    if (matched.drop) {
      next.hands[side][matched.drop]--;
      next.board[matched.to] = sSign * matched.drop;
    } else {
      const movingPiece = next.board[matched.from];
      const captured = next.board[matched.to];
      next.board[matched.from] = EMPTY;
      const placed = matched.promote ? (sSign * promoteType(pieceType(movingPiece))) : movingPiece;
      next.board[matched.to] = placed;
      if (captured !== EMPTY) {
        const capBase = baseType(pieceType(captured));
        if (capBase >= 1 && capBase <= 7) {
          next.hands[side][capBase]++;
        }
      }
    }

    next.turn = opp;
    next.moveNumber = state.moveNumber + 1;
    next.hash = computeHash(next.board, next.hands, next.turn);
    next.lastMove = { ...matched };

    const oppInCheck = isInCheck(next.board, opp);
    const key = positionKey(next.board, next.hands, next.turn);
    const count = (next.posCounts.get(key) || 0) + 1;
    next.posCounts.set(key, count);
    next.history.push({ posKey: key, mover: side, inCheck: oppInCheck, usi: moveToUsi(matched) });

    // 1. Check no legal moves -> Checkmate / Stalemate
    const oppMoves = generateLegalMoves(next);
    if (oppMoves.length === 0) {
      next.winner = side;
      next.reason = oppInCheck ? 'checkmate' : 'stalemate';
      return next;
    }

    // 2. Check Sennichite (4-fold repetition) & Perpetual Check (連続王手の千日手)
    if (count >= 4) {
      // Find first occurrence of `key` in history
      let firstIdx = 0;
      for (let i = 0; i < next.history.length - 1; i++) {
        if (next.history[i].posKey === key) { firstIdx = i; break; }
      }
      let senteAlwaysChecks = true;
      let goteAlwaysChecks = true;
      let senteMoved = false;
      let goteMoved = false;
      for (let i = firstIdx + 1; i < next.history.length; i++) {
        const h = next.history[i];
        if (h.mover === 'b') {
          senteMoved = true;
          if (!h.inCheck) senteAlwaysChecks = false;
        } else if (h.mover === 'w') {
          goteMoved = true;
          if (!h.inCheck) goteAlwaysChecks = false;
        }
      }
      if (senteMoved && senteAlwaysChecks && !goteAlwaysChecks) {
        next.winner = 'w';
        next.reason = 'perpetual_check';
      } else if (goteMoved && goteAlwaysChecks && !senteAlwaysChecks) {
        next.winner = 'b';
        next.reason = 'perpetual_check';
      } else {
        next.winner = 'draw';
        next.reason = 'sennichite';
      }
      return next;
    }

    // 3. Max move limit (500 moves -> Jishogi draw)
    if (next.moveNumber > 500) {
      next.winner = 'draw';
      next.reason = 'jishogi';
      return next;
    }

    return next;
  }

  function usiToMove(state, usi) {
    if (typeof usi !== 'string') return null;
    const s = usi.trim();
    const legal = generateLegalMoves(state);
    for (let i = 0; i < legal.length; i++) {
      if (moveToUsi(legal[i]) === s) return legal[i];
    }
    return null;
  }

  // Format move in traditional Japanese KIF-style short notation: ▲7六歩, △3四歩, ▲同　歩, ▲2二角成, △5五銀打
  function moveToKif(stateBefore, move, prevToSq = -1) {
    if (!move) return '';
    const side = stateBefore.turn;
    const mark = side === 'b' ? '▲' : '△';
    const { file, r } = sqToFileRank(move.to);
    const dest = (prevToSq === move.to) ? '同　' : (String(file) + RANK_KANJI[r]);
    if (move.drop) {
      return mark + dest + KANJI_ONE[move.drop] + '打';
    }
    const pt = pieceType(move.piece);
    const pName = (pt === KING && side === 'w') ? KANJI_GOTE_KING : KANJI_ONE[pt];
    let suffix = '';
    if (move.promote) {
      suffix = '成';
    } else if (canPromoteType(pt)) {
      const fromR = (move.from / 9) | 0;
      if (inPromoZone(side, fromR) || inPromoZone(side, r)) {
        suffix = '不成';
      }
    }
    return mark + dest + pName + suffix;
  }

  // International algebraic notation (e.g. P-7f, Bx2b+, S*5e)
  function moveToIntl(stateBefore, move) {
    if (!move) return '';
    const mark = stateBefore.turn === 'b' ? '☗' : '☖';
    const toStr = sqToUsi(move.to);
    if (move.drop) {
      return mark + TYPE_TO_CHAR[move.drop] + '*' + toStr;
    }
    const pt = pieceType(move.piece);
    const sep = move.captured ? 'x' : '-';
    const pro = move.promote ? '+' : '';
    return mark + TYPE_TO_CHAR[pt] + sep + toStr + pro;
  }

  // Format move in CSA notation (+7776FU, -0055GI)
  function moveToCsa(stateBefore, move) {
    if (!move) return '';
    const sign = stateBefore.turn === 'b' ? '+' : '-';
    const toFR = sqToFileRank(move.to);
    const toCode = String(toFR.file) + String(toFR.rank);
    if (move.drop) {
      return sign + '00' + toCode + CSA_CODE[move.drop];
    }
    const fromFR = sqToFileRank(move.from);
    const fromCode = String(fromFR.file) + String(fromFR.rank);
    const pt = move.promote ? promoteType(pieceType(move.piece)) : pieceType(move.piece);
    return sign + fromCode + toCode + CSA_CODE[pt];
  }

  // Export full KIF text from initial SFEN + move list
  function exportKif(initialSfen, moves) {
    const lines = [
      '#KIF version=2.0 encoding=UTF-8',
      '手合割：平手',
      '先手：Sente',
      '後手：Gote'
    ];
    if (initialSfen && initialSfen !== INITIAL_SFEN) {
      lines.push('*SFEN ' + initialSfen);
    }
    lines.push('手数----指手---------消費時間--');
    let st = fromSfen(initialSfen || INITIAL_SFEN);
    let prevTo = -1;
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      const { file: tf, r: tr } = sqToFileRank(m.to);
      const dest = (prevTo === m.to) ? '同　' : (FILE_FULLWIDTH[9 - tf] + RANK_KANJI[tr]);
      let body;
      if (m.drop) {
        body = dest + KANJI_ONE[m.drop] + '打';
      } else {
        const pt = pieceType(m.piece);
        const fromFR = sqToFileRank(m.from);
        const pName = KANJI_ONE[pt];
        const pro = m.promote ? '成' : '';
        body = dest + pName + pro + '(' + fromFR.file + fromFR.rank + ')';
      }
      lines.push(String(i + 1).padStart(4, ' ') + ' ' + body);
      prevTo = m.to;
      st = applyMove(st, m, { trusted: true });
      if (!st) break;
    }
    return lines.join('\n');
  }

  function exportCsa(initialSfen, moves) {
    const lines = ['V2.2', 'N+Sente', 'N-Gote'];
    if (initialSfen && initialSfen !== INITIAL_SFEN) {
      lines.push("'SFEN " + initialSfen);
    } else {
      lines.push('PI');
      lines.push('+');
    }
    let st = fromSfen(initialSfen || INITIAL_SFEN);
    for (let i = 0; i < moves.length; i++) {
      lines.push(moveToCsa(st, moves[i]));
      st = applyMove(st, moves[i], { trusted: true });
      if (!st) break;
    }
    return lines.join('\n');
  }

  // Parse pasted SFEN, USI, KIF, or CSA text into { initialSfen, moves (USI array), finalState }
  function parseRecord(rawText) {
    if (typeof rawText !== 'string' || !rawText.trim()) return { ok: false, error: 'empty' };
    const text = rawText.trim();

    // 1. Check for SFEN (+ optional "moves ...")
    // If pasted text contains both a snapshot SFEN header and a full KIF/CSA move list (e.g. from #ioExportArea),
    // prefer parsing the full KIF/CSA move list instead of returning a 0-move snapshot.
    const hasKifMoves = /(?:[▲△☗☖]|\b\d+\s+)(?:同[\s　]*|[1-9１-９][一二三四五六七八九1-9])(?:成香|成桂|成銀|[歩香桂銀金角飛玉王と杏圭全馬龍竜])/.test(text);
    const hasCsaMoves = /^[+-]\d{4}[A-Z]{2}$/m.test(text);
    const sfenMatch = text.match(/(?:sfen\s+)?([1-9plnsgbrkPLNSGBRK+\/]+(?:\s+[bw]\s+(?:-|[0-9plnsgbrkPLNSGBRK]+)(?:\s+\d+)?))(?:\s+moves\s+([0-9a-iPLNSGBR*+\s]+))?/);
    if (sfenMatch && sfenMatch[1].split('/').length === 9 && (sfenMatch[2] || (!hasKifMoves && !hasCsaMoves))) {
      try {
        const initialSfen = sfenMatch[1].trim().split(/\s+/).length === 3
          ? sfenMatch[1].trim() + ' 1'
          : sfenMatch[1].trim();
        let st = fromSfen(initialSfen);
        const moves = [];
        if (sfenMatch[2]) {
          const toks = sfenMatch[2].trim().split(/\s+/);
          for (const tok of toks) {
            const m = usiToMove(st, tok);
            if (!m) return { ok: false, error: 'illegalMove', token: tok };
            moves.push(m);
            st = applyMove(st, m, { trusted: true });
          }
        }
        return { ok: true, initialSfen, moves, finalState: st };
      } catch { /* fall through to KIF/CSA/USI */ }
    }

    // 2. Check for embedded *SFEN or 'SFEN line in KIF/CSA
    let initialSfen = INITIAL_SFEN;
    const embeddedSfen = text.match(/^[*']SFEN\s+(.+)$/m);
    if (embeddedSfen) {
      try {
        fromSfen(embeddedSfen[1].trim());
        initialSfen = embeddedSfen[1].trim();
      } catch {}
    }

    // 3. Check for CSA format (+7776FU / -3334FU / +0055GI)
    const csaTokens = text.match(/^[+-]\d{4}[A-Z]{2}$/gm);
    if (csaTokens && csaTokens.length > 0) {
      let st = fromSfen(initialSfen);
      const moves = [];
      for (const tok of csaTokens) {
        const ff = Number(tok[1]), fr = Number(tok[2]);
        const tf = Number(tok[3]), tr = Number(tok[4]);
        const pt = CSA_TO_TYPE[tok.slice(5, 7)];
        const toSq = fileRankToSq(tf, tr);
        if (!pt || toSq < 0) return { ok: false, error: 'illegalMove', token: tok };
        const legal = generateLegalMoves(st);
        let found = null;
        if (ff === 0 && fr === 0) {
          found = legal.find(m => m.drop === pt && m.to === toSq);
        } else {
          const fromSq = fileRankToSq(ff, fr);
          found = legal.find(m => {
            if (m.drop || m.from !== fromSq || m.to !== toSq) return false;
            const resPt = m.promote ? promoteType(pieceType(m.piece)) : pieceType(m.piece);
            return resPt === pt;
          });
        }
        if (!found) return { ok: false, error: 'illegalMove', token: tok };
        moves.push(found);
        st = applyMove(st, found, { trusted: true });
      }
      return { ok: true, initialSfen, moves, finalState: st };
    }

    // 4. Check for USI move sequence (e.g. "position startpos moves 7g7f 3c3d" or "7g7f 3c3d")
    const usiStripped = text.replace(/^position\s+startpos\s+moves\s+/i, '').trim();
    const usiTokens = usiStripped.split(/[\s,]+/).filter(Boolean);
    if (usiTokens.length > 0 && usiTokens.every(t => /^([1-9][a-i][1-9][a-i]\+?|[PLNSGBR]\*[1-9][a-i])$/.test(t))) {
      let st = fromSfen(initialSfen);
      const moves = [];
      for (const tok of usiTokens) {
        const m = usiToMove(st, tok);
        if (!m) return { ok: false, error: 'illegalMove', token: tok };
        moves.push(m);
        st = applyMove(st, m, { trusted: true });
      }
      return { ok: true, initialSfen, moves, finalState: st };
    }

    // 5. KIF parser (supports standard KIF "1 ７六歩(77)" and compact "▲7六歩 △3四歩")
    const fwToNum = s => s.replace(/[１-９]/g, ch => String(ch.charCodeAt(0) - 0xFF10));
    const kanjiToRank = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9 };
    const kanjiToPt = {
      '歩': PAWN, '兵': PAWN, '香': LANCE, '桂': KNIGHT, '銀': SILVER, '金': GOLD,
      '角': BISHOP, '飛': ROOK, '玉': KING, '王': KING,
      'と': PRO_PAWN, '杏': PRO_LANCE, '成香': PRO_LANCE, '圭': PRO_KNIGHT, '成桂': PRO_KNIGHT,
      '全': PRO_SILVER, '成銀': PRO_SILVER, '馬': HORSE, '龍': DRAGON, '竜': DRAGON
    };

    let st = fromSfen(initialSfen);
    const moves = [];
    let prevTo = -1;
    const kifRegex = /(?:[▲△☗☖]|\b\d+\s+)(同[\s　]*|[1-9１-９][一二三四五六七八九1-9])(成香|成桂|成銀|[歩香桂銀金角飛玉王と杏圭全馬龍竜])(打|不成|成)?(?:\(([1-9])([1-9])\))?/g;
    let match;
    while ((match = kifRegex.exec(text)) !== null) {
      const destRaw = fwToNum(match[1].trim());
      const pieceRaw = match[2];
      const modRaw = match[3] || '';
      const fromF = match[4] ? Number(match[4]) : 0;
      const fromR = match[5] ? Number(match[5]) : 0;

      let toSq = -1;
      if (destRaw.startsWith('同')) {
        toSq = prevTo;
      } else {
        const tf = Number(destRaw[0]);
        const tr = kanjiToRank[destRaw[1]] || Number(destRaw[1]);
        toSq = fileRankToSq(tf, tr);
      }
      const pt = kanjiToPt[pieceRaw];
      if (toSq < 0 || !pt) return { ok: false, error: 'illegalMove', token: match[0] };

      const legal = generateLegalMoves(st);
      let found = null;
      if (modRaw === '打') {
        found = legal.find(m => m.drop === baseType(pt) && m.to === toSq);
      } else if (fromF && fromR) {
        const fromSq = fileRankToSq(fromF, fromR);
        const wantPro = modRaw === '成';
        found = legal.find(m => !m.drop && m.from === fromSq && m.to === toSq && m.promote === wantPro);
      } else {
        const wantPro = modRaw === '成';
        const wantUnpro = modRaw === '不成';
        const cands = legal.filter(m => {
          if (m.to !== toSq) return false;
          if (m.drop) return !wantPro && !wantUnpro && m.drop === pt;
          if (pieceType(m.piece) !== pt) return false;
          if (wantPro) return m.promote;
          if (wantUnpro) return !m.promote;
          return !m.promote;
        });
        found = cands[0] || null;
      }
      if (!found) return { ok: false, error: 'illegalMove', token: match[0] };
      moves.push(found);
      prevTo = toSq;
      st = applyMove(st, found, { trusted: true });
    }

    if (moves.length > 0) {
      return { ok: true, initialSfen, moves, finalState: st };
    }
    return { ok: false, error: 'unrecognized' };
  }

  // Rotate board 180 degrees and swap colors (exact Shogi symmetry for property testing)
  function rotate180(state) {
    const board = new Int8Array(81);
    for (let sq = 0; sq < 81; sq++) {
      board[80 - sq] = -state.board[sq];
    }
    const hands = {
      b: new Int8Array(state.hands.w),
      w: new Int8Array(state.hands.b)
    };
    const turn = otherSide(state.turn);
    const key = positionKey(board, hands, turn);
    return {
      board,
      hands,
      turn,
      moveNumber: state.moveNumber,
      hash: computeHash(board, hands, turn),
      winner: state.winner === 'b' ? 'w' : (state.winner === 'w' ? 'b' : state.winner),
      reason: state.reason,
      lastMove: null,
      history: [{ posKey: key, mover: null, inCheck: isInCheck(board, turn), usi: null }],
      posCounts: new Map([[key, 1]])
    };
  }

  return {
    ROWS, COLS, BOARD_SIZE,
    EMPTY, PAWN, LANCE, KNIGHT, SILVER, GOLD, BISHOP, ROOK, KING,
    PROMOTED_FLAG, PRO_PAWN, PRO_LANCE, PRO_KNIGHT, PRO_SILVER, HORSE, DRAGON,
    HAND_TYPES, MAX_PIECE_COUNTS, INITIAL_SFEN,
    TYPE_TO_CHAR, CHAR_TO_TYPE, KANJI_ONE, KANJI_GOTE_KING, KANJI_FULL, INTL_LABEL,
    RANK_KANJI, FILE_FULLWIDTH, CSA_CODE,
    sideSign, otherSide, pieceSide, pieceType, isPromoted, baseType, canPromoteType, promoteType,
    inPromoZone, mustPromote, isDeadDropSquare,
    sqToFileRank, fileRankToSq, sqToUsi, usiToSq, moveToUsi, usiToMove,
    positionKey, toSfen, fromSfen, createInitialState, createEmptyState, cloneState,
    findKing, isSquareAttacked, isInCheck, hasPawnOnFile, isUchifuzume,
    generateLegalMoves, applyMove, sameMove, validateSetup,
    canDeclareImpasse, declareImpasse,
    moveToKif, moveToIntl, moveToCsa, exportKif, exportCsa, parseRecord,
    computeHash, rotate180
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ShogiEngine;
}

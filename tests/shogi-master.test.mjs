// Shogi Master Integration Test: verifies L1-L5 LiteAI delegation, L6 YaneuraOu NNUE WASM search,
// MultiPV Evaluate, opponentLevel win-rate monotonicity, and Mate-in-1 detection.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const E = require('../engine.js');
const AI = require('../ai.js');

test('Shogi Master: L1-L5 LiteAI, L6 YaneuraOu NNUE WASM & MultiPV Evaluate', async () => {
  assert.equal(AI.isMaster, true);
  const s0 = E.createInitialState();

  // 1. L3 uses LiteAI (instant)
  const m3 = await AI.chooseMoveAsync(s0, 3);
  assert.ok(m3 && E.applyMove(s0, m3), 'L3 LiteAI must return legal move');

  // 2. L6 runs single-threaded YaneuraOu NNUE WASM
  const m6 = await AI.chooseMoveAsync(s0, 6);
  assert.ok(m6 && E.applyMove(s0, m6), 'L6 YaneuraOu WASM must return legal move');

  // 3. Evaluate uses YaneuraOu MultiPV WASM and honors opponentLevel
  const ev6 = await AI.evaluatePositionAsync(s0, { profile: 'fast', opponentLevel: 6 });
  assert.ok(ev6.depth >= 6, `Expected WASM depth >= 6, got ${ev6.depth}`);
  assert.ok(ev6.topMoves.length >= 1, 'Expected at least 1 PV line');
  assert.ok(ev6.winPct >= 35 && ev6.winPct <= 65, `Opening winPct should be near 50%, got ${ev6.winPct}`);

  const ev1 = await AI.evaluatePositionAsync(s0, { profile: 'fast', opponentLevel: 1 });
  assert.ok(ev1.winPct > ev6.winPct, `vs Lv.1 winPct (${ev1.winPct}) must exceed vs Lv.6 (${ev6.winPct})`);

  // 4. Mate-in-1 Tsume-Shogi check
  const mateSt = E.fromSfen('4k4/9/4P4/9/9/9/9/9/4K4 b G 1');
  const mm = await AI.chooseMoveAsync(mateSt, 6);
  assert.equal(E.applyMove(mateSt, mm).reason, 'checkmate');

  // 5. P2P assistCap <= 5 honors LiteAI cap instead of running full NNUE
  const evCap1 = await AI.evaluatePositionAsync(s0, { assistCap: 1, maxDepth: 2, opponentLevel: 6 });
  assert.ok(evCap1.depth <= 3, `assistCap 1 should use LiteAI shallow depth, got ${evCap1.depth}`);

  // 6. Move history passed to YaneuraOu returns legal move
  const m76 = E.usiToMove(s0, '7g7f');
  const s1 = E.applyMove(s0, m76);
  const mHist = await AI.chooseMoveAsync(s1, 6, { initialSfen: E.INITIAL_SFEN, movesUsi: ['7g7f'] });
  assert.ok(mHist && E.applyMove(s1, mHist), 'L6 with move history must return legal move');

  // 7. parseRecord prefers full KIF moves when combined with a snapshot SFEN header (as in #ioExportArea)
  const m34 = E.usiToMove(s1, '3c3d');
  const s2 = E.applyMove(s1, m34);
  const combined = E.toSfen(s2) + '\n\n' + E.exportKif(E.INITIAL_SFEN, [m76, m34]);
  const parsed = E.parseRecord(combined);
  assert.equal(parsed.ok, true, 'combined SFEN+KIF should parse');
  assert.equal(parsed.moves.length, 2, `expected 2 KIF moves, got ${parsed.moves.length}`);
});

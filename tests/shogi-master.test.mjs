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
});

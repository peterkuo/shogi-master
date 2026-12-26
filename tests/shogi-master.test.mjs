// Shogi Master Integration Test: verifies L1-L5 LiteAI delegation, L6 YaneuraOu NNUE WASM search,
// MultiPV Evaluate, opponentLevel win-rate monotonicity, and Mate-in-1 detection.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const E = require('../engine.js');
const AI = require('../ai.js');
const C = require('../classics.js');
const { messages } = require('../locales.js');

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

test('R106 (1): Guess mode anti-leak, 2-stage hint & pure accuracy controls exist', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const appJs = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(html, /id="studyHintBtn"[^>]*hidden[^>]*data-text="studyHint"/);
  assert.match(html, /id="studyGuessStats"[^>]*hidden/);
  assert.match(appJs, /evalPausedByGuess/);
  assert.match(appJs, /guessHintStage/);
  assert.match(appJs, /guessPureHits/);
  assert.match(appJs, /guessHintCount/);
  assert.match(appJs, /exitGuessMode/);
  assert.match(appJs, /is-hint-source/);
  assert.match(appJs, /url\(#hintArrow\)/);
});

test('R106 (2): Classics sequences are 100% legal, Tsume ends in checkmate, master excerpts are labeled', () => {
  assert.ok(C.GAMES.length >= 12);
  for (const g of C.GAMES) {
    let st = E.fromSfen(g.sfen);
    for (let i = 0; i < g.moves.length; i++) {
      const m = E.usiToMove(st, g.moves[i]);
      assert.ok(m, `${g.id} move #${i + 1} (${g.moves[i]}) must be legal`);
      st = E.applyMove(st, m);
      assert.ok(st, `${g.id} applyMove #${i + 1} must succeed`);
    }
    if (g.cat === 'tsume') {
      assert.equal(st.winner, 'b', `${g.id} Tsume-Shogi must end with Sente win`);
      assert.equal(st.reason, 'checkmate', `${g.id} Tsume-Shogi must end in checkmate`);
    } else if (g.cat === 'master') {
      assert.equal(g.excerpt, true, `${g.id} must be marked excerpt: true`);
      assert.match(g.title['zh-TW'], /精彩片段/, `${g.id} zh-TW title must mark 精彩片段`);
      assert.match(g.title.en, /Excerpt/i, `${g.id} en title must mark Excerpt`);
    }
  }
  const habu = C.GAMES.find(g => g.id === 'habu-52-silver');
  assert.ok(habu && habu.moves.at(-1) === '4b3b', 'habu-52-silver should end with sound 4b3b');
});

test('R106 (3) & (4): Traditional Shogi move numbering & honest 18-language engine specs (no Pure-JS/ELO exaggeration)', () => {
  const s0 = E.createInitialState();
  const m1 = E.usiToMove(s0, '7g7f');
  const s1 = E.applyMove(s0, m1);
  const m2 = E.usiToMove(s1, '3c3d');
  const kif = E.exportKif(E.INITIAL_SFEN, [m1, m2]);
  assert.match(kif, /^\s*1\s+７六歩\(77\)/m);
  assert.match(kif, /^\s*2\s+３四歩\(33\)/m);

  assert.equal(Object.keys(messages).length, 18);
  assert.match(messages['zh-TW'].studyStep, /手/);
  assert.match(messages['zh-CN'].studyStep, /手/);
  assert.match(messages.ja.studyStep, /手/);

  for (const [lang, pack] of Object.entries(messages)) {
    assert.ok(pack.studyHint?.trim(), `${lang} studyHint required`);
    assert.ok(pack.studyGuessStats?.trim(), `${lang} studyGuessStats required`);
    assert.ok(pack.studyStep?.trim(), `${lang} studyStep required`);
    assert.doesNotMatch(pack.helpLevels, /pure JS/i, `${lang} helpLevels must not have Pure JS leftover`);
    assert.doesNotMatch(pack.helpLevels, /\b\d{4}\s*ELO\b/i, `${lang} helpLevels must not exaggerate ELO`);
    assert.match(pack.helpLevels, /YaneuraOu|やねうら王/, `${lang} helpLevels must name YaneuraOu`);
    assert.match(pack.helpLevels, /NNUE/i, `${lang} helpLevels must mention NNUE`);
  }

  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.match(readme, /YaneuraOu NNUE/i);
  assert.match(readme, /USI_Hash=32 MB/);
  assert.doesNotMatch(readme, /\b\d{4}\s*ELO\b/i);
});

test('R106 (5): Default difficulty is beginner-friendly Lv.2 while preserving user choice', () => {
  const cfgJs = readFileSync(new URL('../config.js', import.meta.url), 'utf8');
  const appJs = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(cfgJs, /defaultLevel:\s*2\b/);
  assert.match(appJs, /defaultLevel:\s*2\b/);
  assert.match(appJs, /let level = CFG\.defaultLevel \|\| 2;/);
  assert.match(appJs, /Number\.isInteger\(Number\(d\.level\)\)/);
});

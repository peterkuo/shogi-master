'use strict';

// Shogi Master AI Adapter (GNU GPL-3.0-or-later)
// L1-L5 inherit calibrated lightweight JS engine (ShogiLiteAI) for instant zero-cold-start play;
// L6 (Grandmaster) and Evaluate run full-strength single-threaded YaneuraOu NNUE (SuishoPetite)
// inside a Blob Web Worker in browsers (works on HTTP/HTTPS AND file:// offline.html), or directly in Node.js.

const ShogiAI = (() => {
  const E = typeof ShogiEngine !== 'undefined' ? ShogiEngine : require('./engine.js');
  const LiteAI = typeof ShogiLiteAI !== 'undefined' ? ShogiLiteAI : require('./lite-ai.js');

  const LEVELS = {
    1: { engine: 'lite', ...LiteAI.LEVELS[1] },
    2: { engine: 'lite', ...LiteAI.LEVELS[2] },
    3: { engine: 'lite', ...LiteAI.LEVELS[3] },
    4: { engine: 'lite', ...LiteAI.LEVELS[4] },
    5: { engine: 'lite', ...LiteAI.LEVELS[5] },
    6: { engine: 'wasm', timeMs: 1200, nodes: 350000 }
  };

  const EVAL_PROFILES = {
    fast: { timeMs: 450, multiPv: 3 },
    deep: { timeMs: 1200, multiPv: 3 },
    ultra: { timeMs: 2800, multiPv: 3 }
  };

  function scoreToWinPct(cp, opponentLevel = 6, selfLevel = 6, mate = null) {
    if (mate !== null) return mate > 0 ? 99 : 1;
    return LiteAI.scoreToWinPct(cp, opponentLevel, selfLevel);
  }

  function parseUsiInfo(rawLine) {
    const idx = rawLine.indexOf('info ');
    if (idx < 0) return null;
    const line = rawLine.slice(idx);
    if (!line.includes(' pv ')) return null;
    const depthM = /\bdepth (\d+)/.exec(line);
    const mpvM = /\bmultipv (\d+)/.exec(line);
    const cpM = /\bscore cp (-?\d+)/.exec(line);
    const mateM = /\bscore mate ([+-]?\d+)/.exec(line);
    const pvM = /\bpv ([0-9a-iPLNSGBR*+]+)/.exec(line);
    if (!depthM || !pvM) return null;
    const depth = Number(depthM[1]);
    const multipv = mpvM ? Number(mpvM[1]) : 1;
    const mate = mateM ? Number(mateM[1]) : null;
    const cp = mate !== null ? (mate > 0 ? 29000 - Math.abs(mate) : -29000 + Math.abs(mate)) : (cpM ? Number(cpM[1]) : 0);
    return { depth, multipv, cp, mate, usi: pvM[1] };
  }

  function base64ToUint8(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function gunzipBytes(gzBytes) {
    const stream = new Blob([gzBytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  // Blob Web Worker script for single-threaded YaneuraOu WASM
  const WORKER_CODE = `
    let eng = null;
    self.onmessage = async (e) => {
      const msg = e.data;
      if (msg.type === 'init') {
        try {
          const factory = (new Function(msg.jsText + '; return YaneuraOu_K_P;'))();
          const wasmBytes = new Uint8Array(msg.wasmBuf);
          eng = await factory({
            instantiateWasm(imports, receiveInstance) {
              WebAssembly.instantiate(wasmBytes, imports)
                .then(res => receiveInstance(res.instance, res.module))
                .catch(err => self.postMessage({ type: 'fatal', message: String(err && err.message || err) }));
              return {};
            },
            print: () => {},
            printErr: () => {}
          });
          eng.addMessageListener(line => self.postMessage({ type: 'line', line: String(line) }));
          eng.postMessage('usi');
        } catch (err) {
          self.postMessage({ type: 'fatal', message: String(err && err.message || err) });
        }
      } else if (msg.type === 'cmd' && eng) {
        eng.postMessage(msg.cmd);
      }
    };
  `;

  let backendPromise = null;
  let queue = Promise.resolve();
  let activeSearch = null;

  function cancelSearch() {
    if (activeSearch && !activeSearch.stopped) {
      activeSearch.stopped = true;
      try { activeSearch.backend.send('stop'); } catch {}
    }
  }

  function buildPositionCmd(state, opts) {
    if (opts && typeof opts.initialSfen === 'string' && Array.isArray(opts.movesUsi) && opts.movesUsi.length > 0) {
      const base = opts.initialSfen === E.INITIAL_SFEN ? 'startpos' : `sfen ${opts.initialSfen}`;
      return `position ${base} moves ${opts.movesUsi.join(' ')}`;
    }
    return `position sfen ${E.toSfen(state)}`;
  }

  function createBrowserBackend() {
    return (async () => {
      let jsText, wasmBytes;
      const embed = typeof window !== 'undefined' ? window.__SHOGI_MASTER_EMBED__ : null;
      if (embed && embed.js && embed.wasmGzB64) {
        jsText = embed.js;
        wasmBytes = await gunzipBytes(base64ToUint8(embed.wasmGzB64));
      } else {
        const [jsRes, wasmRes] = await Promise.all([
          fetch('./vendor/yaneuraou/yaneuraou.k-p.js'),
          fetch('./vendor/yaneuraou/yaneuraou.k-p.wasm')
        ]);
        if (!jsRes.ok || !wasmRes.ok) throw Error('YaneuraOu WASM assets unavailable');
        jsText = await jsRes.text();
        wasmBytes = new Uint8Array(await wasmRes.arrayBuffer());
      }

      const blob = new Blob([WORKER_CODE], { type: 'text/javascript' });
      const blobUrl = URL.createObjectURL(blob);
      const worker = new Worker(blobUrl);
      URL.revokeObjectURL(blobUrl);

      const listeners = new Set();
      let readyResolve, readyReject;
      const readyPromise = new Promise((res, rej) => { readyResolve = res; readyReject = rej; });
      let sentReady = false;

      worker.onmessage = ev => {
        const data = ev.data;
        if (data.type === 'fatal') {
          readyReject(Error(data.message));
        } else if (data.type === 'line') {
          const line = data.line;
          if (!sentReady && line.includes('usiok')) {
            sentReady = true;
            worker.postMessage({ type: 'cmd', cmd: 'setoption name USI_Hash value 32' });
            worker.postMessage({ type: 'cmd', cmd: 'setoption name USI_OwnBook value false' });
            worker.postMessage({ type: 'cmd', cmd: 'isready' });
          } else if (line.includes('readyok')) {
            readyResolve();
          }
          for (const fn of listeners) fn(line);
        }
      };
      worker.onerror = err => readyReject(err);

      worker.postMessage({ type: 'init', jsText, wasmBuf: wasmBytes.buffer }, [wasmBytes.buffer]);
      await readyPromise;

      return {
        send(cmd) { worker.postMessage({ type: 'cmd', cmd }); },
        onLine(fn) { listeners.add(fn); return () => listeners.delete(fn); }
      };
    })();
  }

  function createNodeBackend() {
    return (async () => {
      const path = require('node:path');
      const dir = path.join(__dirname, 'vendor', 'yaneuraou');
      const Yane = require(path.join(dir, 'yaneuraou.k-p.js'));
      const eng = await Yane({ locateFile: f => path.join(dir, f) });
      const listeners = new Set();
      let readyResolve;
      const readyPromise = new Promise(res => { readyResolve = res; });
      let sentReady = false;

      eng.addMessageListener(raw => {
        const line = String(raw);
        if (!sentReady && line.includes('usiok')) {
          sentReady = true;
          eng.postMessage('setoption name USI_Hash value 32');
          eng.postMessage('setoption name USI_OwnBook value false');
          eng.postMessage('isready');
        } else if (line.includes('readyok')) {
          readyResolve();
        }
        for (const fn of listeners) fn(line);
      });
      eng.postMessage('usi');
      await readyPromise;

      return {
        send(cmd) { eng.postMessage(cmd); },
        onLine(fn) { listeners.add(fn); return () => listeners.delete(fn); }
      };
    })();
  }

  function getBackend() {
    if (!backendPromise) {
      backendPromise = (typeof Worker !== 'undefined' && typeof Blob !== 'undefined')
        ? createBrowserBackend()
        : createNodeBackend();
    }
    return backendPromise;
  }

  function runUsiSearch(positionCmd, { timeMs = 800, multiPv = 1, onInfo = null }) {
    cancelSearch();
    const task = queue.then(async () => {
      const backend = await getBackend();
      return new Promise(resolve => {
        const pvMap = new Map();
        let bestmove = null;
        const searchState = { backend, stopped: false };
        activeSearch = searchState;
        const off = backend.onLine(line => {
          const info = parseUsiInfo(line);
          if (info) {
            pvMap.set(info.multipv, info);
            if (onInfo && !searchState.stopped) onInfo(pvMap);
          }
          const bmIdx = line.indexOf('bestmove ');
          if (bmIdx >= 0) {
            bestmove = line.slice(bmIdx + 9).trim().split(/\s+/)[0];
            off();
            if (activeSearch === searchState) activeSearch = null;
            resolve({ bestmove, pvMap });
          }
        });
        backend.send(`setoption name MultiPV value ${multiPv}`);
        backend.send(positionCmd);
        backend.send(`go movetime ${Math.max(100, timeMs)}`);
      });
    });
    queue = task.catch(() => {});
    return task;
  }

  async function chooseMoveAsync(state, level = 6, opts = null) {
    if (state.winner) return null;
    const lv = Math.max(1, Math.min(6, Number(level) || 6));
    if (lv <= 5) {
      return LiteAI.chooseMoveAsync(state, lv, opts);
    }
    const legal = E.generateLegalMoves(state);
    if (legal.length === 0) return null;
    if (legal.length === 1) return legal[0];
    const m1 = LiteAI.findMateIn1(state, legal);
    if (m1) return m1;

    try {
      const posCmd = buildPositionCmd(state, opts);
      const { bestmove } = await runUsiSearch(posCmd, { timeMs: LEVELS[6].timeMs, multiPv: 1 });
      const parsed = bestmove ? E.usiToMove(state, bestmove) : null;
      if (parsed) return parsed;
    } catch {}
    return LiteAI.chooseMove(state, 6, opts);
  }

  async function evaluatePositionAsync(state, opts = {}) {
    const oppLevel = opts.opponentLevel || 6;
    const selfLevel = opts.selfLevel || 6;
    if (state.winner) return LiteAI.evaluatePosition(state, opts);

    // Honor P2P assist cap <= 5 (or explicit LiteAI request) instead of running full NNUE
    if (opts.useLite || (opts.assistCap && Number(opts.assistCap) <= 5)) {
      const capLv = Math.max(1, Math.min(5, Number(opts.assistCap || selfLevel) || 3));
      const liteOpts = {
        ...opts,
        selfLevel: capLv,
        maxDepth: opts.maxDepth || Math.min(4, capLv),
        timeMs: Math.min(opts.timeMs || 450, 700)
      };
      return LiteAI.evaluatePosition(state, liteOpts);
    }

    const prof = EVAL_PROFILES[opts.profile] || EVAL_PROFILES.fast;
    const timeMs = opts.timeMs || prof.timeMs;

    function buildResult(pvMap) {
      const entries = [...pvMap.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
      const topMoves = [];
      for (const item of entries) {
        const mv = E.usiToMove(state, item.usi);
        if (!mv) continue;
        topMoves.push({
          move: mv,
          usi: item.usi,
          score: item.cp,
          winPct: scoreToWinPct(item.cp, oppLevel, selfLevel, item.mate),
          rawWinPct: scoreToWinPct(item.cp, 6, 6, item.mate)
        });
      }
      const primary = entries[0] || { cp: 0, depth: 0, mate: null };
      return {
        score: primary.cp,
        winPct: scoreToWinPct(primary.cp, oppLevel, selfLevel, primary.mate),
        rawWinPct: scoreToWinPct(primary.cp, 6, 6, primary.mate),
        depth: primary.depth,
        mate: primary.mate,
        topMoves
      };
    }

    try {
      const posCmd = buildPositionCmd(state, opts);
      const { pvMap } = await runUsiSearch(posCmd, {
        timeMs,
        multiPv: 3,
        onInfo: map => {
          if (typeof opts.onProgress === 'function' && map.size > 0) {
            opts.onProgress(buildResult(map));
          }
        }
      });
      if (pvMap.size > 0) return buildResult(pvMap);
    } catch {}
    return LiteAI.evaluatePosition(state, opts);
  }

  return {
    LEVELS,
    EVAL_PROFILES,
    scoreToWinPct,
    cancelSearch,
    chooseMove: (st, lv, opts) => LiteAI.chooseMove(st, lv, opts),
    chooseMoveAsync,
    evaluatePosition: (st, opts) => LiteAI.evaluatePosition(st, opts),
    evaluatePositionAsync,
    isMaster: true
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ShogiAI;
}

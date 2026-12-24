// One-way UI sync: copies shared MIT UI files & calibrated L1-L5 engine from ../shogi into shogi-master (GPL-3.0).
// Never copies back to ../shogi and never overwrites ai.js, config.js, LICENSE, vendor/, or sw.js.
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourceApp = resolve(root, '../shogi');

const SHARED_FILES = ['engine.js', 'classics.js', 'app.js', 'style.css', 'qr.js', 'pvp.js'];

const MASTER_LOCALE_OVERRIDES = {
  en: {
    appTitle: 'Shogi Master',
    level6: 'Lv.6 Grandmaster',
    helpLevels: '<strong>6 Grandmaster WASM Levels:</strong> Lv.1–Lv.5 inherit the calibrated lightweight JS engine for instant zero-cold-start play; Lv.6 Grandmaster and Evaluate run full-strength <strong>YaneuraOu NNUE (SuishoPetite)</strong> in single-threaded WebAssembly.<br><strong>License:</strong> GNU GPL-3.0-or-later (unlike MIT-licensed lightweight Shogi).'
  },
  'zh-TW': {
    appTitle: '將棋大師',
    level6: 'Lv.6 特級大師',
    helpLevels: '<strong>六級特級大師 WASM 引擎：</strong>Lv.1–Lv.5 承繼輕量版已校準引擎（零冷啟動、手感一致）；Lv.6「特級大師」與「◎ 評估」全火力運行單執行緒 <strong>YaneuraOu NNUE（SuishoPetite）</strong> WebAssembly，對標人類職業天花板。<br><strong>授權特別說明：</strong>因內建 YaneuraOu WASM 引擎，本特級大師版採 <strong>GNU GPL-3.0-or-later</strong> 授權；若需 MIT 授權版本請改用輕量版「將棋」。'
  },
  'zh-CN': {
    appTitle: '将棋大师',
    level6: 'Lv.6 特级大师',
    helpLevels: '<strong>六级特级大师 WASM 引擎：</strong>Lv.1–Lv.5 承继轻量版已校准引擎；Lv.6“特级大师”与评估全火力运行单线程 <strong>YaneuraOu NNUE（SuishoPetite）</strong> WebAssembly。<br><strong>授权说明：</strong>本特级大师版采用 <strong>GNU GPL-3.0-or-later</strong> 授权；如需 MIT 版本请使用轻量版“将棋”。'
  },
  ja: {
    appTitle: '将棋マスター',
    level6: 'Lv.6 名人級 (NNUE)',
    helpLevels: '<strong>6段階マスターエンジン：</strong>Lv.1〜5は軽量版エンジンで即応、Lv.6と評価値は単一スレッド版 <strong>やねうら王 NNUE（水匠Petite）</strong> WebAssemblyで動作します。<br><strong>ライセンス：</strong>GNU GPL-3.0-or-later。'
  },
  ko: { appTitle: '쇼기 마스터', level6: 'Lv.6 그랜드마스터' },
  es: { appTitle: 'Maestro de Shogi', level6: 'Lv.6 Gran Maestro' },
  pt: { appTitle: 'Mestre de Shogi', level6: 'Lv.6 Grande Mestre' },
  fr: { appTitle: 'Maître de Shogi', level6: 'Lv.6 Grand Maître' },
  de: { appTitle: 'Shogi Meister', level6: 'Lv.6 Großmeister' },
  it: { appTitle: 'Maestro di Shogi', level6: 'Lv.6 Grande Maestro' },
  ru: { appTitle: 'Мастер сёги', level6: 'Lv.6 Гроссмейстер' },
  tr: { appTitle: 'Şogi Ustası', level6: 'Lv.6 Büyükusta' },
  ar: { appTitle: 'أستاذ الشوغي', level6: 'Lv.6 أستاذ كبير' },
  hi: { appTitle: 'शोगी मास्टर', level6: 'Lv.6 ग्रैंडमास्टर' },
  bn: { appTitle: 'শোগি মাস্টার', level6: 'Lv.6 গ্র্যান্ডমাস্টার' },
  id: { appTitle: 'Master Shogi', level6: 'Lv.6 Grandmaster' },
  vi: { appTitle: 'Cờ Shogi Đại Sư', level6: 'Lv.6 Đại kiện tướng' },
  th: { appTitle: 'เซียนโชงิ', level6: 'Lv.6 แกรนด์มาสเตอร์' }
};

export function syncUi() {
  for (const rel of SHARED_FILES) {
    copyFileSync(resolve(sourceApp, rel), resolve(root, rel));
  }

  // Sync calibrated lightweight L1-L5 engine from ../shogi/ai.js as lite-ai.js
  const liteCode = readFileSync(resolve(sourceApp, 'ai.js'), 'utf8')
    .replaceAll('\r\n', '\n')
    .replace('const ShogiAI = (() => {', 'const ShogiLiteAI = (() => {')
    .replace('module.exports = ShogiAI;', 'module.exports = ShogiLiteAI;');
  writeFileSync(resolve(root, 'lite-ai.js'), liteCode);

  // Sync index.html with Shogi Master metadata, URLs, lite-ai.js, and GPL-3.0 notice
  let html = readFileSync(resolve(sourceApp, 'index.html'), 'utf8').replaceAll('\r\n', '\n');
  html = html
    .replace('<title>Shogi</title>', '<title>Shogi Master</title>')
    .replace(
      'content="Shogi — offline Japanese Chess against a 6-level AI with move evaluation, classic study, Tsume-Shogi setup, online P2P, and SFEN/KIF/CSA support."',
      'content="Shogi Master — offline Japanese Chess powered by Grandmaster-strength YaneuraOu NNUE WebAssembly with MultiPV evaluation, classic study, Tsume-Shogi setup, and SFEN/KIF/CSA."'
    )
    .replaceAll('https://peterkuo.github.io/shogi/', 'https://peterkuo.github.io/shogi-master/')
    .replace('download="shogi.html"', 'download="shogi-master.html"')
    .replace('data-text="appTitle">Shogi</strong>', 'data-text="appTitle">Shogi Master</strong>')
    .replace('  <script defer src="./ai.js"></script>', '  <script defer src="./lite-ai.js"></script>\n  <script defer src="./ai.js"></script>')
    .replace('© 2026 TaiOne · MIT License', '© 2026 TaiOne · GNU GPL-3.0-or-later (YaneuraOu NNUE WASM)');
  writeFileSync(resolve(root, 'index.html'), html);

  // Sync locales.js from ../shogi and apply Master overrides
  const req = createRequire(import.meta.url);
  const srcLocalesPath = resolve(sourceApp, 'locales.js');
  delete req.cache[srcLocalesPath];
  const { messages } = req(srcLocalesPath);
  const merged = {};
  for (const [code, base] of Object.entries(messages)) {
    const ov = MASTER_LOCALE_OVERRIDES[code] || {};
    merged[code] = { ...base, ...ov };
    if (!ov.helpLevels && merged[code].helpLevels) {
      merged[code].helpLevels += '<br><strong>License:</strong> GNU GPL-3.0-or-later (YaneuraOu NNUE WASM).';
    }
  }
  const tail = readFileSync(srcLocalesPath, 'utf8')
    .replaceAll('\r\n', '\n')
    .split('\nfunction matchLanguage')[1];
  writeFileSync(resolve(root, 'locales.js'), `'use strict';\n\nconst messages = ${JSON.stringify(merged, null, 2)};\n\nfunction matchLanguage${tail}`);

  console.log('Synced UI from ../shogi -> shogi-master.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) syncUi();

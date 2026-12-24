// Crimson-accented Master Shogi pentagonal koma icon (original artwork for Shogi Master).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function number(n) { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; }
function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length), input, number(crc32(input))]);
}
function pointInPentagon(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
    if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const cx = n / 2;
  const outer = [[cx, n * 0.14], [n * 0.77, n * 0.29], [n * 0.84, n * 0.84], [n * 0.16, n * 0.84], [n * 0.23, n * 0.29]];
  const inner = [[cx, n * 0.19], [n * 0.73, n * 0.32], [n * 0.79, n * 0.80], [n * 0.21, n * 0.80], [n * 0.27, n * 0.32]];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const px = x + 0.5, py = y + 0.5;
      let color = 0x263d34; // deeper pine master backdrop
      if (pointInPentagon(px, py, outer)) {
        color = 0xd4a44a; // gold bevel
        if (pointInPentagon(px, py, inner)) {
          color = 0xf7ecd0;
          const dx = Math.abs(px - cx), s = n * 0.032;
          const topBar = Math.abs(py - n * 0.42) < s && dx < n * 0.14;
          const midBar = Math.abs(py - n * 0.54) < s && dx < n * 0.11;
          const botBar = Math.abs(py - n * 0.67) < s && dx < n * 0.16;
          const stem = dx < s && py >= n * 0.42 && py <= n * 0.67;
          if (topBar || midBar || botBar || stem) color = 0xb52b27; // crimson master emblem
        }
      }
      data.writeUIntBE(color, y * (n * 3 + 1) + 1 + x * 3, 3);
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([number(n), number(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}

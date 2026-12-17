// Generates assets/icon.png (512) and resources/icon.ico (16–256, PNG-embedded) without dependencies.
// Original mark: concentric "echo" rings on a dark rounded tile, cyan → gold.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const mix = (a, b, t) => a + (b - a) * t;
const CYAN = [14, 165, 233];
const GOLD = [216, 181, 106];
const BG_TOP = [22, 30, 44];
const BG_BOT = [6, 9, 15];

function render(size) {
  const ss = 4; // supersampling
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const u = (x + (sx + 0.5) / ss) / size; // 0..1
          const v = (y + (sy + 0.5) / ss) / size;
          // rounded square tile
          const rad = 0.2;
          const qx = Math.max(Math.abs(u - 0.5) - (0.5 - rad), 0);
          const qy = Math.max(Math.abs(v - 0.5) - (0.5 - rad), 0);
          if (Math.hypot(qx, qy) > rad) continue;
          let c = BG_TOP.map((t, i) => mix(t, BG_BOT[i], v));
          const d = Math.hypot(u - 0.5, v - 0.5);
          const ang = Math.atan2(v - 0.5, u - 0.5);
          const grad = (Math.sin(ang - 0.8) + 1) / 2;
          const ringCol = CYAN.map((t, i) => mix(t, GOLD[i], grad));
          // centre dot + three echo rings, outer rings fade
          const rings = [
            [0.07, 0.07, 1.0], // filled dot (inner radius 0)
            [0.17, 0.028, 0.95],
            [0.27, 0.024, 0.65],
            [0.37, 0.02, 0.35],
          ];
          rings.forEach(([rr, w, alpha], idx) => {
            const hit = idx === 0 ? d <= rr : Math.abs(d - rr) <= w;
            if (hit) c = c.map((t, i) => mix(t, ringCol[i], alpha));
          });
          r += c[0]; g += c[1]; b += c[2]; a += 255;
        }
      }
      const n = ss * ss;
      const o = (y * size + x) * 4;
      const cov = a / n / 255;
      out[o] = cov ? Math.round(r / (cov * n)) : 0;
      out[o + 1] = cov ? Math.round(g / (cov * n)) : 0;
      out[o + 2] = cov ? Math.round(b / (cov * n)) : 0;
      out[o + 3] = Math.round(cov * 255);
    }
  }
  return png(size, out);
}

mkdirSync(join(root, 'assets'), { recursive: true });
mkdirSync(join(root, 'resources'), { recursive: true });
writeFileSync(join(root, 'assets', 'icon.png'), render(512));

const sizes = [16, 24, 32, 48, 64, 128, 256];
const images = sizes.map(render);
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((s, i) => {
  const e = 6 + i * 16;
  header[e] = s === 256 ? 0 : s;
  header[e + 1] = s === 256 ? 0 : s;
  header.writeUInt16LE(1, e + 4);
  header.writeUInt16LE(32, e + 6);
  header.writeUInt32LE(images[i].length, e + 8);
  header.writeUInt32LE(offset, e + 12);
  offset += images[i].length;
});
writeFileSync(join(root, 'resources', 'icon.ico'), Buffer.concat([header, ...images]));
console.log('Wrote assets/icon.png and resources/icon.ico');

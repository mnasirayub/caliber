import { it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { decodeStoreFace } from '../face/store-face';
import { loadStoreSamples } from '../testing/fixtures';
import { renderStoreFace } from './render-face';

function crc32(b: Uint8Array): number { let c, crc = ~0; for (let n = 0; n < b.length; n++) { c = (crc ^ b[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; crc = (crc >>> 8) ^ c; } return ~crc >>> 0; }
function png(w: number, h: number, rgba: Uint8Array): Buffer {
  const raw = Buffer.alloc((w * 4 + 1) * h); for (let y = 0; y < h; y++) Buffer.from(rgba.buffer, y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  const ch = (t: string, d: Buffer) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', ih), ch('IDAT', deflateSync(raw)), ch('IEND', Buffer.alloc(0))]);
}
// Developer tool: set SHEET_OUT to a .png path to render a contact sheet of vendor faces.
it.runIf(!!process.env.SHEET_OUT)('sheet', () => {
  const names = (process.env.SHEET ?? 'heat_racing,lunar_drift,face_7605,face_33361,face_27073,face_33555').split(',');
  const cols = 3, rows = Math.ceil(names.length / cols), W = cols * 240, H = rows * 240;
  const sheet = new Uint8Array(W * H * 4);
  const state = { time: new Date(2022, 8, 28, 10, 9, 30), steps: 16358, heartRate: 102, kcal: 785, battery: 100 };
  names.forEach((n, i) => {
    const img = renderStoreFace(decodeStoreFace(loadStoreSamples().find((s) => s.name === n)!.bytes), state);
    const ox = (i % cols) * 240, oy = Math.floor(i / cols) * 240;
    for (let y = 0; y < 240; y++) sheet.set(img.subarray(y * 960, y * 960 + 960), ((oy + y) * W + ox) * 4);
  });
  writeFileSync(process.env.SHEET_OUT ?? 'sheet.png', png(W, H, sheet));
});

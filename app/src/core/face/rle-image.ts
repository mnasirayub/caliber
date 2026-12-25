/**
 * Image encoding of the store face format.
 * Row table: one little-endian u32 per row, offset in the low 21 bits (relative to the image start),
 * byte length in the high 11 bits. Row data is a list of runs: control byte c, then
 * c & 0x80 ? one pixel repeated (c & 0x7F) times : c literal pixels.
 * A pixel is three bytes: alpha, RGB565 high byte, RGB565 low byte.
 */

export class FaceFormatError extends Error {}

/** Decoded image: 3 bytes per pixel (alpha, RGB565 high, RGB565 low), row-major. */
export interface Pixels {
  w: number;
  h: number;
  data: Uint8Array;
}

export const MAX_ROW_BYTES = 2047;
const MAX_IMAGE_OFFSET = 0x1fffff;
const MAX_RUN = 127;

const u32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

export function decodeRleImage(file: Uint8Array, offset: number, w: number, h: number): { pixels: Pixels; byteLength: number } {
  if (w <= 0 || h <= 0) throw new FaceFormatError(`bad image size ${w}x${h}`);
  if (offset < 0 || offset + h * 4 > file.length) throw new FaceFormatError('image row table runs past the end of the file');
  const data = new Uint8Array(w * h * 3);
  let end = h * 4;
  for (let y = 0; y < h; y++) {
    const v = u32(file, offset + y * 4);
    const rowStart = v & MAX_IMAGE_OFFSET;
    const rowEnd = rowStart + (v >>> 21);
    if (rowStart < h * 4 || offset + rowEnd > file.length) throw new FaceFormatError(`row ${y} lies outside the file`);
    end = Math.max(end, rowEnd);
    let p = offset + rowStart;
    const stop = offset + rowEnd;
    let x = 0;
    while (p < stop) {
      const c = file[p++];
      const count = c & 0x7f;
      if (count === 0) throw new FaceFormatError(`row ${y} has an empty run`);
      if (x + count > w) throw new FaceFormatError(`row ${y} is wider than ${w} pixels`);
      if (c & 0x80) {
        if (p + 3 > stop) throw new FaceFormatError(`row ${y} is cut inside a run`);
        for (let k = 0; k < count; k++) data.set(file.subarray(p, p + 3), (y * w + x + k) * 3);
        p += 3;
      } else {
        if (p + count * 3 > stop) throw new FaceFormatError(`row ${y} is cut inside a run`);
        data.set(file.subarray(p, p + count * 3), (y * w + x) * 3);
        p += count * 3;
      }
      x += count;
    }
    if (x !== w) throw new FaceFormatError(`row ${y} decodes to ${x} pixels, expected ${w}`);
  }
  return { pixels: { w, h, data }, byteLength: end };
}

function samePixel(d: Uint8Array, a: number, b: number): boolean {
  return d[a * 3] === d[b * 3] && d[a * 3 + 1] === d[b * 3 + 1] && d[a * 3 + 2] === d[b * 3 + 2];
}

/**
 * Mirrors the vendor encoder, including its quirks, so that vendor files re-encode byte-for-byte:
 * a repeat is at most 127 pixels and whatever is left of a longer run is treated as new input;
 * a literal run only notices a repeat once three equal pixels are inside it, so a literal that
 * fills up to 127 first swallows the first one or two pixels of the following repeat.
 */
function encodeRow(d: Uint8Array, first: number, w: number): number[] {
  const out: number[] = [];
  const runAt = (x: number): number => {
    let n = 1;
    while (x + n < w && n < MAX_RUN && samePixel(d, first + x, first + x + n)) n++;
    return n;
  };
  let x = 0;
  while (x < w) {
    const run = runAt(x);
    if (run >= REPEAT_THRESHOLD) {
      const p = (first + x) * 3;
      out.push(0x80 | run, d[p], d[p + 1], d[p + 2]);
      x += run;
      continue;
    }
    const start = x;
    let n = 0;
    while (x < w && n < MAX_RUN) {
      if (runAt(x) >= REPEAT_THRESHOLD && n + REPEAT_THRESHOLD <= MAX_RUN) break;
      x++;
      n++;
    }
    out.push(n);
    for (let i = (first + start) * 3; i < (first + start + n) * 3; i++) out.push(d[i]);
  }
  return out;
}

/** Shortest run of equal pixels the vendor encoder writes as a repeat (pinned by re-encoding vendor files). */
const REPEAT_THRESHOLD = 3;

export function encodeRleImage(p: Pixels): Uint8Array {
  if (p.w <= 0 || p.h <= 0 || p.data.length !== p.w * p.h * 3) {
    throw new FaceFormatError(`pixel data does not match ${p.w}x${p.h}`);
  }
  const rows: number[][] = [];
  let total = p.h * 4;
  for (let y = 0; y < p.h; y++) {
    const row = encodeRow(p.data, y * p.w, p.w);
    if (row.length > MAX_ROW_BYTES) {
      throw new FaceFormatError(`row ${y} needs ${row.length} bytes; the format allows at most 2047 per row`);
    }
    rows.push(row);
    total += row.length;
  }
  if (total > MAX_IMAGE_OFFSET) throw new FaceFormatError(`image needs ${total} bytes; the format allows at most ${MAX_IMAGE_OFFSET}`);
  const out = new Uint8Array(total);
  let pos = p.h * 4;
  for (let y = 0; y < p.h; y++) {
    const v = (pos | (rows[y].length << 21)) >>> 0;
    out[y * 4] = v & 0xff;
    out[y * 4 + 1] = (v >>> 8) & 0xff;
    out[y * 4 + 2] = (v >>> 16) & 0xff;
    out[y * 4 + 3] = (v >>> 24) & 0xff;
    out.set(rows[y], pos);
    pos += rows[y].length;
  }
  return out;
}

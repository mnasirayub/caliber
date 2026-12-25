/**
 * Photo ("custom") face: raw RGB565 big-endian, 240x240 background followed by a 140x140 thumbnail, no header.
 * The watch draws the time over it according to the layout command (opcode 0x38).
 */
import { FaceFormatError } from './rle-image';

/** 4 bytes per pixel: red, green, blue, alpha. */
export interface Rgba {
  w: number;
  h: number;
  data: Uint8Array;
}

export const PHOTO_SIZE = 240;
export const PHOTO_THUMB_SIZE = 140;
export const PHOTO_FACE_BYTES = PHOTO_SIZE * PHOTO_SIZE * 2 + PHOTO_THUMB_SIZE * PHOTO_THUMB_SIZE * 2;

function writeRgb565(src: Rgba, out: Uint8Array, at: number, mask: boolean): void {
  const c = src.w / 2;
  for (let y = 0; y < src.h; y++) {
    for (let x = 0; x < src.w; x++) {
      const i = (y * src.w + x) * 4;
      let v = ((src.data[i] >> 3) << 11) | ((src.data[i + 1] >> 2) << 5) | (src.data[i + 2] >> 3);
      if (mask && (x + 0.5 - c) ** 2 + (y + 0.5 - c) ** 2 > c * c) v = 0;
      if (v === 0x0821) v = 0x0822; // the vendor app avoids this value; kept for parity
      const o = at + (y * src.w + x) * 2;
      out[o] = v >> 8;
      out[o + 1] = v & 0xff;
    }
  }
}

function readRgb565(bytes: Uint8Array, at: number, size: number): Rgba {
  const data = new Uint8Array(size * size * 4);
  for (let p = 0; p < size * size; p++) {
    const v = (bytes[at + p * 2] << 8) | bytes[at + p * 2 + 1];
    const r = v >> 11, g = (v >> 5) & 63, b = v & 31;
    data.set([(r << 3) | (r >> 2), (g << 2) | (g >> 4), (b << 3) | (b >> 2), 255], p * 4);
  }
  return { w: size, h: size, data };
}

export function encodePhotoFace(bg: Rgba, thumb: Rgba, opts: { mask?: boolean } = {}): Uint8Array {
  const ok = (img: Rgba, size: number) => img.w === size && img.h === size && img.data.length === size * size * 4;
  if (!ok(bg, PHOTO_SIZE)) throw new FaceFormatError(`background must be ${PHOTO_SIZE}x${PHOTO_SIZE}`);
  if (!ok(thumb, PHOTO_THUMB_SIZE)) throw new FaceFormatError(`thumbnail must be ${PHOTO_THUMB_SIZE}x${PHOTO_THUMB_SIZE}`);
  const mask = opts.mask ?? true;
  const out = new Uint8Array(PHOTO_FACE_BYTES);
  writeRgb565(bg, out, 0, mask);
  writeRgb565(thumb, out, PHOTO_SIZE * PHOTO_SIZE * 2, mask);
  return out;
}

export function decodePhotoFace(bytes: Uint8Array): { bg: Rgba; thumb: Rgba } {
  if (bytes.length !== PHOTO_FACE_BYTES) throw new FaceFormatError(`a photo face is exactly ${PHOTO_FACE_BYTES} bytes`);
  return { bg: readRgb565(bytes, 0, PHOTO_SIZE), thumb: readRgb565(bytes, PHOTO_SIZE * PHOTO_SIZE * 2, PHOTO_THUMB_SIZE) };
}

export interface PhotoLayout {
  /** 0 = time at the top, 1 = time at the bottom. */
  timePosition: 0 | 1;
  /** Shown above / below the time: 0 nothing, 1 date, 2 sleep, 3 heart rate, 4 steps. */
  top: number;
  bottom: number;
  colorRgb565: number;
  /** Identifier of the picture; the watch cannot verify it. 32 hex digits. */
  md5Hex: string;
}

export const LAYOUT_PAYLOAD_BYTES = 37;

export function buildLayoutPayload(l: PhotoLayout): Uint8Array {
  if (!/^[0-9a-fA-F]{32}$/.test(l.md5Hex)) throw new FaceFormatError('md5 must be 32 hex digits');
  const out = new Uint8Array(LAYOUT_PAYLOAD_BYTES);
  out[0] = l.timePosition;
  out[1] = l.top;
  out[2] = l.bottom;
  out[3] = (l.colorRgb565 >> 8) & 0xff;
  out[4] = l.colorRgb565 & 0xff;
  for (let i = 0; i < 32; i++) out[5 + i] = parseInt(l.md5Hex[i], 16);
  return out;
}

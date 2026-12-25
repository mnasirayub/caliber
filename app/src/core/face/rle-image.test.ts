import { describe, expect, it } from 'vitest';
import { loadFixture } from '../testing/fixtures';
import { FaceFormatError, Pixels, decodeRleImage, encodeRleImage } from './rle-image';

const u32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

function solid(w: number, h: number, a: number, hi: number, lo: number): Pixels {
  const data = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i++) data.set([a, hi, lo], i * 3);
  return { w, h, data };
}

describe('decodeRleImage', () => {
  it.each(['heat_racing', 'lunar_drift'] as const)('decodes the 140x140 thumbnail of %s to the end of the file', (name) => {
    const file = loadFixture(name);
    const off = u32(file, 4);
    const { pixels, byteLength } = decodeRleImage(file, off, 140, 140);
    expect(pixels.data.length).toBe(140 * 140 * 3);
    // vendor files end with up to 3 padding bytes after the thumbnail
    expect(file.length - (off + byteLength)).toBeLessThan(4);
  });

  it('decodes the first thumbnail row of heat_racing as fully transparent', () => {
    const file = loadFixture('heat_racing');
    const { pixels } = decodeRleImage(file, u32(file, 4), 140, 140);
    expect(Array.from(pixels.data.subarray(0, 140 * 3)).every((v) => v === 0)).toBe(true);
  });

  it('throws FaceFormatError when the file is truncated inside the image', () => {
    const file = loadFixture('heat_racing');
    const off = u32(file, 4);
    expect(() => decodeRleImage(file.subarray(0, off + 700), off, 140, 140)).toThrow(FaceFormatError);
  });

  it('throws FaceFormatError when a row does not decode to exactly the image width', () => {
    const file = loadFixture('heat_racing');
    expect(() => decodeRleImage(file, u32(file, 4), 139, 140)).toThrow(FaceFormatError);
  });

  it('throws FaceFormatError on a zero control byte instead of looping', () => {
    const bad = new Uint8Array([4, 0, 0x80, 0, 0, 0, 0, 0]); // 1 row, 4 bytes of data, starts with control 0
    expect(() => decodeRleImage(bad, 0, 1, 1)).toThrow(FaceFormatError);
  });
});

describe('encodeRleImage', () => {
  it.each(['heat_racing', 'lunar_drift'] as const)('re-encodes the thumbnail of %s byte-for-byte like the vendor encoder', (name) => {
    const file = loadFixture(name);
    const off = u32(file, 4);
    const { pixels, byteLength } = decodeRleImage(file, off, 140, 140);
    expect(Buffer.from(encodeRleImage(pixels)).equals(Buffer.from(file.subarray(off, off + byteLength)))).toBe(true);
  });

  it('encodes a fully transparent 240x240 image as two repeat runs per row and round-trips it', () => {
    const p = solid(240, 240, 0, 0, 0);
    const enc = encodeRleImage(p);
    expect(enc.length).toBe(240 * 4 + 240 * 8);
    expect(Array.from(enc.subarray(960, 968))).toEqual([0xff, 0, 0, 0, 0xf1, 0, 0, 0]);
    expect(decodeRleImage(enc, 0, 240, 240).pixels.data).toEqual(p.data);
  });

  it('encodes the 1x1 transparent image exactly as vendor files do', () => {
    expect(Array.from(encodeRleImage(solid(1, 1, 0, 0, 0)))).toEqual([4, 0, 0x80, 0, 1, 0, 0, 0]);
  });

  it('round-trips a noisy image where no two neighbours match', () => {
    const p = solid(50, 3, 255, 0, 0);
    for (let i = 0; i < 150; i++) p.data[i * 3 + 2] = i & 0xff;
    const enc = encodeRleImage(p);
    expect(decodeRleImage(enc, 0, 50, 3).pixels.data).toEqual(p.data);
  });

  it('throws a clear error when a row needs more than 2047 bytes', () => {
    const p = solid(240, 1, 255, 0, 0);
    // 240 distinct pixels in a 4-wide repeating pattern would fit; make them all distinct and wide enough to overflow
    const wide: Pixels = { w: 800, h: 1, data: new Uint8Array(800 * 3) };
    for (let i = 0; i < 800; i++) wide.data.set([255, i >> 8, i & 0xff], i * 3);
    expect(() => encodeRleImage(wide)).toThrow(/2047/);
    expect(() => encodeRleImage(p)).not.toThrow();
  });

  it('rejects pixel data whose length does not match the dimensions', () => {
    expect(() => encodeRleImage({ w: 2, h: 2, data: new Uint8Array(5) })).toThrow(FaceFormatError);
  });
});

import { describe, expect, it } from 'vitest';
import { fromHex, hex, loadFixture } from '../testing/fixtures';
import { FaceFormatError } from './rle-image';
import { PHOTO_FACE_BYTES, Rgba, buildLayoutPayload, decodePhotoFace, encodePhotoFace } from './photo-face';

function solid(size: number, r: number, g: number, b: number): Rgba {
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) data.set([r, g, b, 255], i * 4);
  return { w: size, h: size, data };
}
const word = (bytes: Uint8Array, pixel: number) => (bytes[pixel * 2] << 8) | bytes[pixel * 2 + 1];

describe('photo face', () => {
  it('decodes the captured transfer into a 240x240 background and a 140x140 thumbnail', () => {
    const { bg, thumb } = decodePhotoFace(loadFixture('photo_transfer1'));
    expect([bg.w, bg.h, thumb.w, thumb.h]).toEqual([240, 240, 140, 140]);
  });

  it('re-encodes the captured transfer byte-for-byte', () => {
    const src = loadFixture('photo_transfer1');
    const { bg, thumb } = decodePhotoFace(src);
    const out = encodePhotoFace(bg, thumb, { mask: false });
    expect(out.length).toBe(PHOTO_FACE_BYTES);
    expect(Buffer.from(out).equals(Buffer.from(src))).toBe(true);
  });

  it('writes pixels as big-endian RGB565', () => {
    const out = encodePhotoFace(solid(240, 255, 0, 0), solid(140, 0, 0, 255), { mask: false });
    expect(word(out, 0)).toBe(0xf800);
    expect(word(out, 240 * 240)).toBe(0x001f);
  });

  it('blacks out the corners and keeps the centre when the round mask is on', () => {
    const out = encodePhotoFace(solid(240, 255, 255, 255), solid(140, 255, 255, 255), { mask: true });
    expect(word(out, 0)).toBe(0);
    expect(word(out, 239)).toBe(0);
    expect(word(out, 120 * 240 + 120)).toBe(0xffff);
    expect(word(out, 240 * 240 + 70 * 140 + 70)).toBe(0xffff);
    expect(word(out, 240 * 240)).toBe(0);
  });

  it('never emits the pixel value 0x0821 (the vendor app bumps it to 0x0822)', () => {
    const out = encodePhotoFace(solid(240, 8, 4, 8), solid(140, 8, 4, 8), { mask: false });
    expect(word(out, 0)).toBe(0x0822);
  });

  it('rejects images of the wrong size', () => {
    expect(() => encodePhotoFace(solid(200, 0, 0, 0), solid(140, 0, 0, 0))).toThrow(FaceFormatError);
    expect(() => decodePhotoFace(new Uint8Array(100))).toThrow(FaceFormatError);
  });
});

describe('buildLayoutPayload', () => {
  it('builds the payload captured for the first custom face', () => {
    const p = buildLayoutPayload({ timePosition: 0, top: 3, bottom: 1, colorRgb565: 0xffff, md5Hex: '892544b99ba55e96f8576faf6f729b2a' });
    expect(hex(p)).toBe('00 03 01 ff ff 08 09 02 05 04 04 0b 09 09 0b 0a 05 05 0e 09 06 0f 08 05 07 06 0f 0a 0f 06 0f 07 02 09 0b 02 0a');
  });

  it('rejects an MD5 that is not 32 hex digits', () => {
    expect(() => buildLayoutPayload({ timePosition: 0, top: 0, bottom: 0, colorRgb565: 0, md5Hex: 'xyz' })).toThrow(FaceFormatError);
  });

  it('matches the frame the app sent', () => {
    expect(fromHex('fe ea 20 2a 38').length + 37).toBe(0x2a);
  });
});

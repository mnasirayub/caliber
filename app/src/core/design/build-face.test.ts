import { describe, expect, it } from 'vitest';
import { Rgba } from '../face/photo-face';
import { FaceFormatError } from '../face/rle-image';
import { decodeStoreFace, encodeStoreFace } from '../face/store-face';
import { FACE_SIZE, renderStoreFace } from '../render/render-face';
import { FakeWatch } from '../sim/fake-watch';
import { loadFixture } from '../testing/fixtures';
import { sendStoreFace } from '../transfer/file-transfer';
import { Link } from '../transport/link';
import { FaceParts, buildStoreFace, rgbaToPixels } from './build-face';

function rgba(w: number, h: number, r: number, g: number, b: number, a = 255): Rgba {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([r, g, b, a], i * 4);
  return { w, h, data };
}
const font = (w: number, h: number, r: number, g: number, b: number) => Array.from({ length: 10 }, () => rgba(w, h, r, g, b));
const minimal = (): FaceParts => ({
  background: rgba(240, 240, 0, 0, 0),
  thumbnail: rgba(140, 140, 0, 0, 0),
  fonts: [font(20, 30, 255, 255, 255)],
  elements: [{ kind: 'time', fonts: [0, 0, 0, 0], positions: [{ x: 60, y: 100 }, { x: 82, y: 100 }, { x: 118, y: 100 }, { x: 140, y: 100 }] }],
});
const state = { time: new Date(2026, 11, 24, 21, 37, 5), steps: 9249, heartRate: 90, kcal: 479, battery: 81 };

describe('rgbaToPixels', () => {
  it('keeps alpha and converts colour to RGB565', () => {
    const p = rgbaToPixels(rgba(1, 1, 255, 0, 0, 128));
    expect(Array.from(p.data)).toEqual([128, 0xf8, 0x00]);
  });

  it('stores fully transparent pixels as zero so they compress to nothing', () => {
    expect(Array.from(rgbaToPixels(rgba(2, 1, 200, 100, 50, 0)).data)).toEqual([0, 0, 0, 0, 0, 0]);
  });
});

describe('buildStoreFace', () => {
  it('produces a file that decodes back to the same elements, with the vendor placeholder first', () => {
    const face = decodeStoreFace(encodeStoreFace(buildStoreFace(minimal())));
    expect(face.version).toBe(0x23);
    expect(face.elements.map((e) => e.kind)).toEqual(['placeholder', 'image', 'time']);
    expect(face.fonts.length).toBe(1);
  });

  it('writes the first placeholder entry the way Heat Racing does', () => {
    const ours = decodeStoreFace(encodeStoreFace(buildStoreFace(minimal()))).layout!;
    const vendor = decodeStoreFace(loadFixture('heat_racing')).layout!;
    const firstElementEntry = (l: typeof ours, fonts: number) => l.entries[fonts * 10];
    const o = firstElementEntry(ours, 1), v = firstElementEntry(vendor, 3);
    expect([o.w, o.h]).toEqual([v.w, v.h]);
    // vendor: value = thumbnail offset - offset of the first image (the background)
    expect(v.off).toBe(vendor.thumbnailOffset - vendor.entries[3 * 10 + 1].off);
    expect(o.off).toBe(ours.thumbnailOffset - ours.entries[1 * 10 + 1].off);
  });

  it('renders the time from the supplied font at the supplied positions', () => {
    const out = renderStoreFace(buildStoreFace(minimal()), state);
    const px = (x: number, y: number) => Array.from(out.subarray((y * FACE_SIZE + x) * 4, (y * FACE_SIZE + x) * 4 + 3));
    expect(px(65, 110)).toEqual([255, 255, 255]); // inside the hour tens digit
    expect(px(10, 10)).toEqual([0, 0, 0]);
  });

  it('puts a no-data glyph record before heart rate, like vendor faces do', () => {
    const parts = minimal();
    parts.elements.push({ kind: 'heartRate', font: 0, align: 2, x: 120, y: 200 });
    const kinds = buildStoreFace(parts).elements.map((e) => e.kind);
    expect(kinds).toEqual(['placeholder', 'image', 'time', 'placeholder', 'heartRate']);
  });

  it('is accepted by the transfer validator and the simulated watch', async () => {
    const parts = minimal();
    parts.elements.push({ kind: 'steps', font: 0, align: 2, x: 120, y: 160 }, { kind: 'day', font: 0, positions: [{ x: 10, y: 10 }, { x: 32, y: 10 }] });
    const bytes = encodeStoreFace(buildStoreFace(parts));
    const watch = new FakeWatch();
    await sendStoreFace(new Link(watch), 900001, bytes);
    expect(watch.storeFaceId).toBe(900001);
    expect(Buffer.from(watch.storeFace!).equals(Buffer.from(bytes))).toBe(true);
  });

  it('keeps a plain face tiny', () => {
    expect(encodeStoreFace(buildStoreFace(minimal())).length).toBeLessThan(8000);
  });

  it('rejects more than four fonts', () => {
    const parts = minimal();
    parts.fonts = [0, 1, 2, 3, 4].map(() => font(5, 5, 1, 1, 1));
    expect(() => buildStoreFace(parts)).toThrow(/four fonts/);
  });

  it('rejects an element that uses a font that does not exist', () => {
    const parts = minimal();
    parts.elements.push({ kind: 'steps', font: 2, align: 0, x: 0, y: 0 });
    expect(() => buildStoreFace(parts)).toThrow(FaceFormatError);
  });

  it('rejects a digit placed off the screen', () => {
    const parts = minimal();
    parts.elements[0] = { kind: 'time', fonts: [0, 0, 0, 0], positions: [{ x: 230, y: 100 }, { x: 82, y: 100 }, { x: 118, y: 100 }, { x: 140, y: 100 }] };
    expect(() => buildStoreFace(parts)).toThrow(/off the screen/);
  });

  it('rejects a background that is not 240x240 and a font whose digits differ in size', () => {
    expect(() => buildStoreFace({ ...minimal(), background: rgba(200, 240, 0, 0, 0) })).toThrow(FaceFormatError);
    const parts = minimal();
    parts.fonts[0][3] = rgba(9, 9, 0, 0, 0);
    expect(() => buildStoreFace(parts)).toThrow(/same size/);
  });

  it('requires 7 weekday images and 3 hands when those elements are present', () => {
    const parts = minimal();
    parts.elements.push({ kind: 'weekday', x: 0, y: 0, images: [rgba(10, 10, 1, 1, 1)] });
    expect(() => buildStoreFace(parts)).toThrow(/7/);
  });
});

describe('two-digit elements (seconds, day, month)', () => {
  const twoFonts = (): FaceParts => {
    const parts = minimal();
    parts.fonts.push(font(8, 12, 0, 255, 0));
    parts.elements.push({ kind: 'day', font: 1, positions: [{ x: 10, y: 10 }, { x: 20, y: 10 }] });
    return parts;
  };

  it('draws the second digit with the same font as the first: the watch reads one font per digit', () => {
    const face = decodeStoreFace(encodeStoreFace(buildStoreFace(twoFonts())));
    const day = face.elements.find((e) => e.kind === 'day');
    expect(day).toMatchObject({ font: 1, unitsFont: 1 });
  });

  it('matches every vendor face, where both digits always name the same font', () => {
    for (const name of ['heat_racing', 'lunar_drift'] as const) {
      for (const e of decodeStoreFace(loadFixture(name)).elements) {
        if (e.kind === 'seconds' || e.kind === 'day' || e.kind === 'month') expect(e.unitsFont).toBe(e.font);
      }
    }
  });

  it('renders the units digit with its own font', () => {
    const face = buildStoreFace(twoFonts());
    const day = face.elements.find((e) => e.kind === 'day');
    if (day?.kind !== 'day') throw new Error('no day element');
    day.unitsFont = 0; // the big white time font, as the first build sent to the real watch did by mistake
    const frame = renderStoreFace(face, state);
    const at = (x: number, y: number) => Array.from(frame.slice((y * FACE_SIZE + x) * 4, (y * FACE_SIZE + x) * 4 + 3));
    expect(at(12, 12)).toEqual([0, 255, 0]);
    expect(at(22, 12)).toEqual([255, 255, 255]);
  });
});

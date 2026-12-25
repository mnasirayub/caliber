import { describe, expect, it } from 'vitest';
import { decodeStoreFace, FaceElement } from '../face/store-face';
import { Pixels } from '../face/rle-image';
import { loadFixture, loadStoreSamples } from '../testing/fixtures';
import { FACE_SIZE, WatchState, renderStoreFace } from './render-face';

const state: WatchState = { time: new Date(2022, 8, 28, 10, 9, 30), steps: 16358, heartRate: 102, kcal: 785, battery: 100 };

/** What a glyph pixel looks like once drawn over an opaque black screen. */
function expected(glyph: Pixels, gx: number, gy: number, under: [number, number, number]): [number, number, number] {
  const i = (gy * glyph.w + gx) * 3;
  const a = glyph.data[i] / 255;
  const v = (glyph.data[i + 1] << 8) | glyph.data[i + 2];
  const r5 = v >> 11, g6 = (v >> 5) & 63, b5 = v & 31;
  const rgb = [(r5 << 3) | (r5 >> 2), (g6 << 2) | (g6 >> 4), (b5 << 3) | (b5 >> 2)];
  return rgb.map((c, k) => Math.round(c * a + under[k] * (1 - a))) as [number, number, number];
}
const at = (img: Uint8Array, x: number, y: number): [number, number, number] => {
  const i = (y * FACE_SIZE + x) * 4;
  return [img[i], img[i + 1], img[i + 2]];
};
const find = <K extends FaceElement['kind']>(els: FaceElement[], kind: K) => els.find((e) => e.kind === kind) as Extract<FaceElement, { kind: K }>;

describe('renderStoreFace', () => {
  const heat = decodeStoreFace(loadFixture('heat_racing'));

  it('produces a 240x240 opaque RGBA image', () => {
    const out = renderStoreFace(heat, state);
    expect(out.length).toBe(FACE_SIZE * FACE_SIZE * 4);
    expect(out[3]).toBe(255);
    expect(out[(120 * FACE_SIZE + 120) * 4 + 3]).toBe(255);
  });

  it('shows the background where nothing is drawn over it', () => {
    const out = renderStoreFace(heat, state);
    const bg = find(heat.elements, 'image').image;
    expect(at(out, 20, 120)).toEqual(expected(bg, 20, 120, [0, 0, 0]));
  });

  it('draws the hour tens digit "1" of 10:09 from the hour font at its position', () => {
    const out = renderStoreFace(heat, state);
    const time = find(heat.elements, 'time');
    const bg = find(heat.elements, 'image').image;
    const glyph = heat.fonts[time.fonts[0]].digits[1];
    const { x, y } = time.positions[0];
    for (const [gx, gy] of [[20, 10], [20, 26], [25, 40]]) {
      const under = expected(bg, x + gx, y + gy, [0, 0, 0]);
      expect(at(out, x + gx, y + gy)).toEqual(expected(glyph, gx, gy, under));
    }
  });

  it('draws the minute ones digit "9" of 10:09 from the minute font', () => {
    const out = renderStoreFace(heat, state);
    const time = find(heat.elements, 'time');
    const bg = find(heat.elements, 'image').image;
    const glyph = heat.fonts[time.fonts[3]].digits[9];
    const { x, y } = time.positions[3];
    const under = expected(bg, x + 20, y + 26, [0, 0, 0]);
    expect(at(out, x + 20, y + 26)).toEqual(expected(glyph, 20, 26, under));
  });

  it('changes when the minute changes', () => {
    const a = renderStoreFace(heat, state);
    const b = renderStoreFace(heat, { ...state, time: new Date(2022, 8, 28, 10, 10, 30) });
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(false);
  });

  it('draws analog hands unrotated at 12:00:00', () => {
    const analog = decodeStoreFace(loadStoreSamples().find((s) => s.name === 'face_7605')!.bytes);
    const out = renderStoreFace(analog, { ...state, time: new Date(2022, 8, 28, 12, 0, 0) });
    const second = analog.elements.filter((e) => e.kind === 'hand').find((h) => h.kind === 'hand' && h.which === 2);
    if (second?.kind !== 'hand') throw new Error('no second hand');
    // an opaque pixel of the second hand shows exactly where the file places it
    let checked = 0;
    for (let gy = 0; gy < second.image.h && checked < 3; gy += 7) {
      for (let gx = 0; gx < second.image.w; gx++) {
        if (second.image.data[(gy * second.image.w + gx) * 3] !== 255) continue;
        expect(at(out, second.x + gx, second.y + gy)).toEqual(expected(second.image, gx, gy, [0, 0, 0]));
        checked++;
        break;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('moves the second hand when the second changes', () => {
    const analog = decodeStoreFace(loadStoreSamples().find((s) => s.name === 'face_7605')!.bytes);
    const a = renderStoreFace(analog, { ...state, time: new Date(2022, 8, 28, 12, 0, 0) });
    const b = renderStoreFace(analog, { ...state, time: new Date(2022, 8, 28, 12, 0, 15) });
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(false);
  });

  it.each(loadStoreSamples().map((s) => [s.name, s.bytes] as const))('renders vendor face %s without throwing', (_n, bytes) => {
    expect(renderStoreFace(decodeStoreFace(bytes), state).length).toBe(FACE_SIZE * FACE_SIZE * 4);
  });
});

import { describe, expect, it } from 'vitest';
import { loadFixture, loadStoreSamples } from '../testing/fixtures';
import { FaceFormatError } from './rle-image';
import { decodeStoreFace, encodeStoreFace, FaceElement } from './store-face';

const kinds = (els: FaceElement[]) => els.map((e) => e.kind);

describe('decodeStoreFace', () => {
  it('reads the header, fonts and thumbnail of Heat Racing', () => {
    const face = decodeStoreFace(loadFixture('heat_racing'));
    expect(face.version).toBe(0x23);
    expect(face.fonts.length).toBe(3);
    expect(face.fonts.map((f) => [f.digits[0].w, f.digits[0].h])).toEqual([[41, 53], [41, 53], [6, 10]]);
    expect([face.thumbnail.w, face.thumbnail.h]).toEqual([140, 140]);
  });

  it('reads the elements of Heat Racing in file order', () => {
    const face = decodeStoreFace(loadFixture('heat_racing'));
    expect(kinds(face.elements)).toEqual([
      'placeholder', 'image', 'time', 'batteryPicture', 'placeholder',
      'heartRate', 'kcal', 'day', 'month', 'steps', 'weekday',
    ]);
  });

  it('reads the four time-digit positions and fonts of Heat Racing', () => {
    const time = decodeStoreFace(loadFixture('heat_racing')).elements.find((e) => e.kind === 'time');
    if (time?.kind !== 'time') throw new Error('no time element');
    expect(time.positions).toEqual([{ x: 73, y: 37 }, { x: 123, y: 37 }, { x: 73, y: 100 }, { x: 123, y: 100 }]);
    expect(time.fonts).toEqual([1, 1, 0, 0]);
  });

  it('reads the background as a 240x240 image at 0,0', () => {
    const bg = decodeStoreFace(loadFixture('heat_racing')).elements.find((e) => e.kind === 'image');
    if (bg?.kind !== 'image') throw new Error('no image element');
    expect([bg.x, bg.y, bg.image.w, bg.image.h]).toEqual([0, 0, 240, 240]);
  });

  it('reads the three hands of an analog face with their pivot', () => {
    const analog = loadStoreSamples().find((s) => s.name === 'face_7605')!;
    const hands = decodeStoreFace(analog.bytes).elements.filter((e) => e.kind === 'hand');
    expect(hands.map((h) => (h.kind === 'hand' ? [h.which, h.pivotX, h.pivotY] : null))).toEqual([
      [0, 121, 121], [1, 121, 121], [2, 121, 121],
    ]);
  });

  it('throws FaceFormatError for garbage', () => {
    expect(() => decodeStoreFace(new Uint8Array(64).fill(0x5a))).toThrow(FaceFormatError);
  });

  it('throws FaceFormatError for a file cut in the middle', () => {
    expect(() => decodeStoreFace(loadFixture('heat_racing').subarray(0, 30000))).toThrow(FaceFormatError);
  });

  it('throws FaceFormatError for an empty file', () => {
    expect(() => decodeStoreFace(new Uint8Array(0))).toThrow(FaceFormatError);
  });
});

describe('encodeStoreFace', () => {
  // Safety gate from the design: before any self-made file may go to the watch,
  // the encoder must reproduce every vendor file exactly.
  it.each(loadStoreSamples().map((s) => [s.name, s.bytes] as const))('reproduces vendor file %s byte-for-byte', (_name, bytes) => {
    const out = encodeStoreFace(decodeStoreFace(bytes));
    expect(out.length).toBe(bytes.length);
    expect(Buffer.from(out).equals(Buffer.from(bytes))).toBe(true);
  });

  it('lays out a face with no layout hints in the vendor pattern and decodes back to the same content', () => {
    const src = decodeStoreFace(loadFixture('heat_racing'));
    const fresh = { ...src, layout: undefined };
    const out = encodeStoreFace(fresh);
    const back = decodeStoreFace(out);
    expect(kinds(back.elements)).toEqual(kinds(src.elements));
    expect(back.fonts.length).toBe(3);
    expect(back.thumbnail.data).toEqual(src.thumbnail.data);
    const bgA = src.elements[1], bgB = back.elements[1];
    if (bgA.kind !== 'image' || bgB.kind !== 'image') throw new Error('no background');
    expect(bgB.image.data).toEqual(bgA.image.data);
    expect(out.length % 4).toBe(0);
    expect(out.length).toBeLessThanOrEqual(loadFixture('heat_racing').length + 16);
  });
});

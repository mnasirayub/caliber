/**
 * Regression tests for the findings of the phase 1 review (2026-12-24).
 * Each one failed before its fix.
 */
import { describe, expect, it } from 'vitest';
import { buildStoreFace, FaceParts } from './design/build-face';
import { Rgba } from './face/photo-face';
import { FaceFormatError } from './face/rle-image';
import { decodeStoreFace, encodeStoreFace, StoreFace } from './face/store-face';
import { FaceValidationError, validateStoreFace } from './face/validate';
import { crc16 } from './protocol/crc16';
import { ForbiddenOpcodeError, buildFrame } from './protocol/frame';
import { Reassembler } from './protocol/reassembler';
import { FakeWatch } from './sim/fake-watch';
import { fromHex, loadFixture, loadStoreSamples } from './testing/fixtures';
import { TransferError, sendStoreFace } from './transfer/file-transfer';
import { Link } from './transport/link';

const rgba = (w: number, h: number, v = 0): Rgba => ({ w, h, data: new Uint8Array(w * h * 4).fill(v) });
const parts = (): FaceParts => ({
  background: rgba(240, 240, 255),
  thumbnail: rgba(140, 140, 255),
  fonts: [Array.from({ length: 10 }, () => rgba(10, 14, 255))],
  elements: [{ kind: 'time', fonts: [0, 0, 0, 0], positions: [{ x: 10, y: 10 }, { x: 30, y: 10 }, { x: 60, y: 10 }, { x: 80, y: 10 }] }],
});
const good = () => buildStoreFace(parts());
const heat = () => decodeStoreFace(loadFixture('heat_racing'));

describe('validateStoreFace (gate before anything is sent to the watch)', () => {
  it.each(loadStoreSamples().filter((s) => decodeStoreFace(s.bytes).version === 0x23).map((s) => [s.name, s.bytes] as const))(
    'accepts vendor face %s',
    (_n, bytes) => {
      expect(() => validateStoreFace(bytes)).not.toThrow();
    },
  );

  it('accepts a face made by the builder', () => {
    expect(() => validateStoreFace(encodeStoreFace(good()))).not.toThrow();
  });

  it('rejects a file whose version is not 0x23', () => {
    const bytes = encodeStoreFace(good());
    bytes[0] = 0x99;
    expect(() => validateStoreFace(bytes)).toThrow(FaceValidationError);
  });

  it('rejects a face without a 240x240 background at 0,0', () => {
    const face = good();
    face.elements.splice(1, 1);
    expect(() => validateStoreFace(encodeStoreFace(face))).toThrow(/background/);
  });

  it('rejects an element that uses a font the file does not contain', () => {
    const face = good();
    const time = face.elements[2];
    if (time.kind !== 'time') throw new Error('unexpected');
    time.fonts = [3, 0, 0, 0];
    expect(() => validateStoreFace(encodeStoreFace(face))).toThrow(/font/);
  });

  it('rejects a digit placed outside the screen', () => {
    const face = good();
    const time = face.elements[2];
    if (time.kind !== 'time') throw new Error('unexpected');
    time.positions[0] = { x: 235, y: 10 };
    expect(() => validateStoreFace(encodeStoreFace(face))).toThrow(/screen/);
  });

  it('rejects a file over the size limit it is given', () => {
    expect(() => validateStoreFace(encodeStoreFace(good()), { maxSize: 100 })).toThrow(/100/);
  });

  it('is what sendStoreFace applies: an invalid face never reaches the watch', async () => {
    const face = good();
    face.elements.splice(1, 1);
    const watch = new FakeWatch();
    await expect(sendStoreFace(new Link(watch), 1, encodeStoreFace(face))).rejects.toThrow(TransferError);
    expect(watch.commandLog.length).toBe(0);
  });
});

describe('encodeStoreFace guards', () => {
  it('throws instead of wrapping a negative or oversized position', () => {
    const neg = good();
    const t = neg.elements[2];
    if (t.kind !== 'time') throw new Error('unexpected');
    t.positions[0] = { x: -5, y: 10 };
    expect(() => encodeStoreFace(neg)).toThrow(FaceFormatError);
    const big = good();
    const t2 = big.elements[2];
    if (t2.kind !== 'time') throw new Error('unexpected');
    t2.positions[0] = { x: 70000, y: 10 };
    expect(() => encodeStoreFace(big)).toThrow(FaceFormatError);
  });

  it('throws on a font index that does not fit in a byte', () => {
    const face = good();
    const t = face.elements[2];
    if (t.kind !== 'time') throw new Error('unexpected');
    t.fonts = [300, 0, 0, 0];
    expect(() => encodeStoreFace(face)).toThrow(FaceFormatError);
  });

  it('throws a FaceFormatError for an unknown element kind', () => {
    const face = good();
    (face.elements as unknown[]).push({ kind: 'weather', x: 1, y: 1 });
    expect(() => encodeStoreFace(face)).toThrow(FaceFormatError);
  });

  it('refuses to lay out a new face with a version other than 0x23', () => {
    expect(() => encodeStoreFace({ ...good(), version: 0x0a })).toThrow(/0x23/);
  });

  it('refuses to write a decoded vendor face back in place after one of its pictures changed', () => {
    const face = heat();
    const bg = face.elements[1];
    if (bg.kind !== 'image') throw new Error('unexpected');
    for (let i = 0; i < bg.image.data.length; i++) bg.image.data[i] = (i * 37) & 0xff;
    expect(() => encodeStoreFace(face)).toThrow(/layout/);
  });

  it('encodes an edited vendor face correctly once its layout is cleared', () => {
    const face: StoreFace = { ...heat(), layout: undefined };
    const digit = face.fonts[0].digits[4];
    for (let i = 0; i < digit.data.length; i += 3) digit.data.set([255, (i * 7) & 0xff, (i * 13) & 0xff], i);
    const back = decodeStoreFace(encodeStoreFace(face));
    expect(back.fonts[0].digits[4].data).toEqual(digit.data);
    expect(back.fonts[0].digits[5].data).toEqual(face.fonts[0].digits[5].data);
  });

  it.each(['face_26336', 'face_7603', 'face_7605'])('lays out vendor face %s afresh exactly as the vendor did', (name) => {
    const bytes = loadStoreSamples().find((s) => s.name === name)!.bytes;
    const out = encodeStoreFace({ ...decodeStoreFace(bytes), layout: undefined });
    expect(Buffer.from(out).equals(Buffer.from(bytes))).toBe(true);
  });
});

describe('decodeStoreFace limits', () => {
  it('rejects an image entry larger than the screen instead of allocating for it', () => {
    const bytes = loadFixture('heat_racing').slice();
    const view = new DataView(bytes.buffer);
    const firstFontEntry = 16 + 3;
    view.setUint16(firstFontEntry + 4, 63500, true);
    view.setUint16(firstFontEntry + 6, 800, true);
    expect(() => decodeStoreFace(bytes)).toThrow(FaceFormatError);
  });

  it('rejects an image entry that points at something that is not an image', () => {
    const bytes = loadFixture('heat_racing').slice();
    const view = new DataView(bytes.buffer);
    view.setUint32(16 + 3, 40, true); // first font digit now points into the header
    expect(() => decodeStoreFace(bytes)).toThrow(FaceFormatError);
  });
});

describe('buildFrame allowlist', () => {
  it('cannot be bypassed with a plain array whose first value wraps to the bind sub-command', () => {
    expect(() => buildFrame(0x77, [0x104, 1, 2] as unknown as Uint8Array)).toThrow(ForbiddenOpcodeError);
  });

  it('refuses sub-commands that were never seen on this watch, such as clearing contacts', () => {
    expect(() => buildFrame(0xf2, fromHex('ef'))).toThrow(ForbiddenOpcodeError);
    expect(() => buildFrame(0xb4, fromHex('04 01 00 00 00'))).toThrow(ForbiddenOpcodeError);
    expect(() => buildFrame(0xb4, fromHex('11 ef 65 00 00'))).not.toThrow();
    expect(() => buildFrame(0xbb, fromHex('07 00 50 46 00 00'))).not.toThrow();
  });
});

describe('Reassembler recovery', () => {
  it('does not accept a header whose version byte is not one the watch uses', () => {
    const r = new Reassembler();
    expect(r.push(fromHex('fe ea 00 05 74 fe ea 20 05 29')).map((f) => f.op)).toEqual([0x29]);
  });

  it('drops a stale partial frame instead of letting it swallow the next reply', () => {
    let now = 0;
    const r = new Reassembler(() => now);
    expect(r.push(fromHex('fe ea 21 ff 01 02 03'))).toEqual([]);
    now = 5000;
    expect(r.push(fromHex('fe ea 20 06 29 07')).map((f) => f.op)).toEqual([0x29]);
  });
});

describe('transfer guards', () => {
  it('refuses a second transfer while one is running on the same link', async () => {
    const watch = new FakeWatch();
    const link = new Link(watch);
    const file = loadFixture('heat_racing');
    const first = sendStoreFace(link, 26095, file);
    await expect(sendStoreFace(link, 26095, file)).rejects.toThrow(/already/);
    await first;
    expect(watch.bulkWriteSizes.reduce((a, b) => a + b, 0)).toBe(file.length);
  });

  it('does not treat a checksum frame as success before all data was served', async () => {
    const watch = new FakeWatch({ earlyChecksum: crc16(loadFixture('heat_racing')) });
    await expect(sendStoreFace(new Link(watch), 26095, loadFixture('heat_racing'))).rejects.toThrow(TransferError);
    expect(watch.storeFace).toBeNull();
  });

  it('does not expose the raw transport, so nothing can skip the opcode allowlist', () => {
    const link = new Link(new FakeWatch()) as unknown as Record<string, unknown>;
    expect(link['transport']).toBeUndefined();
  });
});

describe('validateStoreFace: fonts of two-digit elements', () => {
  it('rejects a units digit that names a font the file does not contain', () => {
    const parts: FaceParts = {
      background: { w: 240, h: 240, data: new Uint8Array(240 * 240 * 4).fill(255) },
      thumbnail: { w: 140, h: 140, data: new Uint8Array(140 * 140 * 4).fill(255) },
      fonts: [Array.from({ length: 10 }, () => ({ w: 8, h: 12, data: new Uint8Array(8 * 12 * 4).fill(255) }))],
      elements: [{ kind: 'day', font: 0, positions: [{ x: 10, y: 10 }, { x: 20, y: 10 }] }],
    };
    const face = buildStoreFace(parts);
    const day = face.elements.find((e) => e.kind === 'day');
    if (day?.kind !== 'day') throw new Error('no day element');
    day.unitsFont = 3;
    expect(() => validateStoreFace(encodeStoreFace(face))).toThrow(FaceValidationError);
  });
});

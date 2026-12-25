/**
 * Container of the vendor "store" watch face file (LUNA PRO, 240x240, template 76).
 * Field-by-field description: re/analysis/06-store-face-format.md.
 *
 * Layout: [16-byte header][font section][element records][padding][1x1 image][images...][1x1 image][thumbnail]
 */
import { FaceFormatError, Pixels, decodeRleImage, encodeRleImage } from './rle-image';

export interface Point {
  x: number;
  y: number;
}

/** Ten digit images, 0 to 9. */
export interface Font {
  digits: Pixels[];
}

export type FaceElement =
  /** Vendor files start with one of these (image null); later ones carry a glyph the size of a small digit. Meaning not confirmed. */
  | { kind: 'placeholder'; image: Pixels | null }
  /** Static picture: the background, or an overlay such as the centre cap of an analog face. */
  | { kind: 'image'; x: number; y: number; image: Pixels }
  /** Analog hand drawn pointing up; which: 0 hour, 1 minute, 2 second. Pivot 0xFFFF means "screen centre" in old files. */
  | { kind: 'hand'; which: number; x: number; y: number; image: Pixels; pivotX: number; pivotY: number }
  /** Hour tens, hour ones, minute tens, minute ones: a font index and a position for each. */
  | { kind: 'time'; fonts: number[]; positions: Point[]; reserved: Uint8Array }
  | { kind: 'seconds' | 'day' | 'month'; font: number; /** Font of the second digit. Vendor faces always repeat `font` here. */ unitsFont: number; positions: Point[] }
  | { kind: 'weekday'; variant: number; x: number; y: number; images: (Pixels | null)[] }
  | { kind: 'monthName'; x: number; y: number; images: (Pixels | null)[] }
  | { kind: 'steps' | 'heartRate' | 'kcal'; font: number; align: number; x: number; y: number; reserved: Uint8Array }
  | { kind: 'batteryNumber'; font: number; align: number; x: number; y: number }
  | { kind: 'batteryPicture'; a: number; b: number; x: number; y: number; images: (Pixels | null)[] };

export type ElementKind = FaceElement['kind'];

/** Where the bytes of a decoded vendor file sat, so that it can be written back identically. */
export interface FaceLayout {
  length: number;
  /** Raw (offset, width, height) of every image entry, in file order. */
  entries: { off: number; w: number; h: number; len: number }[];
  thumbnailOffset: number;
  /** Byte ranges not covered by the header, records, referenced images or thumbnail (alignment padding, the spare 1x1 images). */
  gaps: { at: number; bytes: Uint8Array }[];
}

export interface StoreFace {
  version: number;
  fonts: Font[];
  elements: FaceElement[];
  thumbnail: Pixels;
  layout?: FaceLayout;
}

export const DEFAULT_VERSION = 0x23;
export const THUMBNAIL_SIZE = 140;
const HEADER_LENGTH = 16;
const ENTRY_LENGTH = 8;
const DIGITS = 10;
/** No picture in a face is larger than the screen. */
export const MAX_IMAGE_SIDE = 240;

/** type byte, payload bytes, image entries, bytes after the entries */
const RECORDS: Record<number, { kind: ElementKind; payload: number; images: number; post: number }> = {
  0x00: { kind: 'image', payload: 4, images: 1, post: 0 },
  0x02: { kind: 'time', payload: 32, images: 0, post: 0 },
  0x04: { kind: 'weekday', payload: 5, images: 7, post: 0 },
  0x06: { kind: 'heartRate', payload: 24, images: 0, post: 0 },
  0x07: { kind: 'steps', payload: 24, images: 0, post: 0 },
  0x09: { kind: 'kcal', payload: 15, images: 0, post: 0 },
  0x0a: { kind: 'hand', payload: 5, images: 1, post: 4 },
  0x0d: { kind: 'day', payload: 10, images: 0, post: 0 },
  0x0e: { kind: 'monthName', payload: 4, images: 24, post: 0 },
  0x0f: { kind: 'month', payload: 10, images: 0, post: 0 },
  0x12: { kind: 'batteryPicture', payload: 6, images: 11, post: 0 },
  0x15: { kind: 'batteryNumber', payload: 6, images: 0, post: 0 },
  0x18: { kind: 'seconds', payload: 10, images: 0, post: 0 },
  0x23: { kind: 'placeholder', payload: 0, images: 1, post: 0 },
};
const TYPE_OF = Object.fromEntries(Object.entries(RECORDS).map(([t, r]) => [r.kind, Number(t)])) as Record<ElementKind, number>;

/** The 1x1 transparent image vendor files keep before the image data and before the thumbnail. */
const ONE_BY_ONE = new Uint8Array([0x04, 0x00, 0x80, 0x00, 0x01, 0x00, 0x00, 0x00]);

class Reader {
  constructor(readonly b: Uint8Array) {}
  private need(o: number, n: number): void {
    if (o < 0 || o + n > this.b.length) throw new FaceFormatError(`file is too short (need ${n} bytes at ${o})`);
  }
  u8(o: number): number {
    this.need(o, 1);
    return this.b[o];
  }
  u16(o: number): number {
    this.need(o, 2);
    return this.b[o] | (this.b[o + 1] << 8);
  }
  u32(o: number): number {
    this.need(o, 4);
    return (this.b[o] | (this.b[o + 1] << 8) | (this.b[o + 2] << 16) | (this.b[o + 3] << 24)) >>> 0;
  }
  bytes(o: number, n: number): Uint8Array {
    this.need(o, n);
    return this.b.slice(o, o + n);
  }
}

export function decodeStoreFace(file: Uint8Array): StoreFace {
  const r = new Reader(file);
  if (file.length < HEADER_LENGTH) throw new FaceFormatError('file is shorter than the header');
  const version = r.u16(0);
  const thumbnailOffset = r.u32(4);
  const thumbW = r.u16(8);
  const thumbH = r.u16(10);
  const fontOffset = r.u16(12);
  const elementOffset = r.u16(14);
  if (r.u16(2) !== 0xffff || thumbW !== THUMBNAIL_SIZE || thumbH !== THUMBNAIL_SIZE) {
    throw new FaceFormatError('not a store face file (bad header)');
  }
  if (thumbnailOffset >= file.length || elementOffset < HEADER_LENGTH || elementOffset >= thumbnailOffset) {
    throw new FaceFormatError('header offsets lie outside the file');
  }

  const covered: [number, number][] = [];
  const entries: FaceLayout['entries'] = [];
  /** Reads one image entry; returns null for an empty entry or one that does not point at an image. */
  const readImage = (o: number, opaqueAllowed = false): Pixels | null => {
    const e = { off: r.u32(o), w: r.u16(o + 4), h: r.u16(o + 6), len: 0 };
    entries.push(e);
    if (e.w === 0 || e.h === 0) return null;
    if (e.w > MAX_IMAGE_SIDE || e.h > MAX_IMAGE_SIDE) throw new FaceFormatError(`picture of ${e.w}x${e.h} is larger than the screen`);
    const looksLikeImage = e.off >= HEADER_LENGTH && e.off + 4 <= thumbnailOffset && (r.u32(e.off) & 0x1fffff) === e.h * 4;
    if (!looksLikeImage) {
      // only the leading placeholder record of vendor files carries an entry that is not a picture
      if (opaqueAllowed) return null;
      throw new FaceFormatError(`image entry at ${o} does not point at a picture`);
    }
    const { pixels, byteLength } = decodeRleImage(file, e.off, e.w, e.h);
    if (e.off + byteLength > thumbnailOffset) throw new FaceFormatError(`picture at ${e.off} runs into the thumbnail`);
    e.len = byteLength;
    covered.push([e.off, e.off + byteLength]);
    return pixels;
  };
  const required = (p: Pixels | null, what: string): Pixels => {
    if (!p) throw new FaceFormatError(`${what} has no image`);
    return p;
  };
  const point = (o: number): Point => ({ x: r.u16(o), y: r.u16(o + 2) });

  const fonts: Font[] = [];
  let pos: number;
  if (fontOffset !== 0) {
    pos = fontOffset;
    while (r.u8(pos) === 1 && r.u8(pos + 1) === 1) {
      if (r.u8(pos + 2) !== fonts.length) throw new FaceFormatError('font indexes are not consecutive');
      const digits: Pixels[] = [];
      for (let i = 0; i < DIGITS; i++) digits.push(required(readImage(pos + 3 + i * ENTRY_LENGTH), `font ${fonts.length} digit ${i}`));
      fonts.push({ digits });
      pos += 3 + DIGITS * ENTRY_LENGTH;
    }
    if (r.u16(pos) !== 0 || pos + 2 !== elementOffset) throw new FaceFormatError('font section does not end where the header says');
  }

  const elements: FaceElement[] = [];
  pos = elementOffset;
  while (r.u8(pos) === 1) {
    const spec = RECORDS[r.u8(pos + 1)];
    if (!spec) throw new FaceFormatError(`unknown element type 0x${r.u8(pos + 1).toString(16)} at offset ${pos}`);
    const p = pos + 2;
    const imagesAt = p + spec.payload;
    const images: (Pixels | null)[] = [];
    const leadingPlaceholder = spec.kind === 'placeholder' && elements.length === 0;
    for (let i = 0; i < spec.images; i++) images.push(readImage(imagesAt + i * ENTRY_LENGTH, leadingPlaceholder));
    const postAt = imagesAt + spec.images * ENTRY_LENGTH;
    r.bytes(p, spec.payload + spec.images * ENTRY_LENGTH + spec.post); // bounds check for the whole record
    switch (spec.kind) {
      case 'placeholder':
        elements.push({ kind: 'placeholder', image: images[0] });
        break;
      case 'image':
        elements.push({ kind: 'image', ...point(p), image: required(images[0], 'image element') });
        break;
      case 'hand':
        elements.push({
          kind: 'hand', which: r.u8(p), ...point(p + 1), image: required(images[0], 'hand'),
          pivotX: r.u16(postAt), pivotY: r.u16(postAt + 2),
        });
        break;
      case 'time':
        elements.push({
          kind: 'time', fonts: Array.from(r.bytes(p, 4)),
          positions: [0, 1, 2, 3].map((i) => point(p + 4 + i * 4)), reserved: r.bytes(p + 20, 12),
        });
        break;
      case 'seconds':
      case 'day':
      case 'month':
        elements.push({ kind: spec.kind, font: r.u8(p), unitsFont: r.u8(p + 1), positions: [point(p + 2), point(p + 6)] });
        break;
      case 'weekday':
        elements.push({ kind: 'weekday', variant: r.u8(p), ...point(p + 1), images });
        break;
      case 'monthName':
        elements.push({ kind: 'monthName', ...point(p), images });
        break;
      case 'steps':
      case 'heartRate':
      case 'kcal':
        elements.push({
          kind: spec.kind, font: r.u8(p), align: r.u8(p + 1), ...point(p + 2), reserved: r.bytes(p + 6, spec.payload - 6),
        });
        break;
      case 'batteryNumber':
        elements.push({ kind: 'batteryNumber', font: r.u8(p), align: r.u8(p + 1), ...point(p + 2) });
        break;
      case 'batteryPicture':
        elements.push({ kind: 'batteryPicture', a: r.u8(p), b: r.u8(p + 1), ...point(p + 2), images });
        break;
    }
    pos = postAt + spec.post;
  }
  covered.push([0, pos]);

  const thumb = decodeRleImage(file, thumbnailOffset, thumbW, thumbH);
  covered.push([thumbnailOffset, thumbnailOffset + thumb.byteLength]);

  covered.sort((a, b) => a[0] - b[0]);
  const gaps: FaceLayout['gaps'] = [];
  let at = 0;
  for (const [start, end] of covered) {
    if (start > at) gaps.push({ at, bytes: file.slice(at, start) });
    at = Math.max(at, end);
  }
  if (at < file.length) gaps.push({ at, bytes: file.slice(at) });

  return { version, fonts, elements, thumbnail: thumb.pixels, layout: { length: file.length, entries, thumbnailOffset, gaps } };
}

/** Images of an element in entry order. */
function elementImages(e: FaceElement): (Pixels | null)[] {
  switch (e.kind) {
    case 'placeholder':
    case 'image':
    case 'hand':
      return [e.image];
    case 'weekday':
    case 'monthName':
    case 'batteryPicture':
      return e.images;
    default:
      return [];
  }
}

class Writer {
  readonly bytes: number[] = [];
  private check(v: number, max: number): void {
    if (!Number.isInteger(v) || v < 0 || v > max) throw new FaceFormatError(`value ${v} does not fit the file format (0 to ${max})`);
  }
  u8(v: number): void {
    this.check(v, 0xff);
    this.bytes.push(v);
  }
  u16(v: number): void {
    this.check(v, 0xffff);
    this.bytes.push(v & 0xff, v >> 8);
  }
  u32(v: number): void {
    this.bytes.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
  }
  raw(b: Uint8Array | number[]): void {
    for (const v of b) this.u8(v);
  }
  get length(): number {
    return this.bytes.length;
  }
}

const sized = (b: Uint8Array, n: number): Uint8Array => {
  if (b.length !== n) throw new FaceFormatError(`reserved field must be ${n} bytes, got ${b.length}`);
  return b;
};

/** Header + font section + element records. Image entries are written as placeholders and patched afterwards. */
function writeRecords(face: StoreFace): { head: Writer; entryAt: number[]; images: (Pixels | null)[] } {
  const w = new Writer();
  const entryAt: number[] = [];
  const images: (Pixels | null)[] = [];
  const entry = (img: Pixels | null) => {
    entryAt.push(w.length);
    images.push(img);
    w.raw(new Array(ENTRY_LENGTH).fill(0));
  };
  const point = (p: Point) => {
    w.u16(p.x);
    w.u16(p.y);
  };

  w.u16(face.version);
  w.u16(0xffff);
  w.u32(0); // thumbnail offset, patched
  w.u16(face.thumbnail.w);
  w.u16(face.thumbnail.h);
  w.u16(face.fonts.length ? HEADER_LENGTH : 0);
  w.u16(HEADER_LENGTH + (face.fonts.length ? face.fonts.length * (3 + DIGITS * ENTRY_LENGTH) + 2 : 0));

  face.fonts.forEach((font, index) => {
    if (font.digits.length !== DIGITS) throw new FaceFormatError(`font ${index} must have 10 digits`);
    w.raw([1, 1, index]);
    font.digits.forEach(entry);
  });
  if (face.fonts.length) w.u16(0);

  for (const e of face.elements) {
    if (TYPE_OF[e.kind] === undefined) throw new FaceFormatError(`unknown element kind "${String((e as { kind: unknown }).kind)}"`);
    w.u8(1);
    w.u8(TYPE_OF[e.kind]);
    const expectedImages = RECORDS[TYPE_OF[e.kind]].images;
    const own = elementImages(e);
    if (own.length !== expectedImages) throw new FaceFormatError(`${e.kind} needs ${expectedImages} images, got ${own.length}`);
    switch (e.kind) {
      case 'placeholder':
        break;
      case 'image':
        point(e);
        break;
      case 'hand':
        w.u8(e.which);
        point(e);
        break;
      case 'time':
        if (e.fonts.length !== 4 || e.positions.length !== 4) throw new FaceFormatError('time needs 4 fonts and 4 positions');
        w.raw(e.fonts);
        e.positions.forEach(point);
        w.raw(sized(e.reserved, 12));
        break;
      case 'seconds':
      case 'day':
      case 'month':
        if (e.positions.length !== 2) throw new FaceFormatError(`${e.kind} needs 2 positions`);
        w.u8(e.font);
        w.u8(e.unitsFont);
        e.positions.forEach(point);
        break;
      case 'weekday':
        w.u8(e.variant);
        point(e);
        break;
      case 'monthName':
        point(e);
        break;
      case 'steps':
      case 'heartRate':
      case 'kcal':
        w.u8(e.font);
        w.u8(e.align);
        point(e);
        w.raw(sized(e.reserved, RECORDS[TYPE_OF[e.kind]].payload - 6));
        break;
      case 'batteryNumber':
        w.u8(e.font);
        w.u8(e.align);
        point(e);
        break;
      case 'batteryPicture':
        w.u8(e.a);
        w.u8(e.b);
        point(e);
        break;
    }
    own.forEach(entry);
    if (e.kind === 'hand') {
      w.u16(e.pivotX);
      w.u16(e.pivotY);
    }
  }
  return { head: w, entryAt, images };
}

function putEntry(out: Uint8Array, at: number, off: number, w: number, h: number): void {
  new DataView(out.buffer, out.byteOffset).setUint32(at, off, true);
  new DataView(out.buffer, out.byteOffset).setUint16(at + 4, w, true);
  new DataView(out.buffer, out.byteOffset).setUint16(at + 6, h, true);
}

export function encodeStoreFace(face: StoreFace): Uint8Array {
  if (face.thumbnail.w !== THUMBNAIL_SIZE || face.thumbnail.h !== THUMBNAIL_SIZE) {
    throw new FaceFormatError(`thumbnail must be ${THUMBNAIL_SIZE}x${THUMBNAIL_SIZE}`);
  }
  const { head, entryAt, images } = writeRecords(face);
  const thumbnail = encodeRleImage(face.thumbnail);
  return face.layout
    ? encodeWithLayout(face.layout, head, entryAt, images, thumbnail)
    : encodeFresh(face, head, entryAt, images, thumbnail);
}

/** Writes a decoded vendor file back exactly where everything was. */
function encodeWithLayout(layout: FaceLayout, head: Writer, entryAt: number[], images: (Pixels | null)[], thumbnail: Uint8Array): Uint8Array {
  if (layout.entries.length !== entryAt.length) {
    throw new FaceFormatError('face was changed after decoding; clear its layout to encode it afresh');
  }
  const out = new Uint8Array(layout.length);
  out.set(head.bytes, 0);
  new DataView(out.buffer).setUint32(4, layout.thumbnailOffset, true);
  entryAt.forEach((at, i) => {
    const e = layout.entries[i];
    putEntry(out, at, e.off, e.w, e.h);
    const img = images[i];
    if (!img) {
      if (e.len) throw new FaceFormatError(STALE_LAYOUT);
      return;
    }
    const encoded = encodeRleImage(img);
    if (img.w !== e.w || img.h !== e.h || encoded.length !== e.len) throw new FaceFormatError(STALE_LAYOUT);
    out.set(encoded, e.off);
  });
  if (layout.thumbnailOffset + thumbnail.length > layout.length) throw new FaceFormatError(STALE_LAYOUT);
  out.set(thumbnail, layout.thumbnailOffset);
  for (const g of layout.gaps) out.set(g.bytes, g.at);
  return out;
}

const STALE_LAYOUT = 'a picture of this face changed since it was decoded; clear its layout to encode it afresh';

const align4 = (n: number) => (n + 3) & ~3;

/**
 * Lays out a new face in the pattern most vendor files use (the one Heat Racing, proven on this watch, uses):
 * records, at least three zero bytes up to a 4-byte boundary, a 1x1 image, the images on 4-byte boundaries,
 * a second 1x1 image, the thumbnail.
 */
function encodeFresh(face: StoreFace, head: Writer, entryAt: number[], images: (Pixels | null)[], thumbnail: Uint8Array): Uint8Array {
  if (face.version !== DEFAULT_VERSION) throw new FaceFormatError('new faces are only written as format version 0x23');
  const dataStart = align4(head.length + 3) + ONE_BY_ONE.length;
  const encoded = images.map((img) => (img ? encodeRleImage(img) : null));
  // vendor files store the element pictures first (background leading), the digit sets after them
  const fontEntries = face.fonts.length * DIGITS;
  const order = [...encoded.keys()].slice(fontEntries).concat([...encoded.keys()].slice(0, fontEntries));
  const offsets: number[] = new Array(encoded.length).fill(0);
  let pos = dataStart;
  for (const i of order) {
    const e = encoded[i];
    if (!e) continue;
    offsets[i] = pos;
    pos = align4(pos + e.length);
  }
  const thumbnailOffset = pos + ONE_BY_ONE.length;
  const out = new Uint8Array(align4(thumbnailOffset + thumbnail.length));
  out.fill(0xff, dataStart); // vendor files pad between pictures with 0xFF
  out.set(head.bytes, 0);
  new DataView(out.buffer).setUint32(4, thumbnailOffset, true);
  out.set(ONE_BY_ONE, dataStart - ONE_BY_ONE.length);

  let firstPlaceholder = face.elements[0]?.kind === 'placeholder' && face.elements[0].image === null;
  const firstElementEntry = face.fonts.length * DIGITS;
  entryAt.forEach((at, i) => {
    const img = images[i];
    if (img && encoded[i]) {
      putEntry(out, at, offsets[i], img.w, img.h);
      out.set(encoded[i]!, offsets[i]);
    } else if (firstPlaceholder && i === firstElementEntry) {
      // vendor pattern: distance from the first 1x1 image to the second one, size 1x1
      putEntry(out, at, thumbnailOffset - dataStart, 1, 1);
      firstPlaceholder = false;
    }
  });
  out.set(ONE_BY_ONE, pos);
  out.set(thumbnail, thumbnailOffset);
  return out;
}

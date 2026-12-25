/**
 * The gate every store face passes before it may be sent to a watch.
 * It accepts only what vendor files for this watch look like, so that a bug in an editor or a generator
 * is stopped here instead of landing on real hardware.
 */
import { FaceFormatError, Pixels } from './rle-image';
import { DEFAULT_VERSION, FaceElement, StoreFace, decodeStoreFace, encodeStoreFace } from './store-face';

export class FaceValidationError extends FaceFormatError {}

export const SCREEN_SIZE = 240;
export const MAX_FACE_FONTS = 4;
export const DEFAULT_MAX_FACE_BYTES = 1_310_720;

const fail = (why: string): never => {
  throw new FaceValidationError(`this face cannot be sent: ${why}`);
};

function box(x: number, y: number, w: number, h: number, what: string): void {
  if (x < 0 || y < 0 || x + w > SCREEN_SIZE || y + h > SCREEN_SIZE) fail(`${what} lies outside the screen (x ${x}, y ${y}, ${w}x${h})`);
}

function checkElement(face: StoreFace, e: FaceElement, index: number): void {
  const glyph = (font: number, what: string): Pixels => face.fonts[font]?.digits[0] ?? fail(`${what} uses font ${font}, which the file does not contain`);
  const pictures = (images: (Pixels | null)[], x: number, y: number, required: number, what: string) => {
    images.forEach((img, i) => {
      if (!img) return i < required ? fail(`${what} is missing picture ${i}`) : undefined;
      box(x, y, img.w, img.h, what);
    });
  };
  switch (e.kind) {
    case 'placeholder':
      // leading record: no picture (most vendor files) or a 1x1 one (newer files); later ones always carry a glyph
      if (index === 0 ? e.image !== null && (e.image.w !== 1 || e.image.h !== 1) : e.image === null) {
        fail('placeholder records are not in the vendor arrangement');
      }
      return;
    case 'image':
      return box(e.x, e.y, e.image.w, e.image.h, 'a picture');
    case 'hand':
      if (e.which > 2) fail(`hand ${e.which} does not exist`);
      box(e.x, e.y, e.image.w, e.image.h, 'a hand');
      if (e.pivotX !== 0xffff || e.pivotY !== 0xffff) box(e.pivotX, e.pivotY, 1, 1, 'a hand pivot');
      return;
    case 'time':
      return e.positions.forEach((p, i) => {
        const g = glyph(e.fonts[i], 'the time');
        box(p.x, p.y, g.w, g.h, 'a time digit');
      });
    case 'seconds':
    case 'day':
    case 'month': {
      const glyphs = [glyph(e.font, e.kind), glyph(e.unitsFont, e.kind)];
      return e.positions.forEach((p, i) => box(p.x, p.y, glyphs[i].w, glyphs[i].h, `a ${e.kind} digit`));
    }
    case 'steps':
    case 'heartRate':
    case 'kcal':
    case 'batteryNumber':
      return box(e.x, e.y, 1, glyph(e.font, e.kind).h, e.kind);
    case 'weekday':
      return pictures(e.images, e.x, e.y, 7, 'the weekday');
    case 'monthName':
      return pictures(e.images, e.x, e.y, 12, 'the month name');
    case 'batteryPicture':
      return pictures(e.images, e.x, e.y, 11, 'the battery picture');
  }
}

/** Throws FaceValidationError unless `bytes` is a store face this watch family is known to accept. Returns the decoded face. */
export function validateStoreFace(bytes: Uint8Array, opts: { maxSize?: number } = {}): StoreFace {
  const maxSize = opts.maxSize ?? DEFAULT_MAX_FACE_BYTES;
  if (bytes.length > maxSize) fail(`it is ${bytes.length} bytes and the limit is ${maxSize}`);
  let face: StoreFace;
  try {
    face = decodeStoreFace(bytes);
  } catch (e) {
    return fail((e as Error).message);
  }
  if (face.version !== DEFAULT_VERSION) fail(`format version 0x${face.version.toString(16)} is not 0x23`);
  if (face.fonts.length > MAX_FACE_FONTS) fail(`it has ${face.fonts.length} fonts and the limit is ${MAX_FACE_FONTS}`);
  face.fonts.forEach((f, i) => {
    if (f.digits.some((d) => d.w !== f.digits[0].w || d.h !== f.digits[0].h)) fail(`digits of font ${i} differ in size`);
  });
  const bg = face.elements[1];
  if (!bg || bg.kind !== 'image' || bg.x !== 0 || bg.y !== 0 || bg.image.w !== SCREEN_SIZE || bg.image.h !== SCREEN_SIZE) {
    fail('it has no 240x240 background at 0,0 as its first picture');
  }
  face.elements.forEach((e, i) => checkElement(face, e, i));
  let again: Uint8Array;
  try {
    again = encodeStoreFace(face);
  } catch (e) {
    return fail((e as Error).message);
  }
  if (again.length !== bytes.length || again.some((b, i) => b !== bytes[i])) fail('decoding and re-encoding it does not give the same bytes');
  return face;
}

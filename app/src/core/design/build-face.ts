/**
 * Builds a store face from ready-made pictures (background, digit sets, hands...) and positions.
 * Only structures seen in vendor files are produced. Rasterising fonts into the digit pictures is the
 * app's job (it needs a canvas); this module is where the result is checked and assembled.
 */
import { Rgba } from '../face/photo-face';
import { FaceFormatError, Pixels } from '../face/rle-image';
import { DEFAULT_VERSION, FaceElement, Font, Point, StoreFace, THUMBNAIL_SIZE } from '../face/store-face';

export const SCREEN = 240;
export const MAX_FONTS = 4;

export type PartElement =
  | { kind: 'time'; fonts: number[]; positions: Point[] }
  | { kind: 'seconds' | 'day' | 'month'; font: number; positions: Point[] }
  /** align: 0 starts at x, 1 ends at x, 2 centred on x (as the simulator draws it; not confirmed on the watch). */
  | { kind: 'steps' | 'heartRate' | 'kcal' | 'batteryNumber'; font: number; align: number; x: number; y: number }
  | { kind: 'weekday'; x: number; y: number; images: Rgba[] }
  | { kind: 'monthName'; x: number; y: number; images: Rgba[] }
  | { kind: 'batteryPicture'; x: number; y: number; images: Rgba[] }
  | { kind: 'hand'; which: 0 | 1 | 2; x: number; y: number; image: Rgba; pivotX: number; pivotY: number }
  | { kind: 'image'; x: number; y: number; image: Rgba };

export interface FaceParts {
  background: Rgba;
  thumbnail: Rgba;
  /** Up to four digit sets, each with ten pictures of equal size (0 to 9). */
  fonts: Rgba[][];
  elements: PartElement[];
}

/** RGBA8888 to the format's alpha + RGB565. Fully transparent pixels become zero so they compress away. */
export function rgbaToPixels(img: Rgba): Pixels {
  if (img.w <= 0 || img.h <= 0 || img.data.length !== img.w * img.h * 4) throw new FaceFormatError(`bad picture ${img.w}x${img.h}`);
  const data = new Uint8Array(img.w * img.h * 3);
  for (let p = 0; p < img.w * img.h; p++) {
    const a = img.data[p * 4 + 3];
    if (a === 0) continue;
    const v = ((img.data[p * 4] >> 3) << 11) | ((img.data[p * 4 + 1] >> 2) << 5) | (img.data[p * 4 + 2] >> 3);
    data[p * 3] = a;
    data[p * 3 + 1] = v >> 8;
    data[p * 3 + 2] = v & 0xff;
  }
  return { w: img.w, h: img.h, data };
}

function onScreen(x: number, y: number, w: number, h: number, what: string): void {
  const ok = [x, y].every(Number.isInteger) && x >= 0 && y >= 0 && x + w <= SCREEN && y + h <= SCREEN;
  if (!ok) throw new FaceFormatError(`${what} is off the screen (x ${x}, y ${y}, ${w}x${h})`);
}

function exactly<T>(items: T[], n: number, what: string): T[] {
  if (items.length !== n) throw new FaceFormatError(`${what} needs exactly ${n} pictures, got ${items.length}`);
  return items;
}

export function buildStoreFace(parts: FaceParts): StoreFace {
  if (parts.background.w !== SCREEN || parts.background.h !== SCREEN) throw new FaceFormatError(`background must be ${SCREEN}x${SCREEN}`);
  if (parts.thumbnail.w !== THUMBNAIL_SIZE || parts.thumbnail.h !== THUMBNAIL_SIZE) {
    throw new FaceFormatError(`thumbnail must be ${THUMBNAIL_SIZE}x${THUMBNAIL_SIZE}`);
  }
  if (parts.fonts.length > MAX_FONTS) throw new FaceFormatError(`a face can carry at most four fonts, got ${parts.fonts.length}`);

  const fonts: Font[] = parts.fonts.map((set, i) => {
    exactly(set, 10, `font ${i}`);
    if (set.some((d) => d.w !== set[0].w || d.h !== set[0].h)) throw new FaceFormatError(`digits of font ${i} must all be the same size`);
    return { digits: set.map(rgbaToPixels) };
  });
  const fontOf = (index: number, what: string): Font => {
    const f = fonts[index];
    if (!f) throw new FaceFormatError(`${what} uses font ${index}, which does not exist`);
    return f;
  };
  const digitsOnScreen = (font: number, positions: Point[], count: number, what: string) => {
    if (positions.length !== count) throw new FaceFormatError(`${what} needs ${count} positions`);
    const d = fontOf(font, what).digits[0];
    positions.forEach((p) => onScreen(p.x, p.y, d.w, d.h, what));
  };

  const elements: FaceElement[] = [
    { kind: 'placeholder', image: null },
    { kind: 'image', x: 0, y: 0, image: rgbaToPixels(parts.background) },
  ];
  for (const e of parts.elements) {
    switch (e.kind) {
      case 'time':
        if (e.fonts.length !== 4 || e.positions.length !== 4) throw new FaceFormatError('time needs 4 fonts and 4 positions');
        e.fonts.forEach((f, i) => digitsOnScreen(f, [e.positions[i]], 1, 'time digit'));
        elements.push({ kind: 'time', fonts: [...e.fonts], positions: e.positions.map((p) => ({ ...p })), reserved: new Uint8Array(12) });
        break;
      case 'seconds':
      case 'day':
      case 'month':
        digitsOnScreen(e.font, e.positions, 2, e.kind);
        elements.push({ kind: e.kind, font: e.font, unitsFont: e.font, positions: e.positions.map((p) => ({ ...p })) });
        break;
      case 'steps':
      case 'heartRate':
      case 'kcal': {
        const glyph = fontOf(e.font, e.kind).digits[0];
        onScreen(e.x, e.y, 1, glyph.h, e.kind);
        if (e.kind === 'heartRate') {
          // vendor faces put a glyph-sized picture before heart rate (shown when there is no reading); ours is blank
          elements.push({ kind: 'placeholder', image: { w: glyph.w, h: glyph.h, data: new Uint8Array(glyph.w * glyph.h * 3) } });
        }
        elements.push({ kind: e.kind, font: e.font, align: e.align, x: e.x, y: e.y, reserved: new Uint8Array(e.kind === 'kcal' ? 9 : 18) });
        break;
      }
      case 'batteryNumber':
        onScreen(e.x, e.y, 1, fontOf(e.font, e.kind).digits[0].h, e.kind);
        elements.push({ kind: 'batteryNumber', font: e.font, align: e.align, x: e.x, y: e.y });
        break;
      case 'weekday':
        exactly(e.images, 7, 'weekday').forEach((img) => onScreen(e.x, e.y, img.w, img.h, 'weekday'));
        elements.push({ kind: 'weekday', variant: 1, x: e.x, y: e.y, images: e.images.map(rgbaToPixels) });
        break;
      case 'monthName':
        exactly(e.images, 12, 'month name').forEach((img) => onScreen(e.x, e.y, img.w, img.h, 'month name'));
        elements.push({ kind: 'monthName', x: e.x, y: e.y, images: [...e.images.map(rgbaToPixels), ...new Array<null>(12).fill(null)] });
        break;
      case 'batteryPicture':
        exactly(e.images, 11, 'battery picture').forEach((img) => onScreen(e.x, e.y, img.w, img.h, 'battery picture'));
        elements.push({ kind: 'batteryPicture', a: 0x06, b: 0x0b, x: e.x, y: e.y, images: e.images.map(rgbaToPixels) });
        break;
      case 'hand':
        onScreen(e.x, e.y, e.image.w, e.image.h, 'hand');
        onScreen(e.pivotX, e.pivotY, 1, 1, 'hand pivot');
        elements.push({ kind: 'hand', which: e.which, x: e.x, y: e.y, image: rgbaToPixels(e.image), pivotX: e.pivotX, pivotY: e.pivotY });
        break;
      case 'image':
        onScreen(e.x, e.y, e.image.w, e.image.h, 'picture');
        elements.push({ kind: 'image', x: e.x, y: e.y, image: rgbaToPixels(e.image) });
        break;
    }
  }
  return { version: DEFAULT_VERSION, fonts, elements, thumbnail: rgbaToPixels(parts.thumbnail) };
}

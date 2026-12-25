/**
 * Draws a store face the way the watch is expected to: straight from the decoded file, element by element,
 * in file order. This is the simulator's picture. Details the watch decides itself (number alignment,
 * which weekday image is Monday) are best guesses checked against vendor previews, not against the device.
 */
import { Pixels } from '../face/rle-image';
import { FaceElement, Font, StoreFace } from '../face/store-face';

export const FACE_SIZE = 240;

export interface WatchState {
  time: Date;
  steps: number;
  heartRate: number;
  kcal: number;
  /** 0 to 100 */
  battery: number;
}

type Canvas = Uint8Array; // FACE_SIZE x FACE_SIZE RGBA

function blend(c: Canvas, x: number, y: number, a: number, hi: number, lo: number): void {
  if (a === 0 || x < 0 || y < 0 || x >= FACE_SIZE || y >= FACE_SIZE) return;
  const v = (hi << 8) | lo;
  const r5 = v >> 11, g6 = (v >> 5) & 63, b5 = v & 31;
  const src = [(r5 << 3) | (r5 >> 2), (g6 << 2) | (g6 >> 4), (b5 << 3) | (b5 >> 2)];
  const i = (y * FACE_SIZE + x) * 4;
  const t = a / 255;
  for (let k = 0; k < 3; k++) c[i + k] = Math.round(src[k] * t + c[i + k] * (1 - t));
}

function blit(c: Canvas, img: Pixels | null | undefined, x: number, y: number): void {
  if (!img) return;
  for (let gy = 0; gy < img.h; gy++) {
    for (let gx = 0; gx < img.w; gx++) {
      const i = (gy * img.w + gx) * 3;
      blend(c, x + gx, y + gy, img.data[i], img.data[i + 1], img.data[i + 2]);
    }
  }
}

/** Draws `img` rotated clockwise by `degrees` around the pivot; at 0 degrees it is an exact blit. Smoothed, as a watch would. */
function blitRotated(c: Canvas, img: Pixels, x: number, y: number, pivotX: number, pivotY: number, degrees: number): void {
  const turn = ((degrees % 360) + 360) % 360;
  if (turn === 0) return blit(c, img, x, y);
  const rad = (turn * Math.PI) / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const sample = (sx: number, sy: number, k: number) => (sx < 0 || sy < 0 || sx >= img.w || sy >= img.h ? 0 : img.data[(sy * img.w + sx) * 3 + k]);
  for (let dy = 0; dy < FACE_SIZE; dy++) {
    for (let dx = 0; dx < FACE_SIZE; dx++) {
      const rx = dx - pivotX, ry = dy - pivotY;
      // inverse rotation back into the unrotated hand
      const fx = rx * cos + ry * sin + pivotX - x;
      const fy = -rx * sin + ry * cos + pivotY - y;
      if (fx < -1 || fy < -1 || fx > img.w || fy > img.h) continue;
      const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      // bilinear coverage; colour is taken from the nearest opaque sample so edges do not darken
      const weights = [(1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty];
      const at = [[x0, y0], [x0 + 1, y0], [x0, y0 + 1], [x0 + 1, y0 + 1]];
      let alpha = 0, best = -1, bestW = 0;
      at.forEach(([sx, sy], i) => {
        const a = sample(sx, sy, 0) * weights[i];
        alpha += a;
        if (a > bestW) {
          bestW = a;
          best = i;
        }
      });
      if (best < 0) continue;
      blend(c, dx, dy, Math.round(alpha), sample(at[best][0], at[best][1], 1), sample(at[best][0], at[best][1], 2));
    }
  }
}

function digit(c: Canvas, fonts: Font[], font: number, value: number, x: number, y: number): void {
  blit(c, fonts[font]?.digits[value], x, y);
}

/** align: 0 starts at x, 1 ends at x, 2 is centred on x. */
function number(c: Canvas, fonts: Font[], font: number, align: number, value: number, x: number, y: number): void {
  const f = fonts[font];
  if (!f) return;
  const text = String(Math.max(0, Math.floor(value)));
  const width = [...text].reduce((w, ch) => w + f.digits[Number(ch)].w, 0);
  let cx = align === 1 ? x - width : align === 2 ? x - Math.floor(width / 2) : x;
  for (const ch of text) {
    const g = f.digits[Number(ch)];
    blit(c, g, cx, y);
    cx += g.w;
  }
}

function pair(c: Canvas, fonts: Font[], e: { font: number; unitsFont: number; positions: { x: number; y: number }[] }, value: number): void {
  digit(c, fonts, e.font, Math.floor(value / 10) % 10, e.positions[0].x, e.positions[0].y);
  digit(c, fonts, e.unitsFont, value % 10, e.positions[1].x, e.positions[1].y);
}

function drawElement(c: Canvas, face: StoreFace, e: FaceElement, s: WatchState): void {
  const t = s.time;
  switch (e.kind) {
    case 'placeholder':
      return;
    case 'image':
      return blit(c, e.image, e.x, e.y);
    case 'hand': {
      const h = t.getHours() % 12, m = t.getMinutes(), sec = t.getSeconds();
      const degrees = e.which === 0 ? (h + m / 60) * 30 : e.which === 1 ? (m + sec / 60) * 6 : sec * 6;
      const px = e.pivotX === 0xffff ? FACE_SIZE / 2 : e.pivotX;
      const py = e.pivotY === 0xffff ? FACE_SIZE / 2 : e.pivotY;
      return blitRotated(c, e.image, e.x, e.y, px, py, degrees);
    }
    case 'time': {
      const values = [Math.floor(t.getHours() / 10), t.getHours() % 10, Math.floor(t.getMinutes() / 10), t.getMinutes() % 10];
      values.forEach((v, i) => digit(c, face.fonts, e.fonts[i], v, e.positions[i].x, e.positions[i].y));
      return;
    }
    case 'seconds':
      return pair(c, face.fonts, e, t.getSeconds());
    case 'day':
      return pair(c, face.fonts, e, t.getDate());
    case 'month':
      return pair(c, face.fonts, e, t.getMonth() + 1);
    case 'weekday':
      return blit(c, e.images[t.getDay()], e.x, e.y);
    case 'monthName':
      return blit(c, e.images[t.getMonth()], e.x, e.y);
    case 'steps':
      return number(c, face.fonts, e.font, e.align, s.steps, e.x, e.y);
    case 'heartRate':
      return number(c, face.fonts, e.font, e.align, s.heartRate, e.x, e.y);
    case 'kcal':
      return number(c, face.fonts, e.font, e.align, s.kcal, e.x, e.y);
    case 'batteryNumber':
      return number(c, face.fonts, e.font, e.align, s.battery, e.x, e.y);
    case 'batteryPicture': {
      const level = Math.max(0, Math.min(e.images.length - 1, Math.round((s.battery / 100) * (e.images.length - 1))));
      return blit(c, e.images[level], e.x, e.y);
    }
  }
}

export function renderStoreFace(face: StoreFace, state: WatchState): Uint8Array {
  const c = new Uint8Array(FACE_SIZE * FACE_SIZE * 4);
  for (let i = 3; i < c.length; i += 4) c[i] = 255;
  for (const e of face.elements) drawElement(c, face, e, state);
  return c;
}

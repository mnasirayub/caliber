/**
 * Turns a FaceDesign into the pictures and positions the watch file needs, using a 2D canvas to draw fonts.
 * The output goes through the core builder, which validates it.
 */
import { FaceParts, PartElement, SCREEN, buildStoreFace } from '../../core/design/build-face';
import { Rgba } from '../../core/face/photo-face';
import { StoreFace, encodeStoreFace } from '../../core/face/store-face';
import { WatchState, renderStoreFace } from '../../core/render/render-face';
import { scaleDesign } from './scale-design';
import { DateLayer, FaceDesign, Fill, Hand, HandsLayer, LabelsLayer, Layer, TextStyle, TimeLayer, ValueLayer } from './design.model';

export interface CompiledFace {
  face: StoreFace;
  bytes: Uint8Array;
  fontCount: number;
}

export class CompileError extends Error {}

const THUMB = 140;
const PREVIEW_STATE: WatchState = { time: new Date(2026, 0, 28, 10, 9, 36), steps: 8432, heartRate: 72, kcal: 318, battery: 80 };

/** `readBack` asks for a canvas kept in ordinary memory: right for the watch file, whose pixels are read, and for small pictures, which are quicker that way. Large previews leave it off so the graphics chip holds them. */
function canvas(w: number, h: number, readBack = true): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return [c, c.getContext('2d', readBack ? { willReadFrequently: true } : undefined)!];
}

const cssFont = (s: TextStyle) => `${s.italic ? 'italic ' : ''}${s.weight} ${s.size}px "${s.family}", sans-serif`;

function paint(ctx: CanvasRenderingContext2D, fill: Fill, x: number, y: number, w: number, h: number): string | CanvasGradient {
  if (!fill.color2) return fill.color;
  const rad = (fill.angle * Math.PI) / 180;
  const cx = x + w / 2, cy = y + h / 2;
  const dx = (Math.sin(rad) * w) / 2, dy = (Math.cos(rad) * h) / 2;
  const g = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  g.addColorStop(0, fill.color);
  g.addColorStop(1, fill.color2);
  return g;
}

/** Room a style needs around its glyphs for shadow and outline. */
const effectPad = (s: TextStyle) =>
  Math.ceil((s.outline ? s.outline.width : 0) + (s.shadow ? s.shadow.blur + Math.max(Math.abs(s.shadow.x), Math.abs(s.shadow.y)) : 0) + (s.plate ? s.plate.pad : 0));

interface Metrics {
  ascent: number;
  descent: number;
}
function metrics(style: TextStyle, sample: string): Metrics {
  const [, ctx] = canvas(1, 1);
  ctx.font = cssFont(style);
  const m = ctx.measureText(sample);
  return { ascent: Math.ceil(m.actualBoundingBoxAscent), descent: Math.ceil(m.actualBoundingBoxDescent) };
}
function textWidth(style: TextStyle, text: string): number {
  const [, ctx] = canvas(1, 1);
  ctx.font = cssFont(style);
  return ctx.measureText(text).width + Math.max(0, text.length - 1) * style.spacing;
}

/** Draws text centred in a w x h cell on a transparent canvas, with the style's fill, outline and shadow. */
function drawText(ctx: CanvasRenderingContext2D, style: TextStyle, text: string, cx: number, top: number, m: Metrics): void {
  ctx.save();
  ctx.font = cssFont(style);
  ctx.textBaseline = 'alphabetic';
  const width = textWidth(style, text);
  let x = cx - width / 2;
  const baseline = top + m.ascent;
  ctx.fillStyle = paint(ctx, style.fill, x, top, width, m.ascent + m.descent);
  if (style.shadow) {
    ctx.shadowColor = style.shadow.color;
    ctx.shadowBlur = style.shadow.blur;
    ctx.shadowOffsetX = style.shadow.x;
    ctx.shadowOffsetY = style.shadow.y;
  }
  // drawn in one piece when nothing separates the letters, so scripts that join their letters (Urdu) stay joined
  for (const ch of style.spacing === 0 ? [text] : text) {
    if (style.outline && style.outline.width > 0) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = style.outline.width * 2;
      ctx.strokeStyle = style.outline.color;
      ctx.strokeText(ch, x, baseline);
    }
    ctx.fillText(ch, x, baseline);
    x += ctx.measureText(ch).width + style.spacing;
  }
  ctx.restore();
}

function grab(c: HTMLCanvasElement, levels: number): Rgba {
  const ctx = c.getContext('2d')!;
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  const data = new Uint8Array(d.buffer.slice(0));
  if (levels < 32) {
    const step = 256 / levels;
    for (let i = 0; i < data.length; i += 4) {
      for (let k = 0; k < 3; k++) data[i + k] = Math.min(255, Math.round(Math.floor(data[i + k] / step) * step + step / 2));
    }
  }
  // snap alpha so anti-aliased edges form longer runs
  for (let i = 3; i < data.length; i += 4) data[i] = data[i] < 8 ? 0 : data[i] > 247 ? 255 : data[i] & 0xf0;
  return { w: c.width, h: c.height, data };
}

interface DigitFont {
  key: string;
  style: TextStyle;
  cellW: number;
  cellH: number;
  advance: number;
  pad: number;
  digits: Rgba[];
}

type Take = (c: HTMLCanvasElement, levels: number) => Rgba;

function makeFont(style: TextStyle, levels: number, bakeSpacing: boolean, K: number, take: Take): DigitFont {
  const [, mctx] = canvas(1, 1);
  mctx.font = cssFont(style);
  const glyphs = [...(style.digits ?? '0123456789')].slice(0, 10);
  const advance = Math.ceil(Math.max(...glyphs.map((d) => mctx.measureText(d).width)));
  const m = metrics(style, glyphs.join(''));
  const pad = effectPad(style);
  const cellW = advance + pad * 2 + (bakeSpacing ? Math.max(0, Math.round(style.spacing)) : 0);
  const cellH = m.ascent + m.descent + pad * 2;
  const digits = glyphs.map((d) => {
    const [c, ctx] = canvas(cellW, cellH, K <= 2);
    if (style.plate) {
      ctx.fillStyle = style.plate.color;
      ctx.beginPath();
      ctx.roundRect(0.5, 0.5, cellW - 1, cellH - 1, style.plate.radius);
      ctx.fill();
    }
    drawText(ctx, { ...style, spacing: 0 }, d, cellW / 2, pad, m);
    if (style.plate?.split) {
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.fillRect(0, Math.round(cellH / 2) - K, cellW, 2 * K);
    }
    return take(c, levels);
  });
  return { key: JSON.stringify([style, bakeSpacing]), style, cellW, cellH, advance, pad, digits };
}

/** How far above the pivot a hand's picture starts. */
const reachOf = (h: Hand) => (h.shape === 'orb' || h.shape === 'ring' || h.shape === 'lollipop' ? h.length + h.width / 2 : h.length);

function handPicture(h: Hand, levels: number, K: number, take: Take): Rgba {
  const w = Math.max(4 * K, Math.ceil(h.width) + 4 * K);
  const reach = reachOf(h);
  const [c, ctx] = canvas(w, reach + h.tail, K <= 2);
  ctx.fillStyle = h.color;
  ctx.beginPath();
  if (h.shape === 'orb') {
    // the picture still runs down to the pivot, empty, so the watch turns it like any other hand
    ctx.arc(w / 2, h.width / 2, h.width / 2, 0, Math.PI * 2);
    ctx.fill();
    return take(c, levels);
  }
  if (h.shape === 'pill') {
    ctx.roundRect(w / 2 - h.width / 2, 0, h.width, h.tail, h.width / 2);
    ctx.fill();
    return take(c, levels);
  }
  if (h.shape === 'lollipop') {
    const stem = Math.max(1.3 * K, h.width * 0.14);
    ctx.arc(w / 2, h.width / 2, h.width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(w / 2 - stem / 2, h.width / 2, stem, reach - h.width / 2 + h.tail);
    return take(c, levels);
  }
  if (h.shape === 'ring') {
    const line = Math.max(1.6 * K, h.width * 0.2);
    ctx.strokeStyle = h.color;
    ctx.lineWidth = line;
    ctx.arc(w / 2, h.width / 2, h.width / 2 - line / 2, 0, Math.PI * 2);
    ctx.stroke();
    return take(c, levels);
  }
  if (h.shape === 'marker') {
    ctx.moveTo(w / 2 - h.width / 2, 0);
    ctx.lineTo(w / 2 + h.width / 2, 0);
    ctx.lineTo(w / 2, h.width * 1.15);
    ctx.fill();
    return take(c, levels);
  }
  if (h.shape === 'beam') {
    // brightest on the leading (clockwise) edge
    const g = ctx.createLinearGradient(2 * K, 0, w - 2 * K, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, h.color);
    ctx.fillStyle = g;
    ctx.globalAlpha = 0.62;
    ctx.moveTo(w / 2, reach);
    ctx.lineTo(2 * K, 0);
    ctx.lineTo(w - 2 * K, 0);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = h.color;
    ctx.lineWidth = 1.6 * K;
    ctx.beginPath();
    ctx.moveTo(w / 2, reach);
    ctx.lineTo(w - 2.8 * K, 0);
    ctx.stroke();
    return take(c, levels);
  }
  if (h.shape === 'compass') {
    const half = h.width / 2;
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2 + half, reach);
    ctx.lineTo(w / 2 - half, reach);
    ctx.fill();
    ctx.fillStyle = h.color2 ?? '#e9e9e9';
    ctx.beginPath();
    ctx.moveTo(w / 2, reach + h.tail);
    ctx.lineTo(w / 2 + half, reach);
    ctx.lineTo(w / 2 - half, reach);
    ctx.fill();
    return take(c, levels);
  }
  ctx.beginPath();
  if (h.shape === 'hollow') {
    // an outlined hand: the dial shows through its middle
    const line = Math.max(1.5 * K, h.width * 0.22);
    ctx.strokeStyle = h.color;
    ctx.lineWidth = line;
    ctx.beginPath();
    ctx.roundRect(w / 2 - h.width / 2 + line / 2, line / 2, h.width - line, h.length - line, (h.width - line) / 2);
    ctx.stroke();
    ctx.fillRect(w / 2 - line / 2, h.length - line, line, h.tail + line);
    return take(c, levels);
  }
  if (h.shape === 'needle') {
    // tapers to a tip that is still wide enough to stay solid on the screen
    const tip = Math.max(0.7 * K, h.width * 0.3);
    ctx.moveTo(w / 2 - tip, K);
    ctx.lineTo(w / 2, 0);
    ctx.lineTo(w / 2 + tip, K);
    ctx.lineTo(w / 2 + h.width / 2, h.length + h.tail);
    ctx.lineTo(w / 2 - h.width / 2, h.length + h.tail);
  } else {
    ctx.roundRect(w / 2 - h.width / 2, 0, h.width, h.length + h.tail, h.width / 2);
  }
  ctx.fill();
  return take(c, levels);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new CompileError('The background picture could not be read'));
    img.src = src;
  });
}

const clampInt = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));

/**
 * Lays a design out and draws its pictures. `K` is the size of one watch pixel: 1 for the file that goes to the
 * watch, more for a large preview of a design that has been scaled by the same amount.
 */
async function assemble(design: FaceDesign, K: number, take: Take): Promise<Assembled> {
  const S = SCREEN * K;
  const levels = design.colourLevels;
  const layers = design.layers.filter((l) => l.visible);
  // A font that is only ever drawn on a canvas is not fetched until it is asked for by name.
  // Asked for with the text it will draw: fonts come in pieces per script.
  const used = new Map<string, string>();
  const need = (s: TextStyle, sample: string) => used.set(cssFont(s), (used.get(cssFont(s)) ?? '') + sample + (s.digits ?? '0123456789'));
  for (const l of layers) {
    if (l.type === 'hands') continue;
    need(l.style, l.type === 'text' ? l.text : l.type === 'weekday' || l.type === 'monthName' ? l.labels.join('') : ':/.');
    if (l.type === 'time' && l.minuteStyle) need(l.minuteStyle, '');
  }
  await Promise.all([...used].map(([f, sample]) => document.fonts.load(f, sample).catch(() => [])));
  await document.fonts.ready;

  // background and everything that never changes
  const [bgCanvas, bg] = canvas(S, S, K <= 2);
  bg.fillStyle = paint(bg, design.background.fill, 0, 0, S, S);
  bg.fillRect(0, 0, S, S);
  if (design.background.image) {
    const img = await loadImage(design.background.image);
    const fit = Math.max(S / img.width, S / img.height) * design.background.imageScale;
    const w = img.width * fit, h = img.height * fit;
    bg.drawImage(img, (S - w) / 2 + design.background.imageX, (S - h) / 2 + design.background.imageY, w, h);
    if (design.background.dim > 0) {
      bg.fillStyle = `rgba(0,0,0,${design.background.dim})`;
      bg.fillRect(0, 0, S, S);
    }
  }
  if (design.background.ticks) {
    bg.save();
    bg.translate(S / 2, S / 2);
    bg.scale(K, K);
    bg.strokeStyle = design.background.tickColor;
    for (let i = 0; i < design.background.ticks; i++) {
      const major = design.background.ticks === 12 || i % 5 === 0;
      bg.lineWidth = major ? 3 : 1;
      bg.beginPath();
      bg.moveTo(0, -118);
      bg.lineTo(0, major ? -106 : -112);
      bg.stroke();
      bg.rotate((Math.PI * 2) / design.background.ticks);
    }
    bg.restore();
  }

  const fonts: DigitFont[] = [];
  const fontIndex = (style: TextStyle, bakeSpacing: boolean): number => {
    const key = JSON.stringify([style, bakeSpacing]);
    let i = fonts.findIndex((f) => f.key === key);
    if (i < 0) {
      fonts.push(makeFont(style, levels, bakeSpacing, K, take));
      i = fonts.length - 1;
    }
    return i;
  };
  const elements: PartElement[] = [];
  const staticText = (style: TextStyle, text: string, cx: number, cy: number) => {
    const m = metrics(style, text);
    drawText(bg, style, text, cx, cy - (m.ascent + m.descent) / 2, m);
  };
  const cellAt = (f: DigitFont, left: number, cy: number) => ({
    x: clampInt(left - f.pad, 0, S - f.cellW),
    y: clampInt(cy - f.cellH / 2, 0, S - f.cellH),
  });
  /** Positions for `count` digits of one font laid out left to right, centred on cx. */
  const rowOf = (f: DigitFont, count: number, cx: number, cy: number, spacing: number) => {
    const step = f.advance + spacing;
    const left = cx - (step * count - spacing) / 2;
    return Array.from({ length: count }, (_, i) => cellAt(f, left + i * step, cy));
  };

  for (const layer of layers) {
    switch (layer.type) {
      case 'text':
        staticText(layer.style, layer.text, layer.x, layer.y);
        break;
      case 'time': {
        const t = layer as TimeLayer;
        const hi = fontIndex(t.style, false), mi = fontIndex(t.minuteStyle ?? t.style, false);
        const hf = fonts[hi], mf = fonts[mi];
        const hw = hf.advance * 2 + t.style.spacing, mw = mf.advance * 2 + (t.minuteStyle ?? t.style).spacing;
        let hours, minutes;
        if (t.arrangement === 'stacked') {
          const hh = hf.cellH - hf.pad * 2, mh = mf.cellH - mf.pad * 2;
          const top = t.y - (hh + t.gap + mh) / 2;
          const shift = t.stagger ?? 0;
          hours = rowOf(hf, 2, t.x - shift, top + hh / 2, t.style.spacing);
          minutes = rowOf(mf, 2, t.x + shift, top + hh + t.gap + mh / 2, (t.minuteStyle ?? t.style).spacing);
        } else {
          const colonW = t.colon ? textWidth(t.style, ':') : 0;
          const total = hw + t.gap + colonW + mw;
          const left = t.x - total / 2;
          hours = rowOf(hf, 2, left + hw / 2, t.y, t.style.spacing);
          minutes = rowOf(mf, 2, left + hw + t.gap + colonW + mw / 2, t.y, (t.minuteStyle ?? t.style).spacing);
          if (t.colon) staticText(t.style, ':', left + hw + t.gap / 2 + colonW / 2, t.y - t.style.size * 0.06);
        }
        elements.push({ kind: 'time', fonts: [hi, hi, mi, mi], positions: [...hours, ...minutes] });
        break;
      }
      case 'seconds': {
        const i = fontIndex(layer.style, false);
        elements.push({ kind: 'seconds', font: i, positions: rowOf(fonts[i], 2, layer.x, layer.y, layer.style.spacing) });
        break;
      }
      case 'date': {
        const d = layer as DateLayer;
        const i = fontIndex(d.style, false);
        const f = fonts[i];
        const pairW = f.advance * 2 + d.style.spacing;
        if (d.format === 'DD' || d.format === 'MM') {
          elements.push({ kind: d.format === 'DD' ? 'day' : 'month', font: i, positions: rowOf(f, 2, d.x, d.y, d.style.spacing) });
        } else {
          const sepW = textWidth(d.style, d.separator) + d.style.spacing * 2;
          const left = d.x - (pairW * 2 + sepW) / 2;
          const first = rowOf(f, 2, left + pairW / 2, d.y, d.style.spacing);
          const second = rowOf(f, 2, left + pairW + sepW + pairW / 2, d.y, d.style.spacing);
          staticText(d.style, d.separator, left + pairW + sepW / 2, d.y);
          elements.push({ kind: d.format === 'DD/MM' ? 'day' : 'month', font: i, positions: first });
          elements.push({ kind: d.format === 'DD/MM' ? 'month' : 'day', font: i, positions: second });
        }
        break;
      }
      case 'weekday':
      case 'monthName': {
        const l = layer as LabelsLayer;
        const m = metrics(l.style, l.labels.join(''));
        const pad = effectPad(l.style);
        const w = Math.ceil(Math.max(...l.labels.map((t) => textWidth(l.style, t)))) + pad * 2;
        const h = m.ascent + m.descent + pad * 2;
        const images = l.labels.map((text) => {
          const [c, ctx] = canvas(w, h, K <= 2);
          drawText(ctx, l.style, text, w / 2, pad, m);
          return take(c, levels);
        });
        const x = clampInt(l.x - w / 2, 0, S - w), y = clampInt(l.y - h / 2, 0, S - h);
        elements.push({ kind: l.type, x, y, images });
        break;
      }
      case 'steps':
      case 'heartRate':
      case 'kcal':
      case 'battery': {
        const v = layer as ValueLayer;
        const i = fontIndex(v.style, true);
        const f = fonts[i];
        const align = v.align === 'left' ? 0 : v.align === 'right' ? 1 : 2;
        elements.push({
          kind: v.type === 'battery' ? 'batteryNumber' : v.type, font: i, align,
          x: clampInt(v.x, 0, S - 1), y: clampInt(v.y - f.cellH / 2, 0, S - f.cellH),
        });
        break;
      }
      case 'hands': {
        const hl = layer as HandsLayer;
        const add = (which: 0 | 1 | 2, h: Hand) => {
          const image = handPicture(h, levels, K, take);
          elements.push({
            kind: 'hand', which, image, pivotX: clampInt(hl.x, 0, S - 1), pivotY: clampInt(hl.y, 0, S - 1),
            x: clampInt(hl.x - image.w / 2, 0, S - image.w), y: clampInt(hl.y - reachOf(h), 0, S - image.h),
          });
        };
        add(0, hl.hour);
        add(1, hl.minute);
        if (hl.second) add(2, hl.second);
        const [cap, cctx] = canvas(12 * K, 12 * K, K <= 2);
        cctx.fillStyle = hl.capColor;
        cctx.beginPath();
        cctx.arc(6 * K, 6 * K, 5 * K, 0, Math.PI * 2);
        cctx.fill();
        elements.push({ kind: 'image', x: clampInt(hl.x - 6 * K, 0, S - 12 * K), y: clampInt(hl.y - 6 * K, 0, S - 12 * K), image: take(cap, levels) });
        break;
      }
    }
  }
  return { bgCanvas, fonts, elements, levels };
}

interface Assembled {
  bgCanvas: HTMLCanvasElement;
  fonts: DigitFont[];
  elements: PartElement[];
  levels: number;
}

/** The watch file for a design: exactly 240 x 240, in the colours the watch can show. */
export async function compileFace(design: FaceDesign): Promise<CompiledFace> {
  const { bgCanvas, fonts, elements, levels } = await assemble(design, 1, grab);
  if (fonts.length > 4) {
    throw new CompileError(`This design uses ${fonts.length} different number styles; the watch can hold 4. Give some layers the same style.`);
  }

  const parts: FaceParts = { background: opaque(grab(bgCanvas, levels)), thumbnail: blank(THUMB), fonts: fonts.map((f) => f.digits), elements };
  // the thumbnail is the finished face, scaled down inside a circle
  const draft = buildStoreFace(parts);
  parts.thumbnail = thumbnailOf(renderStoreFace(draft, PREVIEW_STATE));
  const face = buildStoreFace(parts);
  return { face, bytes: encodeStoreFace(face), fontCount: fonts.length };
}

/**
 * Pixels across for the large preview of one face. A phone screen shows the watch about 900 pixels wide, so a phone
 * gets half as much again as that and no more: beyond it nothing looks sharper and every picture costs four times the memory.
 * A wide screen gets the full 2160.
 */
export function sharpSize(): number {
  if (typeof window === 'undefined' || window.innerWidth >= 900) return 2160;
  return Math.min(2160, Math.max(960, Math.round((320 * (window.devicePixelRatio || 2) * 1.5) / 240) * 240));
}

/** A drawing of a face at any size, for the app's own screens. The watch still gets the 240 pixel file. */
export interface Poster {
  size: number;
  draw(ctx: CanvasRenderingContext2D, state: WatchState): void;
}

/** Keeps the canvas a picture was drawn on, in place of its pixels. */
type Kept = Rgba & { canvas: HTMLCanvasElement };
const keep: Take = (c) => ({ w: c.width, h: c.height, data: new Uint8Array(0), canvas: c }) as Kept;
const canvasOf = (p: Rgba) => (p as Kept).canvas;

/**
 * The same layout as the watch file, drawn `size` pixels across with smooth edges and full colour.
 * It is a picture of the face, not the bytes the watch receives: very fine detail looks crisper here than on the wrist.
 */
export async function paintFace(design: FaceDesign, size: number): Promise<Poster> {
  const K = size / SCREEN;
  const { bgCanvas, fonts, elements } = await assemble(scaleDesign(design, K), K, keep);
  const glyph = (font: number, digit: number) => canvasOf(fonts[font].digits[digit]);
  return {
    size,
    draw(ctx, s) {
      const t = s.time;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(bgCanvas, 0, 0);
      const pair = (e: { font: number; positions: { x: number; y: number }[] }, value: number) => {
        ctx.drawImage(glyph(e.font, Math.floor(value / 10) % 10), e.positions[0].x, e.positions[0].y);
        ctx.drawImage(glyph(e.font, value % 10), e.positions[1].x, e.positions[1].y);
      };
      const number = (e: { font: number; align: number; x: number; y: number }, value: number) => {
        const text = String(Math.max(0, Math.round(value)));
        const w = fonts[e.font].cellW;
        let x = e.align === 0 ? e.x : e.align === 1 ? e.x - w * text.length : e.x - (w * text.length) / 2;
        for (const ch of text) {
          ctx.drawImage(glyph(e.font, Number(ch)), Math.round(x), e.y);
          x += w;
        }
      };
      for (const e of elements) {
        switch (e.kind) {
          case 'image':
            ctx.drawImage(canvasOf(e.image), e.x, e.y);
            break;
          case 'time': {
            const v = [Math.floor(t.getHours() / 10), t.getHours() % 10, Math.floor(t.getMinutes() / 10), t.getMinutes() % 10];
            v.forEach((d, i) => ctx.drawImage(glyph(e.fonts[i], d), e.positions[i].x, e.positions[i].y));
            break;
          }
          case 'seconds': pair(e, t.getSeconds()); break;
          case 'day': pair(e, t.getDate()); break;
          case 'month': pair(e, t.getMonth() + 1); break;
          case 'weekday': ctx.drawImage(canvasOf(e.images[t.getDay()]), e.x, e.y); break;
          case 'monthName': ctx.drawImage(canvasOf(e.images[t.getMonth()]), e.x, e.y); break;
          case 'steps': number(e, s.steps); break;
          case 'heartRate': number(e, s.heartRate); break;
          case 'kcal': number(e, s.kcal); break;
          case 'batteryNumber': number(e, s.battery); break;
          case 'hand': {
            const h = t.getHours() % 12, m = t.getMinutes(), sec = t.getSeconds();
            const degrees = e.which === 0 ? (h + m / 60) * 30 : e.which === 1 ? (m + sec / 60) * 6 : sec * 6;
            ctx.save();
            ctx.translate(e.pivotX, e.pivotY);
            ctx.rotate((degrees * Math.PI) / 180);
            ctx.drawImage(canvasOf(e.image), e.x - e.pivotX, e.y - e.pivotY);
            ctx.restore();
            break;
          }
        }
      }
    },
  };
}

function opaque(img: Rgba): Rgba {
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
  return img;
}
function blank(size: number): Rgba {
  return { w: size, h: size, data: new Uint8Array(size * size * 4) };
}
function thumbnailOf(rgba: Uint8Array): Rgba {
  const [src, sctx] = canvas(SCREEN, SCREEN);
  sctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), SCREEN, SCREEN), 0, 0);
  const [dst, dctx] = canvas(THUMB, THUMB);
  dctx.beginPath();
  dctx.arc(THUMB / 2, THUMB / 2, THUMB / 2, 0, Math.PI * 2);
  dctx.clip();
  dctx.imageSmoothingQuality = 'high';
  dctx.drawImage(src, 0, 0, THUMB, THUMB);
  return grab(dst, 32);
}

export type { Layer };

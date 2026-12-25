import { Layer } from './design.model';

/** Finds room on the dial for a layer that is being added, so new layers do not land on top of each other. */

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const SCREEN = 240;
const CENTRE = SCREEN / 2;
/** Corners of a new layer stay inside this circle when there is room, clear of the round bezel. */
const DIAL_RADIUS = 116;
const STEP = 6;
const MARGIN = 4;
/** Average width of a character as a share of the font size. */
const CHAR = 0.62;

/** How many characters a layer shows at its widest. */
function characters(layer: Exclude<Layer, { type: 'time' | 'hands' }>): number {
  switch (layer.type) {
    case 'seconds': return 2;
    case 'date': return layer.format === 'DD' || layer.format === 'MM' ? 2 : 4 + layer.separator.length;
    case 'weekday':
    case 'monthName': return Math.max(1, ...layer.labels.map((l) => l.length));
    case 'steps': return 5;
    case 'kcal': return 4;
    case 'heartRate':
    case 'battery': return 3;
    case 'text': return Math.max(1, layer.text.length);
  }
}

/** Rough size of a layer in watch pixels. Good enough to keep layers apart; the compiler measures exactly. */
function extent(layer: Layer): { w: number; h: number } {
  if (layer.type === 'hands') return { w: 0, h: 0 };
  const s = layer.style;
  const cell = s.size * CHAR + s.spacing;
  if (layer.type === 'time') {
    const m = layer.minuteStyle ?? s;
    const hours = 2 * cell, minutes = 2 * (m.size * CHAR + m.spacing);
    return layer.arrangement === 'stacked'
      ? { w: Math.max(hours, minutes), h: s.size + m.size + layer.gap }
      : { w: hours + minutes + layer.gap + (layer.colon ? s.size * 0.3 : 0), h: Math.max(s.size, m.size) * 1.1 };
  }
  return { w: characters(layer) * cell, h: s.size * 1.1 };
}

export function layerBox(layer: Layer, x = layer.x, y = layer.y): Box {
  const { w, h } = extent(layer);
  return { left: x - w / 2, top: y - h / 2, right: x + w / 2, bottom: y + h / 2 };
}

const overlap = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

const padded = (b: Box): Box => ({ left: b.left - MARGIN, top: b.top - MARGIN, right: b.right + MARGIN, bottom: b.bottom + MARGIN });

const onScreen = (b: Box): boolean => b.left >= 0 && b.top >= 0 && b.right <= SCREEN && b.bottom <= SCREEN;

const onDial = (b: Box): boolean =>
  [[b.left, b.top], [b.right, b.top], [b.left, b.bottom], [b.right, b.bottom]].every(([x, y]) => Math.hypot(x - CENTRE, y - CENTRE) <= DIAL_RADIUS);

/**
 * Where to put `layer` among `existing`: its usual place when that is free, otherwise the nearest free spot.
 * Hands stay on the centre, and existing hands are ignored because they sweep over everything.
 */
export function placeLayer(existing: Layer[], layer: Layer): { x: number; y: number } {
  if (layer.type === 'hands') return { x: CENTRE, y: CENTRE };
  const taken = existing.filter((l) => l.type !== 'hands' && l.visible).map((l) => padded(layerBox(l)));
  const spots: { x: number; y: number }[] = [{ x: layer.x, y: layer.y }];
  for (let y = STEP; y < SCREEN; y += STEP) for (let x = STEP; x < SCREEN; x += STEP) spots.push({ x, y });
  const distance = (p: { x: number; y: number }) => Math.hypot(p.x - layer.x, p.y - layer.y);
  spots.sort((a, b) => distance(a) - distance(b));

  const fits = spots.filter((p) => onScreen(layerBox(layer, p.x, p.y)));
  const free = (p: { x: number; y: number }) => taken.every((t) => overlap(t, layerBox(layer, p.x, p.y)) === 0);
  const best =
    fits.find((p) => free(p) && onDial(layerBox(layer, p.x, p.y))) ??
    fits.find(free) ??
    // Nothing is free: take the spot that covers the least of what is already there.
    [...(fits.length ? fits : spots)].sort((a, b) => {
      const cover = (p: { x: number; y: number }) => taken.reduce((sum, t) => sum + overlap(t, layerBox(layer, p.x, p.y)), 0);
      return cover(a) - cover(b);
    })[0];
  return { x: Math.round(best.x), y: Math.round(best.y) };
}

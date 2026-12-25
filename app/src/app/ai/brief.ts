/**
 * What an AI model is asked to fill in when it designs a face, and the step that turns its answer into a
 * FaceDesign. The answer is treated as untrusted: every number is pulled back into range and every colour and
 * font is checked, so a strange answer still gives a face the watch can hold.
 */
import {
  DateLayer, FONT_FAMILIES, FaceDesign, HandsLayer, LabelsLayer, Layer, LayerType, TextLayer, TextStyle, TimeLayer, ValueLayer,
  newDesign, newLayer, solid,
} from '../studio/design.model';

export interface BriefStyle {
  family: string;
  weight: number;
  italic: boolean;
  size: number;
  spacing: number;
  color: string;
  color2: string | null;
  /** Colour of a soft glow round the text. */
  glow: string | null;
  /** Colour of a thin outline. */
  outline: string | null;
}

export interface BriefLayer {
  type: LayerType;
  x: number;
  y: number;
  style: BriefStyle | null;
  text: string | null;
  arrangement: 'row' | 'stacked' | null;
  colon: boolean | null;
  /** Gives the minutes their own colour. */
  minuteColor: string | null;
  dateFormat: 'DD' | 'MM' | 'DD/MM' | 'MM/DD' | null;
  align: 'left' | 'center' | 'right' | null;
  hands: { hourColor: string; minuteColor: string; secondColor: string | null; capColor: string; shape: 'baton' | 'needle' | 'hollow' } | null;
}

export interface FaceBrief {
  name: string;
  background: { color: string; color2: string | null; angle: number; ticks: 'none' | 'hours' | 'minutes'; tickColor: string };
  layers: BriefLayer[];
}

const MAX_LAYERS = 14;
/** The watch holds four sets of digit pictures. */
const MAX_NUMBER_STYLES = 4;
const ONCE: LayerType[] = ['time', 'seconds', 'weekday', 'monthName', 'steps', 'heartRate', 'kcal', 'battery', 'hands'];
const VALUES: LayerType[] = ['steps', 'heartRate', 'kcal', 'battery'];

const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo);
const hex = (c: string | null | undefined): string | null => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : null);

function styleOf(s: BriefStyle | null): TextStyle {
  const glow = hex(s?.glow), outline = hex(s?.outline), color2 = hex(s?.color2);
  return {
    family: (FONT_FAMILIES as readonly string[]).includes(s?.family ?? '') ? s!.family : 'Archivo Variable',
    weight: Math.round(clamp(s?.weight ?? 600, 100, 900) / 100) * 100,
    italic: !!s?.italic,
    size: Math.round(clamp(s?.size ?? 24, 6, 120)),
    spacing: Math.round(clamp(s?.spacing ?? 0, -4, 20)),
    fill: color2 ? { color: hex(s?.color) ?? '#ffffff', color2, angle: 0 } : solid(hex(s?.color) ?? '#ffffff'),
    shadow: glow ? { color: glow, blur: 6, x: 0, y: 0 } : null,
    outline: outline ? { color: outline, width: 1.5 } : null,
  };
}

function layerOf(b: BriefLayer): Layer {
  const base = { ...newLayer(b.type), x: Math.round(clamp(b.x, 0, 239)), y: Math.round(clamp(b.y, 0, 239)) };
  const style = styleOf(b.style);
  switch (b.type) {
    case 'time': {
      const minute = hex(b.minuteColor);
      return {
        ...(base as TimeLayer), style, arrangement: b.arrangement ?? 'row', colon: b.colon ?? true,
        minuteStyle: minute ? { ...structuredClone(style), fill: solid(minute) } : null,
      };
    }
    case 'date':
      return { ...(base as DateLayer), style, format: b.dateFormat ?? 'DD' };
    case 'weekday':
    case 'monthName':
      return { ...(base as LabelsLayer), style };
    case 'text':
      return { ...(base as TextLayer), style, text: (b.text ?? '').slice(0, 24) || 'LUNA' };
    case 'hands': {
      const h = base as HandsLayer, spec = b.hands;
      const shape = spec?.shape ?? 'baton', second = hex(spec?.secondColor);
      return {
        ...h, x: 120, y: 120,
        hour: { ...h.hour, color: hex(spec?.hourColor) ?? '#ffffff', shape },
        minute: { ...h.minute, color: hex(spec?.minuteColor) ?? '#ffffff', shape },
        second: second && h.second ? { ...h.second, color: second } : null,
        capColor: hex(spec?.capColor) ?? '#ffffff',
      };
    }
    case 'seconds':
      return { ...base, style } as Layer;
    default:
      return { ...(base as ValueLayer), style, align: b.align ?? 'center' };
  }
}

/**
 * Keeps a face within the watch's four sets of digit pictures. Clock digits (time, seconds, date) and counters
 * (steps and the like) never share a set, so one is held back for the counters when a face has any; a layer that
 * would need a fifth set takes the look of the last one of its kind.
 */
function limitNumberStyles(layers: Layer[]): void {
  const hasCounters = layers.some((l) => VALUES.includes(l.type));
  const pools = { digits: [] as TextStyle[], values: [] as TextStyle[] };
  const use = (style: TextStyle, group: 'digits' | 'values'): TextStyle => {
    const pool = pools[group];
    if (pool.some((s) => JSON.stringify(s) === JSON.stringify(style))) return style;
    const room = group === 'digits' ? MAX_NUMBER_STYLES - (hasCounters ? 1 : 0) : MAX_NUMBER_STYLES - pools.digits.length;
    if (pool.length < room) {
      pool.push(style);
      return style;
    }
    return structuredClone(pool[pool.length - 1]);
  };
  const clock = layers.filter((l) => !VALUES.includes(l.type)), counters = layers.filter((l) => VALUES.includes(l.type));
  for (const l of clock) {
    if (l.type === 'time') {
      l.style = use(l.style, 'digits');
      if (l.minuteStyle) l.minuteStyle = use(l.minuteStyle, 'digits');
    } else if (l.type === 'seconds' || l.type === 'date') {
      l.style = use(l.style, 'digits');
    }
  }
  for (const l of counters) (l as ValueLayer).style = use((l as ValueLayer).style, 'values');
}

export function briefToDesign(brief: FaceBrief): FaceDesign {
  const design = newDesign((brief.name || 'AI face').slice(0, 40));
  const bg = brief.background;
  const color2 = hex(bg?.color2);
  design.background.fill = { color: hex(bg?.color) ?? '#000000', color2, angle: color2 ? Math.round(clamp(bg.angle, 0, 360)) : 0 };
  design.background.ticks = bg?.ticks === 'hours' ? 12 : bg?.ticks === 'minutes' ? 60 : 0;
  design.background.tickColor = hex(bg?.tickColor) ?? design.background.tickColor;

  const used = new Set<LayerType>();
  const layers: Layer[] = [];
  for (const b of (brief.layers ?? []).slice(0, MAX_LAYERS)) {
    if (ONCE.includes(b.type)) {
      if (used.has(b.type)) continue;
      used.add(b.type);
    }
    layers.push(layerOf(b));
  }
  if (!used.has('time') && !used.has('hands')) layers.unshift(newLayer('time'));
  // hands sweep over everything, so they are drawn last
  layers.sort((a, b) => Number(a.type === 'hands') - Number(b.type === 'hands'));
  limitNumberStyles(layers);
  design.layers = layers;
  return design;
}

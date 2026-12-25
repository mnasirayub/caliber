/** What the person edits in the Studio. Compiled into a watch file by FaceCompiler. Coordinates are watch pixels (0-239). */

export interface Fill {
  color: string;
  /** Second colour turns the fill into a gradient. */
  color2: string | null;
  /** Gradient direction in degrees; 0 runs top to bottom. */
  angle: number;
}

export interface TextStyle {
  family: string;
  weight: number;
  italic: boolean;
  /** Font size in watch pixels. */
  size: number;
  /** Extra space between characters, in watch pixels (may be negative). */
  spacing: number;
  fill: Fill;
  shadow: { color: string; blur: number; x: number; y: number } | null;
  outline: { color: string; width: number } | null;
  /** A tile drawn behind every digit, like the flaps of a departure board. */
  plate?: { color: string; radius: number; pad: number; split: boolean };
  /** Ten glyphs to draw instead of 0-9, for example Urdu numerals. */
  digits?: string;
}

export type Align = 'left' | 'center' | 'right';
export type LayerType = 'time' | 'seconds' | 'date' | 'weekday' | 'monthName' | 'steps' | 'heartRate' | 'kcal' | 'battery' | 'hands' | 'text';

interface Base {
  id: string;
  type: LayerType;
  name: string;
  visible: boolean;
  /** Anchor point of the layer: its centre. */
  x: number;
  y: number;
}

export interface TimeLayer extends Base {
  type: 'time';
  style: TextStyle;
  /** Separate look for the minutes; null reuses the hour style. */
  minuteStyle: TextStyle | null;
  arrangement: 'row' | 'stacked';
  /** Space between hours and minutes. */
  gap: number;
  colon: boolean;
  /** Stacked only: hours move left and minutes right by this many pixels. */
  stagger?: number;
}
export interface DigitsLayer extends Base {
  type: 'seconds';
  style: TextStyle;
}
export interface DateLayer extends Base {
  type: 'date';
  style: TextStyle;
  format: 'DD' | 'MM' | 'DD/MM' | 'MM/DD';
  separator: string;
}
export interface LabelsLayer extends Base {
  type: 'weekday' | 'monthName';
  style: TextStyle;
  labels: string[];
}
export interface ValueLayer extends Base {
  type: 'steps' | 'heartRate' | 'kcal' | 'battery';
  style: TextStyle;
  align: Align;
}
export interface Hand {
  length: number;
  tail: number;
  width: number;
  color: string;
  /** Second colour: the south half of a compass needle. */
  color2?: string;
  /**
   * orb: a ball that travels round the dial at `length` from the centre. beam: a wedge of light that fades behind its leading edge.
   * compass: a two-coloured diamond. marker: a small triangle on the rim, pointing in. ring: an orb with a hole.
   * lollipop: a fine stem with a disc at the tip; `width` is the disc.
   * pill: a short bar that floats away from the centre, its outer end at `length`; `tail` is how long the bar is.
   */
  shape: 'baton' | 'needle' | 'hollow' | 'orb' | 'beam' | 'compass' | 'marker' | 'ring' | 'lollipop' | 'pill';
}
export interface HandsLayer extends Base {
  type: 'hands';
  hour: Hand;
  minute: Hand;
  second: Hand | null;
  capColor: string;
}
export interface TextLayer extends Base {
  type: 'text';
  text: string;
  style: TextStyle;
}
export type Layer = TimeLayer | DigitsLayer | DateLayer | LabelsLayer | ValueLayer | HandsLayer | TextLayer;

export interface Background {
  fill: Fill;
  /** Data URL of a picture, drawn over the fill. */
  image: string | null;
  imageScale: number;
  imageX: number;
  imageY: number;
  /** 0 to 1: darkens the picture so the time stays readable. */
  dim: number;
  ticks: 0 | 12 | 60;
  tickColor: string;
}

export interface FaceDesign {
  id: string;
  name: string;
  background: Background;
  layers: Layer[];
  /** 32 keeps every colour the screen can show; lower values make the file lighter. */
  colourLevels: 32 | 16 | 8;
  updatedAt: number;
}

export const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
export const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export const FONT_FAMILIES = [
  'Archivo Variable',
  'Bebas Neue',
  'Orbitron Variable',
  'Oswald Variable',
  'Playfair Display Variable',
  'JetBrains Mono Variable',
  'Rajdhani',
  'Outfit Variable',
  'Doto Variable',
  'Noto Nastaliq Urdu',
] as const;

export const uid = () => Math.random().toString(36).slice(2, 10);

export const solid = (color: string): Fill => ({ color, color2: null, angle: 0 });

export function textStyle(patch: Partial<TextStyle> = {}): TextStyle {
  return { family: 'Archivo Variable', weight: 600, italic: false, size: 24, spacing: 0, fill: solid('#ffffff'), shadow: null, outline: null, ...patch };
}

export const LAYER_LABEL: Record<LayerType, string> = {
  time: 'Time', seconds: 'Seconds', date: 'Date', weekday: 'Weekday', monthName: 'Month name',
  steps: 'Steps', heartRate: 'Heart rate', kcal: 'Calories', battery: 'Battery', hands: 'Hands', text: 'Text',
};

export function newLayer(type: LayerType): Layer {
  const base = { id: uid(), name: LAYER_LABEL[type], visible: true, x: 120, y: 120 };
  switch (type) {
    case 'time':
      return { ...base, type, style: textStyle({ size: 64, weight: 700 }), minuteStyle: null, arrangement: 'row', gap: 10, colon: true };
    case 'seconds':
      return { ...base, type, y: 170, style: textStyle({ size: 20 }) };
    case 'date':
      return { ...base, type, y: 60, style: textStyle({ size: 18 }), format: 'DD/MM', separator: '/' };
    case 'weekday':
      return { ...base, type, y: 40, style: textStyle({ size: 16, spacing: 2 }), labels: [...WEEKDAYS] };
    case 'monthName':
      return { ...base, type, y: 200, style: textStyle({ size: 16, spacing: 2 }), labels: [...MONTHS] };
    case 'hands':
      return {
        ...base, type,
        hour: { length: 58, tail: 10, width: 8, color: '#ffffff', shape: 'baton' },
        minute: { length: 88, tail: 12, width: 6, color: '#ffffff', shape: 'baton' },
        second: { length: 98, tail: 20, width: 2, color: '#d7263d', shape: 'needle' },
        capColor: '#d7263d',
      };
    case 'text':
      return { ...base, type, y: 90, text: 'LUNA', style: textStyle({ size: 14, spacing: 4 }) };
    default:
      return { ...base, type, y: 190, style: textStyle({ size: 18 }), align: 'center' };
  }
}

export function newDesign(name = 'Untitled face'): FaceDesign {
  return {
    id: uid(),
    name,
    background: { fill: solid('#000000'), image: null, imageScale: 1, imageX: 0, imageY: 0, dim: 0, ticks: 0, tickColor: '#5b6470' },
    layers: [newLayer('time')],
    colourLevels: 32,
    updatedAt: Date.now(),
  };
}

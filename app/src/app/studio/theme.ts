import { FaceDesign, HandsLayer, Layer, LayerType, TextStyle, solid } from './design.model';

/**
 * Makes a layer that is being added look as if it belongs on the face: it takes its font, colour and effects
 * from what is already there instead of arriving in white Archivo.
 */

type Styled = Exclude<Layer, HandsLayer>;

/** Layers that are usually set alike. */
const GROUPS: LayerType[][] = [
  ['steps', 'heartRate', 'kcal', 'battery'],
  ['weekday', 'monthName', 'text'],
  ['seconds', 'date'],
  ['time'],
];
const groupOf = (type: LayerType) => GROUPS.find((g) => g.includes(type)) ?? [];
const isStyled = (l: Layer): l is Styled => l.type !== 'hands';
const DARK = '#16161a', LIGHT = '#ffffff';

/** Type colour that reads on a plain dial of this colour. */
function contrast(background: string): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(background);
  if (!m) return LIGHT;
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => parseInt(h, 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55 ? DARK : LIGHT;
}

/** The look of a style without its size: what carries over between layers of different kinds. */
function lookOf(donor: TextStyle, own: TextStyle): TextStyle {
  const style: TextStyle = {
    ...own, family: donor.family, weight: donor.weight, italic: donor.italic, fill: structuredClone(donor.fill),
    shadow: donor.shadow ? { ...donor.shadow } : null, outline: donor.outline ? { ...donor.outline } : null,
  };
  if (donor.digits) style.digits = donor.digits;
  return style;
}

export function applyTheme(design: FaceDesign, layer: Layer): void {
  const all = design.layers.filter(isStyled);
  const visible = all.filter((l) => l.visible);
  const pool = visible.length ? visible : all;
  const largest = [...pool].sort((a, b) => b.style.size - a.style.size)[0];
  const main = pool.find((l) => l.type === 'time') ?? largest;

  if (layer.type === 'hands') {
    const colour = main ? main.style.fill.color : contrast(design.background.fill.color);
    const accent = pool.map((l) => l.style.fill.color).find((c) => c.toLowerCase() !== colour.toLowerCase());
    layer.hour.color = colour;
    layer.minute.color = colour;
    if (accent) {
      if (layer.second) layer.second.color = accent;
      layer.capColor = accent;
    }
    return;
  }

  if (!pool.length) {
    layer.style.fill = solid(contrast(design.background.fill.color));
    return;
  }
  const alike = pool.find((l) => l.type === layer.type) ?? pool.find((l) => groupOf(layer.type).includes(l.type));
  if (alike) {
    // same kind of thing: set it exactly alike, which also lets the two share one set of digit pictures
    layer.style = structuredClone(alike.style);
    return;
  }
  const small = layer.type === 'time' ? undefined : pool.find((l) => l.type !== 'time');
  if (small) {
    // small type beside small type: same size too, but never the tile that belongs to another kind of digit
    layer.style = structuredClone(small.style);
    delete layer.style.plate;
    return;
  }
  layer.style = lookOf((layer.type === 'time' ? largest : main)!.style, layer.style);
}

/**
 * Fifty small landscapes. Each is an ordinary FaceDesign with vector artwork in flat colours, so the files stay
 * light. Kept apart from builtin-faces.ts: nothing here changes the faces defined there.
 */
import {
  DateLayer, FaceDesign, Hand, HandsLayer, LabelsLayer, Layer, TextStyle, TimeLayer, ValueLayer, newLayer, solid, textStyle,
} from './design.model';

// ---------- drawing ----------

const n = (v: number) => +v.toFixed(1);
const R = (x: number, y: number, w: number, h: number, f: string, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${extra}/>`;
const Ci = (x: number, y: number, r: number, f: string, o = 1) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${f}"${o < 1 ? ` fill-opacity="${o}"` : ''}/>`;
const P = (d: string, f: string, extra = '') => `<path d="${d}" fill="${f}" ${extra}/>`;
const L = (d: string, stroke: string, w = 1, extra = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const bands = (colors: string[], y0 = 0, h = (240 - y0) / colors.length) => colors.map((c, i) => R(0, n(y0 + i * h), 240, n(h + 0.6), c)).join('');

/** A filled wavy edge from `y` down to the bottom: sea, dunes, hills. */
function wave(y: number, amp: number, len: number, color: string, phase = 0, opacity = 1): string {
  let d = `M0 240V${n(y + amp * Math.sin(phase))}`;
  for (let x = 6; x <= 240; x += 6) d += `L${x} ${n(y + amp * Math.sin((x / len) * Math.PI * 2 + phase))}`;
  return P(d + 'V240Z', color, opacity < 1 ? `fill-opacity="${opacity}"` : '');
}

function peak(x: number, base: number, w: number, h: number, color: string, snow: string | null = null): string {
  const top = base - h;
  let out = P(`M${x - w / 2} ${base}L${x} ${top}L${x + w / 2} ${base}Z`, color);
  if (snow) {
    const k = 0.3, sw = (w / 2) * k, sy = top + h * k;
    out += P(`M${x} ${top}L${n(x + sw)} ${n(sy)}L${n(x + sw * 0.4)} ${n(sy - h * 0.06)}L${x} ${n(sy + h * 0.05)}L${n(x - sw * 0.5)} ${n(sy - h * 0.07)}L${n(x - sw)} ${n(sy)}Z`, snow);
  }
  return out;
}

function pine(x: number, y: number, s: number, color: string): string {
  let d = '';
  for (let i = 0; i < 3; i++) d += `M${n(x - s * (0.5 - i * 0.1))} ${n(y - s * i * 0.45)}L${x} ${n(y - s * (0.75 + i * 0.45))}L${n(x + s * (0.5 - i * 0.1))} ${n(y - s * i * 0.45)}Z`;
  return P(d, color) + R(n(x - s * 0.06), y, n(s * 0.12), n(s * 0.25), color);
}

function palm(x: number, y: number, s: number, trunk: string, leaf: string): string {
  const tx = x + s * 0.18, ty = y - s;
  let leaves = '';
  for (const [dx, dy] of [[-0.6, -0.1], [-0.45, 0.25], [0.6, -0.1], [0.5, 0.28], [0, -0.45]]) {
    leaves += L(`M${n(tx)} ${n(ty)}Q${n(tx + dx * s * 0.6)} ${n(ty + dy * s - s * 0.25)} ${n(tx + dx * s)} ${n(ty + dy * s + s * 0.12)}`, leaf, n(Math.max(2, s * 0.11)));
  }
  return L(`M${x} ${y}Q${n(x - s * 0.1)} ${n(y - s * 0.5)} ${n(tx)} ${n(ty)}`, trunk, n(Math.max(2, s * 0.09))) + leaves;
}

const cloud = (x: number, y: number, s: number, color: string, o = 1) =>
  `<g fill="${color}"${o < 1 ? ` fill-opacity="${o}"` : ''}><circle cx="${x}" cy="${y}" r="${n(s * 0.5)}"/><circle cx="${n(x + s * 0.55)}" cy="${n(y + s * 0.1)}" r="${n(s * 0.38)}"/><circle cx="${n(x - s * 0.55)}" cy="${n(y + s * 0.12)}" r="${n(s * 0.34)}"/><rect x="${n(x - s * 0.9)}" y="${n(y + s * 0.1)}" width="${n(s * 1.8)}" height="${n(s * 0.38)}" rx="${n(s * 0.19)}"/></g>`;

/** Repeatable scatter, so a face looks the same every time it is built. */
function scatter(seed: number, count: number, draw: (x: number, y: number, k: number) => string, ymin = 0, ymax = 240): string {
  let s = seed, out = '';
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < count; i++) out += draw(n(next() * 240), n(ymin + next() * (ymax - ymin)), next());
  return out;
}
const stars = (seed: number, count: number, color = '#ffffff', ymax = 150) => scatter(seed, count, (x, y, k) => Ci(x, y, 0.5 + k * 0.9, color, 0.5 + k * 0.5), 6, ymax);

// ---------- layers ----------

const OUTFIT = 'Outfit Variable', ARCHIVO = 'Archivo Variable', PLAYFAIR = 'Playfair Display Variable', OSWALD = 'Oswald Variable';
const F = (family: string, size: number, weight: number, color: string, patch: Partial<TextStyle> = {}): TextStyle =>
  textStyle({ family, size, weight, fill: solid(color), ...patch });
const T = (x: number, y: number, style: TextStyle, patch: Partial<TimeLayer> = {}): TimeLayer => ({ ...(newLayer('time') as TimeLayer), x, y, style, ...patch });
const W = (x: number, y: number, style: TextStyle): LabelsLayer => ({ ...(newLayer('weekday') as LabelsLayer), x, y, style });
const M = (x: number, y: number, style: TextStyle): LabelsLayer => ({ ...(newLayer('monthName') as LabelsLayer), x, y, style });
const D = (x: number, y: number, style: TextStyle, format: DateLayer['format'] = 'DD'): DateLayer => ({ ...(newLayer('date') as DateLayer), x, y, style, format, separator: '.' });
const V = (type: ValueLayer['type'], x: number, y: number, style: TextStyle): ValueLayer => ({ ...(newLayer(type) as ValueLayer), x, y, style, align: 'center' });
const none = (color: string): Hand => ({ length: 2, tail: 0, width: 1, color, shape: 'baton' });
const orb = (length: number, width: number, color: string): Hand => ({ length, tail: 0, width, color, shape: 'orb' });
const H = (x: number, y: number, hour: Hand, minute: Hand, second: Hand | null, capColor: string): HandsLayer =>
  ({ ...(newLayer('hands') as HandsLayer), x, y, hour, minute, second, capColor });
/** Weekday and day of the month side by side, the caption most scenes carry. */
const cap = (x: number, y: number, color: string, size = 11): Layer[] => [
  W(x - size * 1.3, y, F(OUTFIT, size, 600, color, { spacing: 2 })), D(x + size * 1.9, y, F(OUTFIT, size, 600, color)),
];

function scene(id: string, name: string, fill: [string, string | null], art: string, layers: Layer[], levels: 32 | 16 | 8 = 32): FaceDesign {
  return {
    id: `sc${id}`, name,
    background: {
      fill: { color: fill[0], color2: fill[1], angle: 0 },
      image: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">${art}</svg>`),
      imageScale: 1, imageX: 0, imageY: 0, dim: 0, ticks: 0, tickColor: '#5b6470',
    },
    layers, colourLevels: levels, updatedAt: 0,
  };
}

// ---------- water ----------

const ocean = () => scene('ocean', 'Ocean', ['#bfe6f2', '#f6e7c8'],
  Ci(120, 96, 30, '#ffd86b') + wave(118, 4, 80, '#58b7d6') + wave(140, 6, 110, '#2f93c2', 1) + wave(166, 7, 90, '#1e6fa3', 2.4) + wave(194, 8, 130, '#144f80', 0.7) +
  L('M40 132h18M150 128h26M30 150h16M186 152h20M100 214h40', '#ffffff', 2, 'stroke-opacity=".6"'),
  [T(120, 178, F(OUTFIT, 40, 700, '#ffffff'), { colon: true, gap: 2 }), ...cap(120, 44, '#1e6fa3')]);

const island = () => scene('island', 'Island', ['#8fd6ec', '#d9f2f4'],
  Ci(176, 62, 20, '#fff2b8') + cloud(64, 56, 22, '#ffffff') + wave(150, 3, 70, '#3fb3d1') + P('M62 156Q120 112 178 156Z', '#f1d9a0') + P('M84 156Q120 132 156 156Z', '#63b56a') +
  palm(118, 142, 46, '#8a5a34', '#2f8f4e') + palm(136, 146, 30, '#8a5a34', '#3aa55c') + wave(158, 4, 90, '#2a97c0', 1.2) + wave(184, 6, 120, '#1c74a3', 2.6),
  [T(120, 196, F(OUTFIT, 34, 700, '#ffffff'), { colon: true, gap: 2 }), ...cap(120, 26, '#1c74a3')]);

const lighthouse = () => scene('lighthouse', 'Lighthouse', ['#0b1630', '#22345c'],
  stars(11, 40, '#cfdcff', 120) + wave(176, 4, 90, '#12284a') + wave(196, 5, 120, '#0c1c36', 1.6) + P('M0 240V168Q40 150 86 172L104 240Z', '#070d1c') +
  P('M56 168L62 92H78L84 168Z', '#f3f1ea') + R(60, 112, 20, 12, '#d63a2f') + R(59, 142, 22, 12, '#d63a2f') + R(60, 78, 20, 14, '#1b2440') + P('M58 78L70 64L82 78Z', '#d63a2f'),
  [T(150, 120, F(OUTFIT, 34, 300, '#eef2ff'), { arrangement: 'stacked', colon: false, gap: 4 }), ...cap(150, 196, '#8ea3d6', 10),
    H(70, 85, none('#ffe89a'), none('#ffe89a'), { length: 150, tail: 0, width: 70, color: '#ffe89a', shape: 'beam' }, '#ffe89a')], 16);

const sailboat = () => scene('sailboat', 'Sailboat', ['#f7b267', '#f25c54'],
  Ci(120, 138, 46, '#ffe3a3') + wave(140, 3, 80, '#7a3b69') + wave(164, 5, 110, '#522b5b', 1.4) + wave(192, 6, 100, '#2f1b41', 2.8) +
  P('M150 132L150 84L186 132Z', '#fff5df') + P('M146 132L146 96L122 132Z', '#ffe3a3') + P('M116 136H192L182 148H126Z', '#2f1b41') + L('M70 150h40M150 168h36', '#ffe3a3', 2, 'stroke-opacity=".5"'),
  [T(92, 76, F(PLAYFAIR, 38, 600, '#3b1c3f'), { colon: true, gap: 2 }), ...cap(120, 206, '#f7b267')]);

const whale = () => scene('whale', 'Whale', ['#1f6f9c', '#082a4a'],
  wave(36, 4, 90, '#2b86b8', 0, 0.6) + P('M52 132Q92 86 158 112Q190 122 204 100Q206 128 192 140Q150 168 96 158Q70 154 52 132Z', '#0b3558') + P('M60 136Q100 156 150 150Q110 166 78 152Z', '#c9dfe8') +
  Ci(86, 126, 2.4, '#ffffff') + P('M200 100L220 88L212 110Z', '#0b3558') + scatter(5, 14, (x, y, k) => Ci(x, y, 1 + k * 2.4, '#bfe4f5', 0.35), 60, 220),
  [T(120, 196, F(OUTFIT, 34, 300, '#e6f4fb'), { colon: true, gap: 3 }), ...cap(120, 60, '#bfe4f5')]);

const reef = () => scene('reef', 'Reef', ['#39b6c9', '#0e5f86'],
  P('M70 0L40 240H90L110 0Z', '#ffffff', 'fill-opacity=".08"') + P('M150 0L150 240H190L176 0Z', '#ffffff', 'fill-opacity=".07"') + wave(206, 6, 80, '#0a3d5a') +
  L('M44 214V176M44 190L32 178M44 198L56 184M70 214V186M70 198L80 188', '#ff7a8a', 4) + L('M188 214V170M188 186L176 172M188 194L202 180M164 214V192', '#ffb347', 4) +
  P('M96 130Q112 118 128 130Q112 142 96 130ZM128 130L140 122V138Z', '#ffd24c') + Ci(104, 128, 1.6, '#0a3d5a') + P('M150 92Q162 84 174 92Q162 100 150 92ZM174 92L182 86V98Z', '#ff8f5e') +
  scatter(8, 10, (x, y, k) => Ci(x, y, 1 + k * 2, '#ffffff', 0.4), 30, 200),
  [T(120, 60, F(OUTFIT, 38, 700, '#ffffff'), { colon: true, gap: 2 }), ...cap(120, 160, '#d7f5fa')]);

const jellyfish = () => scene('jelly', 'Jellyfish', ['#12072e', '#050312'],
  scatter(21, 26, (x, y, k) => Ci(x, y, 0.6 + k, '#7c6bff', 0.5)) + Ci(86, 96, 40, '#b388ff', 0.16) + P('M54 100A32 30 0 0 1 118 100Q102 108 86 104Q70 108 54 100Z', '#c9a7ff') +
  L('M62 104Q58 130 66 154M76 106Q80 136 72 164M88 106Q84 140 92 170M100 106Q106 132 98 158M110 104Q116 126 108 148', '#e6d4ff', 1.6) +
  Ci(176, 150, 22, '#5ee6d6', 0.14) + P('M158 152A18 17 0 0 1 194 152Q176 160 158 152Z', '#7ff0e2') + L('M164 156Q162 172 166 186M176 158Q178 176 174 192M188 156Q190 170 186 182', '#c9fbf5', 1.3),
  [T(168, 60, F(OUTFIT, 26, 300, '#f0e9ff'), { colon: true, gap: 2 }), ...cap(92, 200, '#b9a4ff', 10)], 16);

const iceberg = () => scene('iceberg', 'Iceberg', ['#dff3fb', '#a9d8ee'],
  P('M82 118L104 70L122 92L140 58L164 118Z', '#ffffff') + P('M122 92L140 58L164 118H132Z', '#d7eef7') + R(0, 118, 240, 122, '#1f6d9a') + R(0, 118, 240, 3, '#bfe7f7') +
  P('M70 121L96 196L128 226L156 190L176 121Z', '#6fc0de', 'fill-opacity=".75"') + P('M128 121V226L156 190L176 121Z', '#4aa3c6', 'fill-opacity=".6"'),
  [T(120, 34, F(ARCHIVO, 22, 700, '#1f6d9a'), { colon: true, gap: 1 }), W(48, 150, F(OUTFIT, 11, 600, '#dff3fb', { spacing: 2 })), D(200, 150, F(OUTFIT, 13, 600, '#dff3fb'))]);

const surf = () => scene('surf', 'Surf', ['#fbe9c9', '#f6d6a0'],
  Ci(60, 60, 22, '#f08a4b') + P('M0 240V150Q30 150 50 120Q80 70 140 64Q196 62 206 108Q180 84 150 96Q118 110 120 150Q124 190 180 196Q214 198 240 180V240Z', '#1d5c8a') +
  P('M50 120Q80 70 140 64Q196 62 206 108Q196 76 150 76Q96 78 62 124Z', '#ffffff') + P('M0 240V186Q60 170 120 196Q180 220 240 198V240Z', '#144266') +
  scatter(3, 12, (x, y, k) => Ci(120 + x * 0.4, 60 + y * 0.2, 1 + k * 2, '#ffffff', 0.9), 0, 240),
  [T(166, 150, F(ARCHIVO, 34, 800, '#ffffff'), { arrangement: 'stacked', colon: false, gap: 2 }), ...cap(150, 30, '#1d5c8a')]);

const koi = () => scene('koi', 'Koi', ['#1c5a5a', '#123f44'],
  [[70, 70, 34], [170, 160, 40], [150, 60, 22]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#3f8a86" stroke-width="1"/><circle cx="${x}" cy="${y}" r="${r * 0.6}" fill="none" stroke="#3f8a86" stroke-width="1"/>`).join('') +
  P('M92 150Q120 120 150 140Q132 156 108 160Q98 160 92 150ZM150 140L170 126L164 152Z', '#ff7b39') + P('M110 140Q124 134 136 142Q124 150 110 140Z', '#ffffff') + Ci(100, 149, 1.6, '#1b1b1b') +
  P('M150 90Q128 66 100 80Q116 96 138 98Q146 98 150 90ZM100 80L82 70L88 94Z', '#f4f1ea') + P('M132 82Q120 78 112 84Q122 92 132 82Z', '#e2352b') + Ci(143, 89, 1.5, '#1b1b1b') +
  Ci(44, 170, 18, '#3f9a5c') + P('M44 170L62 164V176Z', '#1c5a5a') + Ci(196, 84, 13, '#3f9a5c') + Ci(52, 162, 4, '#ffc4d6'),
  [T(120, 206, F(PLAYFAIR, 24, 600, '#e9f5ef'), { colon: true, gap: 2 }), ...cap(120, 28, '#9fd6c8', 10)]);

// ---------- land ----------

const alps = () => scene('alps', 'Alps', ['#bfe0f5', '#eaf6fb'],
  Ci(186, 50, 16, '#fff6c9') + peak(70, 170, 150, 100, '#7f95b3', '#ffffff') + peak(170, 170, 170, 124, '#5f7799', '#ffffff') + peak(120, 176, 120, 74, '#93a8c4', '#ffffff') +
  wave(170, 5, 120, '#3f6b4c') + [20, 44, 66, 180, 204, 222].map((x, i) => pine(x, 186 + (i % 2) * 6, 20, '#234a33')).join('') + wave(198, 3, 90, '#2f5a3e', 2),
  [T(120, 214, F(OUTFIT, 22, 700, '#ffffff'), { colon: true, gap: 1 }), ...cap(64, 40, '#4b6688')]);

const k2 = () => scene('k2', 'Karakoram', ['#3b2f63', '#f4a6a0'],
  stars(4, 20, '#ffffff', 70) + peak(120, 190, 190, 160, '#2c2647', '#ffd9d2') + peak(40, 190, 120, 84, '#3b3460', '#f4c2bd') + peak(204, 190, 130, 96, '#3b3460', '#f4c2bd') + wave(188, 3, 100, '#1b1730'),
  [T(120, 210, F(OSWALD, 24, 500, '#ffe6e0'), { colon: true, gap: 2 }), ...cap(120, 24, '#ffe6e0', 10)]);

const desert = () => scene('desert', 'Desert', ['#ffd9a0', '#f7a65a'],
  Ci(170, 70, 26, '#fff3cf') + wave(140, 10, 200, '#e8924a', 0.6) + wave(162, 12, 160, '#d67638', 2.4) + wave(190, 9, 220, '#b85a2a', 4) +
  L('M56 176V140M56 158H44V146M56 150H68V136', '#2f6b47', 7) + L('M196 196V172M196 184H186V176', '#2f6b47', 5),
  [T(104, 82, F(OSWALD, 44, 600, '#7a3a1c'), { colon: true, gap: 2 }), ...cap(120, 216, '#ffe2bd')]);

const pyramids = () => scene('pyramids', 'Pyramids', ['#2a2356', '#e98a5b'],
  stars(9, 24, '#fff1d6', 90) + Ci(60, 64, 14, '#fff1d6') + Ci(66, 60, 12, '#2f2759') + P('M60 180L130 84L200 180Z', '#d9a15c') + P('M130 84L200 180H150Z', '#b47a3f') +
  P('M10 180L62 116L114 180Z', '#c48f4f') + P('M62 116L114 180H80Z', '#9c6a35') + P('M168 180L206 132L240 180Z', '#c48f4f') + wave(180, 3, 140, '#8a5a2c') + wave(200, 4, 110, '#6d4420', 2),
  [T(150, 50, F(PLAYFAIR, 28, 600, '#fff1d6'), { colon: true, gap: 2 }), ...cap(120, 216, '#f3cf9b')]);

const canyon = () => scene('canyon', 'Canyon', ['#9fd3e8', '#f3d9b8'],
  bands(['#e9a36b', '#d98450', '#c4673c', '#a84f30', '#8a3d28'], 110, 26) + P('M0 110V60H50V84H88V70H120V240H0Z', '#c4673c') + P('M0 130H120V110H0Z', '#d98450') +
  P('M240 110V50H196V78H160V96H138V240H240Z', '#b85a34') + P('M138 126H240V110H138Z', '#cf7746') + P('M120 240V150Q130 190 124 240Z', '#5fb6d0') + Ci(64, 36, 12, '#fff3cf'),
  [T(130, 38, F(OSWALD, 26, 600, '#7a3320'), { colon: true, gap: 2 }), ...cap(62, 150, '#ffe2c4', 10)]);

const savanna = () => scene('savanna', 'Savanna', ['#ffcf6b', '#f2703d'],
  Ci(120, 150, 50, '#ffe9a8') + wave(160, 3, 160, '#5a2a1a') + L('M150 162V112M150 130L130 112M150 122L172 104', '#2a1410', 4) +
  P('M96 112Q130 86 172 92Q200 94 206 108Q176 100 150 108Q120 112 96 112Z', '#2a1410') + L('M40 164V150M44 164V154M200 166V152M206 166V156', '#2a1410', 2),
  [T(120, 198, F(OUTFIT, 30, 700, '#ffe9a8'), { colon: true, gap: 2 }), ...cap(120, 40, '#7a2c14')]);

const forest = () => scene('forest', 'Forest', ['#dfeee6', '#a9cdbf'],
  wave(120, 8, 140, '#8fbcae') + [10, 40, 76, 110, 150, 186, 220].map((x) => pine(x, 150, 34, '#6ba394')).join('') + wave(150, 6, 120, '#4f8a7b', 1) +
  [24, 60, 96, 134, 170, 208].map((x) => pine(x, 182, 42, '#2f6b5c')).join('') + wave(186, 5, 100, '#1f4d42', 2.5) + [0, 46, 120, 196, 240].map((x) => pine(x, 222, 50, '#123229')).join(''),
  [T(120, 60, F(OUTFIT, 40, 300, '#1f4d42'), { colon: true, gap: 3 }), ...cap(120, 96, '#2f6b5c')]);

const bamboo = () => scene('bamboo', 'Bamboo', ['#eef3d8', '#cfe0a8'],
  [[34, 12, '#5d9a3f'], [62, 9, '#78b24e'], [182, 11, '#5d9a3f'], [208, 8, '#78b24e'], [16, 7, '#8cc25e']].map(([x, w, c]) =>
    R(+x - +w / 2, 0, +w, 240, String(c)) + [40, 98, 150, 204].map((y) => R(+x - +w / 2 - 1, y + (+x % 20), +w + 2, 2.4, '#2f5d22')).join('')).join('') +
  P('M62 60Q84 50 100 58Q84 66 62 60ZM182 110Q160 98 144 106Q160 116 182 110ZM34 150Q54 142 68 150Q54 158 34 150Z', '#4f8f35'),
  [T(122, 118, F(PLAYFAIR, 44, 500, '#2f4a1f'), { arrangement: 'stacked', colon: false, gap: 4 }), ...cap(122, 204, '#4f7a35')]);

const meadow = () => scene('meadow', 'Meadow', ['#aee0f5', '#e7f6fb'],
  Ci(52, 56, 20, '#ffe27a') + cloud(170, 52, 24, '#ffffff') + wave(140, 10, 200, '#8fd07a', 1) + wave(164, 8, 150, '#62b85a', 3) + wave(192, 6, 180, '#3f9a48', 5) +
  scatter(14, 22, (x, y, k) => Ci(x, y, 2 + k, ['#ffffff', '#ffd24c', '#ff8fa3'][Math.floor(k * 3)]), 170, 232),
  [T(120, 104, F(OUTFIT, 42, 800, '#2f7a3c'), { colon: true, gap: 2 }), ...cap(120, 26, '#3f8ab0')]);

const lavender = () => scene('lavender', 'Lavender', ['#ffd6c2', '#f6a6b8'],
  Ci(120, 96, 30, '#fff0d0') + wave(100, 5, 200, '#8a6bb5') + P('M0 240V128L240 112V240Z', '#6b4fa0') +
  [-60, -20, 20, 60, 100, 140, 180, 220, 260, 300].map((x) => L(`M120 112L${x} 240`, '#9f86d6', 6)).join('') + L('M196 112V86M190 96H202', '#3d2b63', 3) + P('M188 112L196 100L204 112Z', '#3d2b63'),
  [T(120, 180, F(PLAYFAIR, 36, 600, '#fff0f6'), { colon: true, gap: 2 }), ...cap(120, 36, '#6b4fa0')]);

const autumn = () => scene('autumn', 'Autumn', ['#fbe3b5', '#f5c27a'],
  wave(160, 6, 180, '#c4662a') + [[40, 30, '#e2572b'], [90, 38, '#f08a24'], [150, 34, '#d9411e'], [202, 30, '#f2a93b']].map(([x, r, c]) =>
    R(+x - 3, 120, 6, 50, '#5a3018') + Ci(+x, 110, +r, String(c)) + Ci(+x - +r * 0.5, 124, +r * 0.6, String(c)) + Ci(+x + +r * 0.5, 122, +r * 0.6, String(c))).join('') +
  wave(180, 5, 140, '#9c4a1e', 2) + scatter(6, 16, (x, y, k) => R(x, y, 4, 3, ['#e2572b', '#f2a93b', '#d9411e'][Math.floor(k * 3)], `transform="rotate(${Math.round(k * 90)} ${x} ${y})"`), 176, 236),
  [T(120, 46, F(PLAYFAIR, 32, 700, '#6b2f12'), { colon: true, gap: 2 }), ...cap(120, 210, '#fbe3b5')]);

const volcano = () => scene('volcano', 'Volcano', ['#2b1220', '#7a1f1a'],
  cloud(120, 44, 30, '#4a2a33', 0.9) + cloud(150, 30, 20, '#5a3540', 0.8) + P('M24 200L96 82H144L216 200Z', '#2a1a1f') + P('M96 82H144L134 98L124 90L112 102L104 92Z', '#ff6a2b') +
  L('M112 100Q106 140 92 170M128 94Q136 136 150 160', '#ff8f3d', 4) + Ci(120, 76, 14, '#ffb84d', 0.5) + wave(196, 4, 120, '#14090d'),
  [T(120, 214, F(OSWALD, 24, 600, '#ffb84d'), { colon: true, gap: 2 }), ...cap(120, 180, '#f0c8b4', 9)], 16);

const oasis = () => scene('oasis', 'Oasis', ['#fde2a8', '#f6b866'],
  Ci(60, 52, 18, '#fff5d6') + wave(132, 10, 220, '#e9a04c', 1) + wave(160, 8, 180, '#d98838', 3.2) + `<ellipse cx="120" cy="186" rx="62" ry="16" fill="#3aa7c4"/><ellipse cx="120" cy="184" rx="50" ry="10" fill="#6fd0e2"/>` +
  palm(80, 176, 54, '#7a4d2a', '#2f8a4c') + palm(160, 178, 46, '#7a4d2a', '#3aa55c') + palm(124, 172, 34, '#7a4d2a', '#2f8a4c'),
  [T(150, 62, F(OUTFIT, 30, 700, '#7a4016'), { colon: true, gap: 2 }), ...cap(120, 218, '#fff0cf')]);

const waterfall = () => scene('waterfall', 'Waterfall', ['#c9ecd9', '#8fd0b5'],
  P('M0 240V60Q40 40 96 64V240Z', '#2f6b4f') + P('M240 240V54Q196 38 144 64V240Z', '#3a7d5c') + R(96, 62, 48, 150, '#dff6ff') + L('M106 66V206M120 66V210M134 66V204', '#9fdcf2', 3) +
  `<ellipse cx="120" cy="212" rx="70" ry="14" fill="#6fc6e0"/>` + Ci(100, 208, 9, '#ffffff', 0.8) + Ci(124, 212, 11, '#ffffff', 0.8) + Ci(142, 207, 8, '#ffffff', 0.8) + pine(40, 110, 30, '#1f4d38') + pine(204, 100, 34, '#1f4d38'),
  [T(120, 34, F(OUTFIT, 24, 700, '#1f4d38'), { colon: true, gap: 2 }), W(48, 170, F(OUTFIT, 10, 600, '#dff6ee', { spacing: 2 })), D(196, 170, F(OUTFIT, 12, 700, '#dff6ee'))]);

// ---------- sky and weather ----------

const northern = () => scene('northern', 'Northern lights', ['#071526', '#0f2b3d'],
  stars(31, 40, '#dff6ff', 110) + L('M-10 90Q50 30 110 70T250 50', '#3dffa8', 16, 'stroke-opacity=".35"') + L('M-10 110Q60 60 120 96T250 82', '#56e0ff', 10, 'stroke-opacity=".3"') +
  L('M-10 76Q40 20 100 52T250 30', '#a37bff', 8, 'stroke-opacity=".3"') + wave(176, 6, 160, '#e9f4f7') + [30, 62, 180, 212].map((x) => pine(x, 186, 30, '#0d2a2a')).join('') + wave(204, 4, 120, '#cfe3ea', 2),
  [T(120, 140, F(OUTFIT, 36, 300, '#eafff6'), { colon: true, gap: 3 }), ...cap(120, 222, '#35596a', 10)], 16);

const rain = () => scene('rain', 'Rain', ['#5d6f86', '#8798ad'],
  cloud(80, 60, 34, '#3f4d61') + cloud(160, 52, 40, '#34414f') + cloud(120, 74, 30, '#46566b') +
  scatter(17, 46, (x, y) => `<rect x="${x}" y="${y}" width="1.6" height="12" rx=".8" fill="#cfe1f2" fill-opacity=".7" transform="rotate(14 ${x} ${y})"/>`, 96, 232),
  [T(120, 150, F(OUTFIT, 44, 700, '#f2f7fc'), { colon: true, gap: 2 }), ...cap(120, 198, '#dbe6f2')]);

const snowfall = () => scene('snow', 'Snowfall', ['#27364f', '#5d7391'],
  wave(160, 8, 200, '#dfe9f3', 1) + wave(186, 6, 160, '#f5f9fc', 3) + R(92, 138, 46, 30, '#7a4a2f') + P('M86 140L115 114L144 140Z', '#f5f9fc') + R(110, 150, 10, 18, '#ffd66b') + R(128, 118, 7, 14, '#5a3521') +
  pine(48, 168, 34, '#1f4038') + pine(190, 172, 40, '#1f4038') + scatter(23, 44, (x, y, k) => Ci(x, y, 0.8 + k * 1.6, '#ffffff', 0.85), 0, 236),
  [T(120, 62, F(OUTFIT, 40, 300, '#f5f9fc'), { colon: true, gap: 3 }), ...cap(120, 216, '#5d7391')]);

const rainbow = () => scene('rainbow', 'Rainbow', ['#bfe6fb', '#eaf7fe'],
  ['#ff5e5b', '#ff9f43', '#ffd93d', '#6bcB77', '#4d96ff', '#8e6bdb'].map((c, i) => `<circle cx="120" cy="170" r="${98 - i * 9}" fill="none" stroke="${c}" stroke-width="9"/>`).join('') +
  R(0, 170, 240, 70, '#eaf7fe') + cloud(44, 168, 30, '#ffffff') + cloud(196, 168, 30, '#ffffff') + wave(206, 4, 160, '#8fd07a'),
  [T(120, 148, F(OUTFIT, 24, 800, '#3a5a8c'), { colon: true, gap: 1 }), ...cap(120, 192, '#3a5a8c')]);

const balloon = (x: number, y: number, s: number, a: string, b: string) =>
  `<ellipse cx="${x}" cy="${y}" rx="${n(s * 0.8)}" ry="${s}" fill="${a}"/><ellipse cx="${x}" cy="${y}" rx="${n(s * 0.36)}" ry="${s}" fill="${b}"/>` +
  L(`M${n(x - s * 0.5)} ${n(y + s * 0.8)}L${n(x - s * 0.18)} ${n(y + s * 1.5)}M${n(x + s * 0.5)} ${n(y + s * 0.8)}L${n(x + s * 0.18)} ${n(y + s * 1.5)}`, '#6b4a2e', 1) + R(n(x - s * 0.2), n(y + s * 1.5), n(s * 0.4), n(s * 0.3), '#8a5a34');
const balloons = () => scene('balloons', 'Balloons', ['#ffd3b4', '#ffe9c9'],
  Ci(196, 150, 34, '#fff3cf') + cloud(40, 170, 26, '#ffffff', 0.8) + balloon(70, 70, 30, '#e8503a', '#ffd166') + balloon(170, 56, 20, '#2f9bb8', '#f6f1e4') + balloon(132, 120, 14, '#8e5bc0', '#ffc4d6') +
  wave(196, 8, 200, '#c98a5a') + wave(214, 6, 160, '#a86a42', 2),
  [T(120, 178, F(OUTFIT, 30, 800, '#7a3a22'), { colon: true, gap: 2 }), ...cap(60, 142, '#a85a36', 10)]);

const cloudtop = () => scene('cloudtop', 'Above the clouds', ['#4a74d9', '#ffc9a8'],
  Ci(120, 126, 34, '#fff1d2') + cloud(30, 150, 44, '#ffe2cf') + cloud(120, 164, 60, '#fff4ea') + cloud(214, 152, 46, '#ffe2cf') + cloud(70, 196, 60, '#ffffff') + cloud(180, 200, 64, '#ffffff') + R(0, 210, 240, 30, '#ffffff'),
  [T(120, 62, F(OUTFIT, 42, 200, '#ffffff'), { colon: true, gap: 3 }), ...cap(120, 214, '#6f86c9')]);

const storm = () => scene('storm', 'Storm', ['#1a1c2c', '#3a3f5c'],
  cloud(70, 56, 40, '#2a2d42') + cloud(160, 48, 46, '#23263a') + cloud(120, 70, 36, '#30344c') + P('M126 84L98 136H120L104 184L152 122H128L144 84Z', '#ffe45c') +
  scatter(29, 30, (x, y) => `<rect x="${x}" y="${y}" width="1.4" height="10" fill="#9aa6d6" fill-opacity=".6" transform="rotate(18 ${x} ${y})"/>`, 100, 236),
  [T(60, 170, F(OSWALD, 34, 600, '#f2f4ff'), { arrangement: 'stacked', colon: false, gap: 4 }), ...cap(158, 196, '#9aa6d6', 10)]);

const kite = (x: number, y: number, s: number, a: string, b: string, tail: string) =>
  P(`M${x} ${y - s}L${x + s * 0.7} ${y}L${x} ${y + s * 1.2}L${x - s * 0.7} ${y}Z`, a) + P(`M${x} ${y - s}L${x + s * 0.7} ${y}L${x} ${y}Z`, b) + L(tail, '#5b6b7a', 1);
const kites = () => scene('kites', 'Kites', ['#8fd3f4', '#e3f6fd'],
  cloud(180, 60, 22, '#ffffff') + kite(66, 62, 20, '#ff5e5b', '#ffd93d', 'M66 86Q80 120 60 150T90 220') + kite(150, 96, 14, '#4d96ff', '#6bcB77', 'M150 113Q160 140 144 170T168 226') +
  kite(196, 130, 10, '#8e6bdb', '#ffc4d6', 'M196 142Q204 170 190 200') + wave(214, 5, 160, '#7ac46a'),
  [T(120, 176, F(OUTFIT, 34, 800, '#2f6f9a'), { colon: true, gap: 2 }), ...cap(120, 30, '#2f6f9a')]);

// ---------- night and space ----------

const moonrise = () => scene('moonrise', 'Moonrise', ['#0d1230', '#2a2f63'],
  stars(41, 40, '#dfe4ff', 120) + Ci(120, 132, 64, '#f6efd8') + Ci(98, 112, 10, '#e2d9bd') + Ci(140, 150, 14, '#e2d9bd') + Ci(146, 104, 6, '#e2d9bd') +
  wave(176, 8, 180, '#1a1f45', 1) + wave(198, 6, 140, '#10142e', 3) + pine(40, 196, 30, '#080b1c') + pine(200, 200, 36, '#080b1c'),
  [T(120, 132, F(PLAYFAIR, 34, 700, '#2a2f63'), { colon: true, gap: 2 }), ...cap(120, 222, '#8a93d6', 10)]);

const camp = () => scene('camp', 'Camp', ['#0f1a33', '#27365f'],
  stars(51, 46, '#eaf0ff', 130) + wave(176, 5, 200, '#16263a') + P('M70 196L112 130L154 196Z', '#e8743c') + P('M112 130L154 196H126Z', '#c4562a') + P('M104 196L112 172L120 196Z', '#3a1c12') +
  P('M176 196Q170 178 180 166Q182 178 190 172Q196 186 190 196Z', '#ffb347') + P('M180 196Q178 186 184 180Q190 188 186 196Z', '#fff0a8') + L('M170 198L196 192M170 192L196 198', '#5a3521', 3) +
  pine(30, 186, 40, '#0a1422') + pine(214, 182, 44, '#0a1422'),
  [T(120, 70, F(OUTFIT, 36, 300, '#eaf0ff'), { colon: true, gap: 3 }), ...cap(120, 218, '#7f93c9', 10)]);

const saturn = () => scene('saturn', 'Saturn', ['#0a0a1a', '#1a1433'],
  stars(61, 50, '#e9e4ff', 236) + `<ellipse cx="120" cy="112" rx="96" ry="22" fill="none" stroke="#d9b98a" stroke-width="7" transform="rotate(-18 120 112)"/>` + Ci(120, 112, 46, '#e8c48a') +
  R(74, 96, 92, 8, '#d6a968', 'transform="rotate(-18 120 112)"') + R(74, 116, 92, 6, '#c99a5a', 'transform="rotate(-18 120 112)"') +
  `<path d="M28 142A96 22 -18 0 0 212 82" fill="none" stroke="#f1dcb8" stroke-width="7"/>`,
  [T(120, 196, F(OUTFIT, 30, 300, '#f1e6d0'), { colon: true, gap: 3 }), ...cap(120, 30, '#a99ad6', 10)]);

const earthrise = () => scene('earthrise', 'Earthrise', ['#04050c', null],
  stars(71, 60, '#ffffff', 150) + Ci(160, 78, 34, '#2f7fd6') + P('M136 66Q150 52 168 58Q160 72 146 76ZM160 88Q176 84 188 94Q176 106 162 100Z', '#4fb36a') + P('M132 72Q150 66 170 74', 'none', 'stroke="#ffffff" stroke-width="3" stroke-opacity=".7"') +
  P('M160 44A34 34 0 0 0 160 112A40 34 0 0 1 160 44Z', '#04050c', 'fill-opacity=".55"') + wave(170, 8, 260, '#b9b6ae', 0.4) + wave(190, 5, 200, '#96938b', 2) +
  Ci(60, 196, 12, '#8a877f') + Ci(150, 214, 16, '#8a877f') + Ci(204, 196, 7, '#8a877f'),
  [T(70, 110, F(OUTFIT, 30, 300, '#f2f2ee'), { arrangement: 'stacked', colon: false, gap: 4 }), ...cap(120, 226, '#3a3833', 9)]);

const comet = () => scene('comet', 'Comet', ['#0b1028', '#1c1440'],
  stars(81, 50, '#e6ebff', 236) + P('M196 54L40 150L60 164Z', '#7fd6ff', 'fill-opacity=".25"') + P('M196 54L70 128L84 140Z', '#bfeaff', 'fill-opacity=".45"') + Ci(196, 54, 9, '#ffffff') + Ci(196, 54, 16, '#bfeaff', 0.3) +
  wave(206, 5, 180, '#080b1c'),
  [T(132, 176, F(OUTFIT, 38, 200, '#f2f5ff'), { colon: true, gap: 3 }), ...cap(70, 44, '#8f9bd6', 10)]);

const galaxy = () => scene('galaxy', 'Galaxy', ['#070512', null],
  stars(91, 40, '#c9c4ff', 236) + (() => {
    let out = '';
    for (let arm = 0; arm < 3; arm++) for (let i = 4; i < 60; i++) {
      const a = i * 0.24 + (arm * Math.PI * 2) / 3, r = 4 + i * 1.6;
      out += Ci(120 + r * Math.cos(a), 110 + r * Math.sin(a) * 0.62, 0.7 + (60 - i) * 0.035, ['#ffd9f2', '#b9a4ff', '#7fd6ff'][arm], 0.85);
    }
    return out;
  })() + Ci(120, 110, 12, '#fff3d6') + Ci(120, 110, 22, '#ffd9f2', 0.25),
  [T(120, 200, F(OUTFIT, 28, 300, '#efeaff'), { colon: true, gap: 3 }), ...cap(120, 26, '#8f86c9', 10)], 16);

const fireflies = () => scene('fireflies', 'Fireflies', ['#0c1f1c', '#06120f'],
  wave(180, 6, 160, '#0a1a16') + L('M30 240V170M40 240V184M52 240V160M190 240V166M202 240V180M214 240V158M120 240V190M132 240V176', '#143a2c', 3) +
  scatter(33, 16, (x, y, k) => Ci(x, y, 5 + k * 4, '#d8ff6b', 0.14) + Ci(x, y, 1.6 + k, '#f2ffb0'), 40, 190),
  [T(120, 110, F(OUTFIT, 40, 300, '#f2ffd6'), { colon: true, gap: 3 }), ...cap(120, 150, '#8fb86a', 10),
    H(120, 120, none('#0c1f1c'), none('#0c1f1c'), orb(104, 6, '#f2ffb0'), '#0a1a16')], 16);

const nightFlight = () => scene('nightflight', 'Night flight', ['#0a1030', '#1c2a5c'],
  stars(101, 30, '#e6ebff', 110) + Ci(190, 50, 16, '#f6efd8') + cloud(60, 130, 40, '#27386e', 0.9) + cloud(180, 144, 50, '#223063', 0.9) + R(0, 176, 240, 64, '#070b1f') +
  scatter(44, 70, (x, y, k) => R(x, y, 2, 2, ['#ffd66b', '#ffb347', '#ffffff'][Math.floor(k * 3)], 'fill-opacity=".9"'), 182, 236) +
  P('M70 84L112 78L122 66H128L124 80L146 82L152 76H156L154 86L150 88L124 90L128 104H122L110 92L72 90Z', '#e6ebff'),
  [T(120, 150, F(OUTFIT, 28, 300, '#f2f5ff'), { colon: true, gap: 3 }), ...cap(72, 40, '#8f9bd6', 10)]);

// ---------- places ----------

const skyline = () => scene('skyline', 'Skyline', ['#2b2459', '#f08a5d'],
  Ci(120, 150, 44, '#ffd7a0') + [[8, 60], [36, 96], [60, 70], [88, 120], [118, 84], [146, 110], [176, 66], [204, 100], [226, 76]].map(([x, h], i) =>
    R(x, 190 - h, 26, h + 50, i % 2 ? '#1a1638' : '#241e4a') + scatter(i + 2, 6, (wx, wy) => R(x + 4 + (wx % 16), 196 - h + (wy % Math.max(8, h - 12)), 3, 4, '#ffd66b'), 0, 240)).join('') + R(0, 206, 240, 34, '#0f0c24'),
  [T(120, 46, F(OUTFIT, 34, 700, '#ffe9cf'), { colon: true, gap: 2 }), ...cap(120, 222, '#f08a5d', 10)]);

const minar = () => scene('minar', 'Minar', ['#2a1b4d', '#f29f6b'],
  stars(111, 16, '#fff1d6', 80) + Ci(52, 50, 13, '#fff1d6') + Ci(58, 46, 11, '#32215a') + R(0, 176, 240, 64, '#150d2b') +
  P('M84 176V132A36 40 0 0 1 156 132V176Z', '#150d2b') + L('M120 92V78', '#150d2b', 2) + Ci(120, 76, 3, '#150d2b') +
  [[40, 100], [200, 100], [66, 60], [174, 60]].map(([x, h]) => R(x - 5, 176 - h, 10, h, '#150d2b') + P(`M${x - 8} ${176 - h}H${x + 8}L${x} ${176 - h - 18}Z`, '#150d2b') + R(x - 7, 176 - h * 0.6, 14, 3, '#150d2b')).join('') +
  P('M100 176V152A8 10 0 0 1 116 152V176ZM124 176V152A8 10 0 0 1 140 152V176Z', '#f29f6b', 'fill-opacity=".8"'),
  [T(120, 206, F(PLAYFAIR, 24, 600, '#fde6cf'), { colon: true, gap: 2 }), ...cap(170, 30, '#fde6cf', 10)]);

const bridge = () => scene('bridge', 'Bridge', ['#f6c9a8', '#fbe6d2'],
  Ci(60, 70, 24, '#fff3df') + wave(182, 3, 120, '#7fa9bf') + R(0, 150, 240, 6, '#c4402f') + R(62, 70, 10, 120, '#c4402f') + R(168, 70, 10, 120, '#c4402f') + R(58, 92, 18, 5, '#c4402f') + R(164, 92, 18, 5, '#c4402f') +
  L('M-10 120Q30 150 67 72Q120 176 173 72Q210 150 250 120', '#c4402f', 2.4) + [20, 40, 86, 104, 120, 136, 154, 200, 220].map((x) => L(`M${x} 150V${x > 67 && x < 173 ? 150 - Math.abs(120 - x) * 0.9 - 6 : 128}`, '#c4402f', 1)).join('') +
  cloud(40, 168, 40, '#ffffff', 0.85) + cloud(190, 172, 46, '#ffffff', 0.85) + wave(206, 4, 100, '#5f8ba3', 2),
  [T(120, 40, F(OSWALD, 28, 500, '#8a2b1f'), { colon: true, gap: 2 }), ...cap(120, 224, '#fbe6d2', 10)]);

const windmill = () => scene('windmill', 'Windmill', ['#bfe4f7', '#fdf0cf'],
  Ci(190, 56, 18, '#fff2b8') + cloud(54, 50, 22, '#ffffff') + wave(180, 6, 200, '#9fcf6a', 1) + wave(202, 4, 150, '#6fae4a', 3) +
  P('M96 190L108 104H132L144 190Z', '#f6efe2') + P('M104 104L120 86L136 104Z', '#b5462f') + R(114, 160, 12, 30, '#7a4a2f') + R(115, 126, 10, 10, '#7fb6d6') +
  scatter(12, 14, (x, y) => L(`M${x} ${y}v-8`, '#e0503a', 2) + Ci(x, y - 9, 2.4, '#e0503a'), 206, 234),
  [T(190, 120, F(OUTFIT, 24, 700, '#3f6f2f'), { arrangement: 'stacked', colon: false, gap: 3 }), ...cap(52, 100, '#3f7fa8', 10),
    H(120, 100, { length: 46, tail: 46, width: 9, color: '#8a5a34', shape: 'baton' }, none('#5a3521'), { length: 46, tail: 46, width: 9, color: '#a8703f', shape: 'baton' }, '#5a3521')]);

const ferris = () => scene('ferris', 'Ferris wheel', ['#3a2a6b', '#f7a6a0'],
  stars(121, 14, '#fff1e6', 70) + `<circle cx="120" cy="112" r="70" fill="none" stroke="#fff1e6" stroke-width="3"/><circle cx="120" cy="112" r="50" fill="none" stroke="#fff1e6" stroke-width="1"/>` +
  Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6, x = 120 + 70 * Math.cos(a), y = 112 + 70 * Math.sin(a); return L(`M120 112L${n(x)} ${n(y)}`, '#fff1e6', 1) + R(n(x - 5), n(y - 2), 10, 9, ['#ffd66b', '#7fd6ff', '#ff8fa3'][i % 3], 'rx="2"'); }).join('') +
  L('M120 112L92 206M120 112L148 206', '#1f1640', 4) + R(0, 204, 240, 36, '#1f1640') + scatter(9, 20, (x, y, k) => R(x, y, 2, 2, k > 0.5 ? '#ffd66b' : '#ff8fa3'), 208, 234),
  [T(120, 112, F(OUTFIT, 20, 800, '#fff1e6', { outline: { color: '#3a2a6b', width: 2 } }), { colon: true, gap: 1 }), ...cap(120, 222, '#f7a6a0', 10)]);

const cabin = () => scene('cabin', 'Cabin', ['#f6b48f', '#fbe0c4'],
  peak(60, 150, 150, 90, '#8a6f9c', '#fff3ea') + peak(180, 150, 160, 110, '#6f5a8a', '#fff3ea') + wave(148, 3, 200, '#2f5a4a') + [20, 46, 196, 222].map((x) => pine(x, 158, 30, '#1f4035')).join('') +
  R(98, 132, 44, 26, '#6b3f26') + P('M92 134L120 110L148 134Z', '#3a2418') + R(116, 142, 9, 16, '#ffd66b') + R(132, 114, 6, 12, '#3a2418') +
  R(0, 158, 240, 82, '#6fa6c4') + P('M92 182L120 206L148 182Z', '#3a2418', 'fill-opacity=".35"') + R(98, 158, 44, 24, '#6b3f26', 'fill-opacity=".35"') + L('M30 176h40M150 196h50M60 214h60', '#ffffff', 2, 'stroke-opacity=".45"'),
  [T(120, 44, F(PLAYFAIR, 30, 600, '#5a2f3f'), { colon: true, gap: 2 }), ...cap(120, 226, '#e6f2f8', 10)]);

const gate = () => scene('gate', 'Gate', ['#ffb199', '#ffe3c2'],
  Ci(120, 128, 40, '#fff1d6') + peak(40, 160, 130, 60, '#c98a9c') + peak(210, 160, 120, 50, '#c98a9c') + R(0, 160, 240, 80, '#7f9fc4') +
  R(78, 84, 10, 100, '#d6372b') + R(152, 84, 10, 100, '#d6372b') + P('M60 78Q120 66 180 78L176 90Q120 80 64 90Z', '#b22a20') + R(70, 100, 100, 8, '#d6372b') +
  R(78, 184, 10, 30, '#d6372b', 'fill-opacity=".35"') + R(152, 184, 10, 30, '#d6372b', 'fill-opacity=".35"') + L('M30 180h30M176 200h36M96 222h50', '#ffffff', 2, 'stroke-opacity=".5"'),
  [T(120, 138, F(PLAYFAIR, 20, 700, '#7a2a22'), { colon: true, gap: 1 }), ...cap(120, 40, '#a8443a', 10)]);

const road = () => scene('road', 'Road', ['#ffcf8a', '#f6906a'],
  Ci(120, 118, 30, '#fff0c9') + peak(50, 130, 140, 60, '#8a4f6b') + peak(190, 130, 150, 70, '#7a4260') + R(0, 128, 240, 112, '#c9a36b') +
  P('M112 128H128L210 240H30Z', '#3a3340') + [140, 162, 190, 224].map((y, i) => R(n(119 - i * 0.8), y, n(2 + i * 1.6), n(8 + i * 5), '#ffe9a8')).join('') +
  L('M36 164V150M36 156H30M204 170V152M204 160H212', '#5f7a3a', 4),
  [T(120, 62, F(OSWALD, 34, 600, '#6b2f3f'), { colon: true, gap: 2 }), V('steps', 120, 92, F(OSWALD, 13, 500, '#8a4f3f'))]);

const sakura = () => scene('sakura', 'Sakura', ['#fde8ef', '#f9c9d8'],
  L('M0 60Q60 70 110 50Q150 36 200 60M110 50Q120 90 160 104M60 64Q50 96 70 120', '#5a3a36', 5) +
  scatter(52, 44, (x, y, k) => Ci(x, 20 + y * 0.5, 5 + k * 5, k > 0.5 ? '#ffb7cf' : '#ff9dbd', 0.9), 0, 200) + scatter(53, 18, (x, y, k) => `<ellipse cx="${x}" cy="${y}" rx="3" ry="1.6" fill="#ff9dbd" transform="rotate(${Math.round(k * 180)} ${x} ${y})"/>`, 130, 236),
  [T(120, 176, F(PLAYFAIR, 40, 600, '#8a3a56'), { colon: true, gap: 2 }), ...cap(120, 214, '#b85a7a')]);

const chai = () => scene('chai', 'Chai', ['#f3e3cf', '#e8cfae'],
  L('M96 80Q86 62 98 46M120 76Q110 56 122 38M144 80Q134 62 146 46', '#b89a7a', 3, 'stroke-opacity=".7"') +
  P('M70 104H170L160 176Q158 190 142 190H98Q82 190 80 176Z', '#ffffff') + `<ellipse cx="120" cy="104" rx="50" ry="10" fill="#c47a3f"/><ellipse cx="120" cy="103" rx="42" ry="7" fill="#d99455"/>` +
  L('M170 118Q198 118 196 142Q194 162 164 162', '#ffffff', 9) + `<ellipse cx="120" cy="198" rx="74" ry="10" fill="#d9c2a3"/>` + R(88, 130, 64, 3, '#e0503a') + R(88, 138, 64, 2, '#2f8a6b'),
  [T(120, 160, F(OUTFIT, 22, 800, '#6b4326'), { colon: true, gap: 1 }), ...cap(120, 222, '#8a6a4a', 10)]);

const MAKERS: (() => FaceDesign)[] = [
  ocean, island, lighthouse, sailboat, whale, reef, jellyfish, iceberg, surf, koi,
  alps, k2, desert, pyramids, canyon, savanna, forest, bamboo, meadow, lavender, autumn, volcano, oasis, waterfall,
  northern, rain, snowfall, rainbow, balloons, cloudtop, storm, kites,
  moonrise, camp, saturn, earthrise, comet, galaxy, fireflies, nightFlight,
  skyline, minar, bridge, windmill, ferris, cabin, gate, road, sakura, chai,
];

/** Fresh copies of the fifty scenes. */
export function scenicFaces(): FaceDesign[] {
  return MAKERS.map((make) => make());
}

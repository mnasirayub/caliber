/**
 * Twenty modern, premium dials: restrained palettes, fine lines, confident type. Kept in a file of its own;
 * nothing here changes the faces defined elsewhere.
 */
import {
  DateLayer, FaceDesign, Hand, HandsLayer, LabelsLayer, Layer, TextLayer, TextStyle, TimeLayer, ValueLayer, newLayer, solid, textStyle,
} from './design.model';

const C = 120;
const n = (v: number) => +v.toFixed(2);
const at = (r: number, deg: number, cx = C, cy = C): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [n(cx + r * Math.sin(a)), n(cy - r * Math.cos(a))];
};
function ticks(count: number, r1: number, r2: number, width: number, color: string, keep: (i: number) => boolean = () => true, cap = 'butt'): string {
  let d = '';
  for (let i = 0; i < count; i++) {
    if (!keep(i)) continue;
    const [x1, y1] = at(r1, (360 / count) * i), [x2, y2] = at(r2, (360 / count) * i);
    d += `M${x1} ${y1}L${x2} ${y2}`;
  }
  return `<path d="${d}" stroke="${color}" stroke-width="${width}" stroke-linecap="${cap}" fill="none"/>`;
}
const ring = (r: number, width: number, color: string, extra = '') => `<circle cx="120" cy="120" r="${r}" fill="none" stroke="${color}" stroke-width="${width}" ${extra}/>`;
function arc(r: number, from: number, to: number, width: number, color: string, cap = 'round'): string {
  const [x1, y1] = at(r, from), [x2, y2] = at(r, to);
  return `<path d="M${x1} ${y1}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}" stroke="${color}" stroke-width="${width}" stroke-linecap="${cap}" fill="none"/>`;
}
const R = (x: number, y: number, w: number, h: number, f: string, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${extra}/>`;
const Ci = (x: number, y: number, r: number, f: string, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${extra}/>`;
const ICON = {
  heart: 'M0-3C-2-7-8-5-8-1C-8 3-3 6 0 9C3 6 8 3 8-1C8-5 2-7 0-3Z',
  bolt: 'M2-8L-5 1L-1 1L-2 8L5-1L1-1Z',
  shoe: 'M-8 4L-8-4L-3-4L0 0L6 1Q8 1.5 8 4Z',
  flame: 'M0-8C4-3 6 0 6 3A6 6 0 0 1-6 3C-6 0-3-1-2-4C-1-2 0-2 0-8Z',
};
const icon = (name: keyof typeof ICON, x: number, y: number, s: number, color: string) => `<path transform="translate(${x} ${y}) scale(${s})" d="${ICON[name]}" fill="${color}"/>`;

const OUTFIT = 'Outfit Variable', ARCHIVO = 'Archivo Variable', PLAYFAIR = 'Playfair Display Variable', OSWALD = 'Oswald Variable', MONO = 'JetBrains Mono Variable';
const F = (family: string, size: number, weight: number, color: string, patch: Partial<TextStyle> = {}): TextStyle =>
  textStyle({ family, size, weight, fill: solid(color), ...patch });
const G = (family: string, size: number, weight: number, top: string, bottom: string): TextStyle =>
  textStyle({ family, size, weight, fill: { color: top, color2: bottom, angle: 0 } });
const T = (x: number, y: number, style: TextStyle, patch: Partial<TimeLayer> = {}): TimeLayer => ({ ...(newLayer('time') as TimeLayer), x, y, style, ...patch });
const X = (x: number, y: number, value: string, style: TextStyle): TextLayer => ({ ...(newLayer('text') as TextLayer), x, y, text: value, style, name: value });
const W = (x: number, y: number, style: TextStyle): LabelsLayer => ({ ...(newLayer('weekday') as LabelsLayer), x, y, style });
const M = (x: number, y: number, style: TextStyle): LabelsLayer => ({ ...(newLayer('monthName') as LabelsLayer), x, y, style });
const D = (x: number, y: number, style: TextStyle, format: DateLayer['format'] = 'DD', separator = '.'): DateLayer =>
  ({ ...(newLayer('date') as DateLayer), x, y, style, format, separator });
const V = (type: ValueLayer['type'], x: number, y: number, style: TextStyle): ValueLayer => ({ ...(newLayer(type) as ValueLayer), x, y, style, align: 'center' });
const S = (x: number, y: number, style: TextStyle): Layer => ({ ...newLayer('seconds'), x, y, style } as Layer);
const hand = (length: number, tail: number, width: number, color: string, shape: Hand['shape'] = 'baton'): Hand => ({ length, tail, width, color, shape });
const none = (color: string): Hand => ({ length: 2, tail: 0, width: 1, color, shape: 'baton' });
const H = (hour: Hand, minute: Hand, second: Hand | null, capColor: string): HandsLayer => ({ ...(newLayer('hands') as HandsLayer), hour, minute, second, capColor });
const numerals = (r: number, style: TextStyle, values: (string | null)[]): TextLayer[] =>
  values.flatMap((v, i) => (v ? [X(Math.round(at(r, (i + 1) * 30)[0]), Math.round(at(r, (i + 1) * 30)[1]), v, style)] : []));

function face(id: string, name: string, fill: [string, string | null], art: string, layers: Layer[], levels: 32 | 16 | 8 = 32): FaceDesign {
  return {
    id: `pr${id}`, name,
    background: {
      fill: { color: fill[0], color2: fill[1], angle: 0 },
      image: art ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">${art}</svg>`) : null,
      imageScale: 1, imageX: 0, imageY: 0, dim: 0, ticks: 0, tickColor: '#5b6470',
    },
    layers, colourLevels: levels, updatedAt: 0,
  };
}

const obsidian = () => {
  const gold = '#d9b25a';
  return face('obsidian', 'Obsidian', ['#0a0a0b', null], ring(113, 1.2, gold) + ring(105, 0.8, '#2c2618') + ticks(12, 99, 105, 1.4, gold) + R(96, 148, 48, 0.8, '#5a4a26'), [
    T(120, 112, G(PLAYFAIR, 50, 600, '#f6e2a0', '#b78a2e'), { colon: true, gap: 3 }),
    W(104, 164, F(OUTFIT, 10, 500, gold, { spacing: 3 })), D(144, 164, F(OUTFIT, 10, 500, gold)),
  ]);
};

const titanium = () => face('titanium', 'Titanium', ['#9aa0a8', '#5a6068'],
  `<pattern id="b" width="240" height="3" patternUnits="userSpaceOnUse"><rect width="240" height="1" fill="#ffffff" fill-opacity=".07"/></pattern><rect width="240" height="240" fill="url(#b)"/>` +
  `<linearGradient id="d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3c4148"/><stop offset="1" stop-color="#1f2226"/></linearGradient>` + Ci(120, 120, 96, 'url(#d)') + ring(96, 1.5, '#c9ced4') +
  ticks(60, 86, 91, 1, '#8b9199', (i) => i % 5 !== 0) + ticks(12, 78, 91, 3, '#eef1f4') + R(152, 110, 30, 20, '#0f1113', 'rx="3" stroke="#8b9199"'), [
    D(167, 120, F(ARCHIVO, 13, 700, '#eef1f4')),
    H(hand(46, 0, 8, '#eef1f4'), hand(76, 0, 6, '#eef1f4'), { length: 84, tail: 0, width: 8, color: '#ff6a00', shape: 'orb' }, '#ff6a00'),
  ]);

const bento = () => {
  const tile = (x: number, c: string) => R(x, 138, 54, 54, c, 'rx="16"');
  const v = F(OUTFIT, 13, 700, '#101114');
  return face('bento', 'Bento', ['#0c0d11', null],
    R(32, 48, 176, 82, '#1b1e27', 'rx="24"') + tile(32, '#ff6b81') + tile(93, '#3ddc97') + tile(154, '#ffc94d') + icon('heart', 59, 155, 0.75, '#101114') + icon('shoe', 120, 155, 0.75, '#101114') + icon('bolt', 181, 155, 0.75, '#101114') +
    R(86, 200, 68, 22, '#1b1e27', 'rx="11"'), [
      T(120, 88, F(OUTFIT, 46, 700, '#f4f5f7'), { colon: true, gap: 2 }),
      V('heartRate', 59, 176, v), V('steps', 120, 176, F(OUTFIT, 11, 700, '#101114')), V('battery', 181, 176, v),
      W(108, 211, F(OUTFIT, 10, 600, '#b9bdc9', { spacing: 1 })), D(138, 211, F(OUTFIT, 10, 600, '#b9bdc9')),
    ]);
};

const glass = () => face('glass', 'Glass', ['#6a5cff', '#ff7ac6'],
  Ci(54, 60, 46, '#ffffff', 'fill-opacity=".14"') + Ci(196, 190, 60, '#ffffff', 'fill-opacity=".12"') + R(36, 70, 168, 92, '#ffffff', 'rx="28" fill-opacity=".2" stroke="#ffffff" stroke-opacity=".55"') +
  R(54, 174, 60, 26, '#ffffff', 'rx="13" fill-opacity=".2" stroke="#ffffff" stroke-opacity=".5"') + R(126, 174, 60, 26, '#ffffff', 'rx="13" fill-opacity=".2" stroke="#ffffff" stroke-opacity=".5"') +
  icon('shoe', 66, 187, 0.55, '#ffffff') + icon('bolt', 138, 187, 0.55, '#ffffff'), [
    T(120, 106, F(OUTFIT, 46, 600, '#ffffff'), { colon: true, gap: 2 }),
    W(104, 142, F(OUTFIT, 10, 600, '#ffffff', { spacing: 2 })), D(142, 142, F(OUTFIT, 10, 600, '#ffffff')),
    V('steps', 92, 187, F(OUTFIT, 11, 700, '#ffffff')), V('battery', 162, 187, F(OUTFIT, 11, 700, '#ffffff')),
  ]);

const monolith = () => face('monolith', 'Monolith', ['#f2f0ea', null], Ci(197, 120, 24, '#e3352b') + R(62, 192, 60, 2, '#16161a'), [
  T(120, 120, F(ARCHIVO, 116, 900, '#16161a'), { colon: false, gap: 12, minuteStyle: F(ARCHIVO, 24, 800, '#ffffff') }),
  W(76, 206, F(ARCHIVO, 10, 800, '#16161a', { spacing: 2 })), D(108, 206, F(ARCHIVO, 10, 800, '#16161a')),
]);

const carbon = () => {
  const red = '#ff2d3d', label = F(ARCHIVO, 7, 700, '#8b8d92', { spacing: 2 }), v = F(OSWALD, 15, 500, '#f2f2f2');
  return face('carbon', 'Carbon', ['#141517', null],
    `<pattern id="w" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#17181a"/><rect width="4" height="4" fill="#202226"/><rect x="4" y="4" width="4" height="4" fill="#202226"/></pattern><rect width="240" height="240" fill="url(#w)"/>` +
    arc(110, 300, 420, 5, red, 'butt') + arc(110, 60, 120, 2, '#4a4c52', 'butt') + arc(110, 240, 300, 2, '#4a4c52', 'butt') + R(60, 126, 120, 3, red), [
      T(120, 94, F(OSWALD, 56, 600, '#ffffff', { italic: true }), { colon: true, gap: 2 }),
      X(70, 150, 'STEPS', label), V('steps', 70, 166, v), X(120, 150, 'BPM', label), V('heartRate', 120, 166, v), X(170, 150, 'PWR', label), V('battery', 170, 166, v),
      W(106, 200, F(ARCHIVO, 10, 700, red, { spacing: 2 })), D(140, 200, F(ARCHIVO, 10, 700, '#f2f2f2')),
    ]);
};

const ivory = () => {
  const ink = '#1d1b17';
  return face('ivory', 'Ivory', ['#f8f4eb', '#ebe4d4'], ticks(60, 106, 110, 0.8, '#b9ae98', (i) => i % 5 !== 0) + ticks(12, 98, 110, 1.6, ink) + ring(34, 0.8, '#c9a45a', 'transform="translate(0 42)"') +
    R(156, 111, 26, 18, '#fffdf8', 'stroke="#b9ae98"'), [
    ...numerals(82, F(PLAYFAIR, 15, 500, ink), [null, null, null, null, null, 'VI', null, null, 'IX', null, null, 'XII']),
    D(169, 120, F(PLAYFAIR, 12, 600, ink)),
    H(hand(52, 8, 5, ink, 'needle'), hand(84, 10, 4, ink, 'needle'), hand(96, 22, 2, '#c9a45a', 'needle'), '#c9a45a'),
  ]);
};

const midnight = () => face('midnight', 'Midnight', ['#060b1c', null],
  `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5ee7ff"/><stop offset=".5" stop-color="#7a5cff"/><stop offset="1" stop-color="#ff5ca8"/></linearGradient>` +
  `<path d="M${at(102, 20).join(' ')}A102 102 0 1 1 ${at(102, 340).join(' ')}" fill="none" stroke="url(#g)" stroke-width="5" stroke-linecap="round"/>` + ring(90, 0.8, '#1a2444'), [
    T(120, 112, F(OUTFIT, 52, 200, '#f1f4ff'), { colon: true, gap: 3 }),
    W(104, 154, F(OUTFIT, 10, 500, '#8f9bd6', { spacing: 3 })), D(144, 154, F(OUTFIT, 10, 500, '#8f9bd6')),
    H(none('#060b1c'), none('#060b1c'), { length: 102, tail: 0, width: 11, color: '#ffffff', shape: 'orb' }, '#060b1c'),
  ]);

const aero = () => {
  const num = F(ARCHIVO, 16, 700, '#f2f2ee');
  return face('aero', 'Aero', ['#101214', null], ticks(60, 106, 113, 1.4, '#f2f2ee', (i) => i % 5 !== 0) + ticks(12, 98, 113, 3.2, '#f2f2ee', (i) => i !== 0) +
    `<path d="M120 96L108 116H132Z" fill="#f2f2ee" transform="translate(0 -90)"/>` + Ci(104, 12, 2.4, '#f2f2ee') + Ci(136, 12, 2.4, '#f2f2ee'), [
    ...numerals(80, num, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', null]),
    H(hand(46, 0, 11, '#f2f2ee'), hand(92, 0, 8, '#ff7a1a', 'needle'), hand(98, 24, 2.4, '#f2f2ee', 'needle'), '#101214'),
  ]);
};

const grid = () => {
  const ink = '#141414', label = F(ARCHIVO, 7, 700, '#8a8a86', { spacing: 2 }), v = F(ARCHIVO, 13, 700, ink);
  return face('grid', 'Grid', ['#f4f4f1', null], R(40, 60, 160, 1.5, ink) + R(40, 142, 160, 1, '#c9c9c4') + R(40, 190, 160, 1, '#c9c9c4') + R(40, 44, 10, 10, '#e3352b') + R(93, 142, 1, 48, '#c9c9c4') + R(147, 142, 1, 48, '#c9c9c4'), [
    X(128, 49, 'MY WATCH', F(ARCHIVO, 8, 800, ink, { spacing: 3 })),
    T(120, 102, F(ARCHIVO, 60, 900, ink), { colon: true, gap: 1 }),
    X(66, 154, 'DAY', label), W(66, 172, F(ARCHIVO, 12, 700, ink, { spacing: 1 })),
    X(120, 154, 'DATE', label), D(120, 172, v, 'DD/MM'),
    X(174, 154, 'STEPS', label), V('steps', 174, 172, v),
  ]);
};

const halo = () => face('halo', 'Halo', ['#050507', null],
  [[62, '#ff5ca8'], [78, '#ffb86b'], [94, '#5ee7ff'], [110, '#8a7bff']].map(([r, c]) => ring(+r, 1.6, String(c), 'stroke-opacity=".85"')).join('') + arc(110, 320, 400, 4, '#8a7bff') + arc(94, 140, 210, 4, '#5ee7ff') + arc(78, 30, 80, 4, '#ffb86b'), [
    T(120, 114, F(OUTFIT, 30, 500, '#ffffff'), { colon: true, gap: 2 }), D(120, 140, F(OUTFIT, 10, 500, '#9a9aa8'), 'DD/MM'),
    H(none('#050507'), { length: 78, tail: 0, width: 9, color: '#ffb86b', shape: 'orb' }, { length: 110, tail: 0, width: 7, color: '#ffffff', shape: 'orb' }, '#050507'),
  ]);

const copper = () => {
  const cu = '#d08a57';
  return face('copper', 'Copper', ['#1c130d', '#0a0705'], ring(112, 1, '#5a3a24') + ticks(12, 92, 108, 4, cu, undefined, 'round') + ticks(60, 102, 108, 1, '#7a5236', (i) => i % 5 !== 0) + R(154, 110, 28, 20, '#0a0705', `rx="3" stroke="${cu}"`), [
    D(168, 120, F(ARCHIVO, 12, 700, '#f1d3b8')), X(120, 74, 'MW', F(PLAYFAIR, 13, 600, cu, { spacing: 4 })),
    H(hand(50, 8, 8, cu), hand(84, 10, 6, cu), hand(96, 22, 2.4, '#f4e6d6', 'needle'), cu),
  ]);
};

const arctic = () => {
  const ink = '#1c3d52';
  return face('arctic', 'Arctic', ['#f6fafc', '#e4eef4'], ticks(60, 108, 113, 1, '#bcd0dc', (i) => i % 5 !== 0) + ticks(12, 104, 113, 2, '#7fa3b8') + R(88, 146, 64, 2, '#2f8fd6', 'rx="1"'), [
    T(120, 106, F(OUTFIT, 58, 200, ink), { colon: true, gap: 3 }),
    W(104, 164, F(OUTFIT, 10, 600, '#5f8196', { spacing: 3 })), D(144, 164, F(OUTFIT, 10, 600, '#5f8196')),
    V('steps', 120, 190, F(OUTFIT, 11, 600, '#2f8fd6')),
    H(none('#eef5f9'), none('#eef5f9'), { length: 110, tail: 0, width: 8, color: '#2f8fd6', shape: 'orb' }, '#eef5f9'),
  ]);
};

const volt = () => {
  const lime = '#c8ff2e';
  return face('volt', 'Volt', ['#090a08', null], `<path d="M150 0H176L136 60H110ZM186 0H212L172 60H146ZM222 0H240V12L208 60H182Z" fill="${lime}"/>` + R(40, 150, 160, 2, '#2a2d24') +
    Array.from({ length: 20 }, (_, i) => R(42 + i * 8, 200, 4, i < 13 ? 12 : 8, i < 13 ? lime : '#2a2d24')).join(''), [
    T(116, 112, F(ARCHIVO, 60, 900, lime, { italic: true }), { colon: true, gap: 1 }),
    V('steps', 76, 170, F(ARCHIVO, 15, 800, '#f4f6ee', { italic: true })), X(76, 185, 'STEPS', F(ARCHIVO, 7, 700, '#8b9080', { spacing: 2 })),
    V('kcal', 164, 170, F(ARCHIVO, 15, 800, '#f4f6ee', { italic: true })), X(164, 185, 'KCAL', F(ARCHIVO, 7, 700, '#8b9080', { spacing: 2 })),
  ]);
};

const rose = () => {
  const rg = '#c08672';
  return face('rose', 'Rose', ['#f8ebe5', '#efd5cc'], ring(110, 1, rg) + Array.from({ length: 12 }, (_, i) => (i === 0 ? '' : Ci(at(98, i * 30)[0], at(98, i * 30)[1], 2.2, rg))).join('') +
    `<rect x="115" y="16" width="10" height="10" fill="${rg}" transform="rotate(45 120 21)"/>`, [
    D(120, 168, F(PLAYFAIR, 14, 500, '#7a4a3c')), X(120, 76, 'my watch', F(PLAYFAIR, 10, 500, rg, { italic: true, spacing: 1 })),
    H(hand(50, 8, 5, rg, 'needle'), hand(82, 10, 4, rg, 'needle'), null, rg),
  ]);
};

const diver = () => {
  const lume = '#e9ffe6';
  const bezel = F(ARCHIVO, 9, 800, '#dfe8ee');
  return face('diver', 'Diver', ['#06202e', null], ring(108, 20, '#0b3145') + ring(97, 1, '#1d5068') + `<path d="M120 4L112 18H128Z" fill="${lume}"/>` + ticks(60, 101, 105, 1, '#7fa3b8', (i) => i % 5 !== 0 && i < 20) +
    [1, 2, 4, 5, 7, 8, 10, 11].map((h) => Ci(at(82, h * 30)[0], at(82, h * 30)[1], 5.5, lume)).join('') + R(190, 114, 16, 12, lume, 'rx="2"') + R(34, 114, 16, 12, lume, 'rx="2"') + R(114, 190, 12, 16, lume, 'rx="2"') + R(112, 30, 16, 18, lume, 'rx="2"'), [
    ...[[60, '10'], [120, '20'], [180, '30'], [240, '40'], [300, '50']].map(([deg, t]) => X(Math.round(at(108, +deg)[0]), Math.round(at(108, +deg)[1]), String(t), bezel)),
    H(hand(48, 0, 11, lume), hand(78, 0, 8, lume), hand(92, 20, 2.6, '#ff7a1a', 'needle'), '#ff7a1a'),
  ]);
};

const slice = () => face('slice', 'Slice', ['#0e0e10', null], `<path d="M240 0V240H0Z" fill="#19c3b1"/>`, [
  T(120, 120, F(ARCHIVO, 60, 800, '#f4f4f2'), { arrangement: 'stacked', colon: false, gap: 18, stagger: 40, minuteStyle: F(ARCHIVO, 60, 800, '#0e0e10') }),
  W(150, 40, F(ARCHIVO, 10, 700, '#19c3b1', { spacing: 2 })), D(92, 202, F(ARCHIVO, 12, 800, '#0e0e10')),
]);

const eclipse = () => face('eclipse', 'Eclipse', ['#030304', null], Ci(120, 104, 84, '#ffd9a0', 'fill-opacity=".1"') + Ci(120, 104, 70, '#fff1d6') + Ci(124, 101, 68, '#030304'), [
  T(120, 104, F(OUTFIT, 30, 300, '#f2ead8'), { colon: true, gap: 3 }),
  W(104, 200, F(OUTFIT, 9, 500, '#8a8274', { spacing: 3 })), D(142, 200, F(OUTFIT, 9, 500, '#8a8274')),
], 16);

const gauge = () => {
  const num = F(OSWALD, 15, 500, '#f2f2f2', { italic: true });
  return face('gauge', 'Gauge', ['#0b0c0f', null], ticks(60, 100, 108, 1.2, '#8b8d92', (i) => i % 5 !== 0 && i < 50) + ticks(12, 94, 108, 2.6, '#f2f2f2', (i) => i < 10) + arc(104, 300, 359, 9, '#e3352b', 'butt') +
    R(82, 150, 76, 30, '#15171c', 'rx="6" stroke="#2c2f37"') + Ci(120, 120, 13, '#15171c', 'stroke="#2c2f37"'), [
    ...[0, 10, 20, 30, 40, 50].map((m) => X(Math.round(at(78, m * 6)[0]), Math.round(at(78, m * 6)[1]), String(m), num)),
    X(120, 82, 'MIN', F(OSWALD, 8, 500, '#8b8d92', { spacing: 3 })),
    T(120, 165, F(OSWALD, 20, 500, '#f2f2f2'), { colon: true, gap: 1 }),
    H(none('#ff7a1a'), hand(92, 18, 5, '#ff7a1a', 'needle'), null, '#ff7a1a'),
  ]);
};

const stack = () => face('stack', 'Stack', ['#0c0c0e', null], R(52, 26, 2, 188, '#e3352b'), [
  T(124, 92, F(OUTFIT, 56, 800, '#f6f6f4'), { arrangement: 'stacked', colon: false, gap: 4, minuteStyle: F(OUTFIT, 56, 800, '#8d8d95') }),
  S(124, 176, F(OUTFIT, 56, 800, '#3f3f46')),
  W(196, 92, F(OUTFIT, 9, 600, '#8d8d95', { spacing: 2 })), D(196, 108, F(OUTFIT, 12, 700, '#f6f6f4')),
]);

const MAKERS: (() => FaceDesign)[] = [
  // the first face is the one shown large at the top of the shelf
  ivory, obsidian, midnight, glass, bento, monolith, stack, halo, eclipse, titanium, copper,
  rose, aero, diver, gauge, carbon, volt, arctic, grid, slice,
];

/** Fresh copies of the twenty premium faces. */
export function premiumFaces(): FaceDesign[] {
  return MAKERS.map((make) => make());
}

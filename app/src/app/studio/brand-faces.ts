/**
 * Eight faces in the manner of three well-known families of watch: the classic analogue and activity dials of one,
 * the tonal, rounded dials of another, and the dot-matrix dials of a third. Drawn from scratch, with this app's own
 * fonts and no maker's name or mark. Kept in a file of its own; nothing here changes the faces defined elsewhere.
 */
import {
  DateLayer, FaceDesign, Hand, HandsLayer, LabelsLayer, Layer, TextLayer, TextStyle, TimeLayer, ValueLayer, newLayer, solid, textStyle,
} from './design.model';

const n = (v: number) => +v.toFixed(2);
const at = (r: number, deg: number, cx = 120, cy = 120): [number, number] => {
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
function arc(r: number, from: number, to: number, width: number, color: string, cx = 120, cy = 120): string {
  const [x1, y1] = at(r, from, cx, cy), [x2, y2] = at(r, to, cx, cy);
  return `<path d="M${x1} ${y1}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" fill="none"/>`;
}
const dots = (count: number, r: number, size: (i: number) => number, color: string) =>
  `<g fill="${color}">${Array.from({ length: count }, (_, i) => `<circle cx="${at(r, (360 / count) * i)[0]}" cy="${at(r, (360 / count) * i)[1]}" r="${size(i)}"/>`).join('')}</g>`;

const OUTFIT = 'Outfit Variable', ARCHIVO = 'Archivo Variable', PLAYFAIR = 'Playfair Display Variable', DOTO = 'Doto Variable';
const F = (family: string, size: number, weight: number, color: string, patch: Partial<TextStyle> = {}): TextStyle =>
  textStyle({ family, size, weight, fill: solid(color), ...patch });
const T = (x: number, y: number, style: TextStyle, patch: Partial<TimeLayer> = {}): TimeLayer => ({ ...(newLayer('time') as TimeLayer), x, y, style, ...patch });
const X = (x: number, y: number, value: string, style: TextStyle): TextLayer => ({ ...(newLayer('text') as TextLayer), x, y, text: value, style, name: value });
const W = (x: number, y: number, style: TextStyle): LabelsLayer => ({ ...(newLayer('weekday') as LabelsLayer), x, y, style });
const D = (x: number, y: number, style: TextStyle): DateLayer => ({ ...(newLayer('date') as DateLayer), x, y, style, format: 'DD', separator: '.' });
const V = (type: ValueLayer['type'], x: number, y: number, style: TextStyle): ValueLayer => ({ ...(newLayer(type) as ValueLayer), x, y, style, align: 'center' });
const hand = (length: number, tail: number, width: number, color: string, shape: Hand['shape'] = 'baton'): Hand => ({ length, tail, width, color, shape });
const H = (hour: Hand, minute: Hand, second: Hand | null, capColor: string): HandsLayer => ({ ...(newLayer('hands') as HandsLayer), hour, minute, second, capColor });
/** Text placed round the dial at the twelve hour positions; null leaves a position empty. */
const round = (r: number, values: (string | null)[], style: (hour: number) => TextStyle): TextLayer[] =>
  values.flatMap((v, i) => (v ? [X(Math.round(at(r, (i + 1) * 30)[0]), Math.round(at(r, (i + 1) * 30)[1]), v, style(i + 1))] : []));

function face(id: string, name: string, fill: [string, string | null], art: string, layers: Layer[]): FaceDesign {
  return {
    id: `br${id}`, name,
    background: {
      fill: { color: fill[0], color2: fill[1], angle: 0 },
      image: art ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">${art}</svg>`) : null,
      imageScale: 1, imageX: 0, imageY: 0, dim: 0, ticks: 0, tickColor: '#5b6470',
    },
    layers, colourLevels: 32, updatedAt: 0,
  };
}

/** Roman numerals over the top, Arabic below, bars at three and nine, a triangle at twelve. */
const california = () => {
  const cream = '#f1e9d6';
  const roman = F(PLAYFAIR, 17, 600, cream), arabic = F(OUTFIT, 17, 500, cream);
  return face('california', 'California', ['#0f2140', '#0a1730'],
    ticks(60, 108, 114, 1, '#8fa0bf', (i) => i % 5 !== 0) + ticks(12, 104, 114, 2, cream) +
    `<path d="M120 26L110 46H130Z" fill="${cream}"/><rect x="24" y="116" width="26" height="8" rx="1.5" fill="${cream}"/><rect x="190" y="116" width="26" height="8" rx="1.5" fill="${cream}"/>`, [
      ...round(82, ['I', 'II', null, '4', '5', '6', '7', '8', null, 'X', 'XI', null], (h) => (h <= 2 || h >= 10 ? roman : arabic)),
      H(hand(50, 0, 8, cream), hand(84, 0, 6, cream), hand(98, 22, 2.6, '#ff9500', 'needle'), '#ff9500'),
    ]);
};

/** White on black, hours inside, minutes counted round the outside, one orange hand. */
const utility = () => {
  const hours = F(ARCHIVO, 15, 500, '#ffffff'), mins = F(ARCHIVO, 7, 600, '#ffffff');
  return face('utility', 'Utility', ['#000000', null],
    ticks(60, 92, 98, 1, '#ffffff', (i) => i % 5 !== 0) + ticks(12, 89, 98, 2.4, '#ffffff') + `<rect x="162" y="110" width="28" height="20" rx="3" fill="none" stroke="#8e8e93" stroke-width="1.2"/>`, [
      ...round(109, ['05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55', '60'], () => mins),
      ...round(74, ['1', '2', null, '4', '5', '6', '7', '8', '9', '10', '11', '12'], () => hours),
      D(176, 120, F(ARCHIVO, 13, 600, '#ff9500')),
      H(hand(48, 0, 8, '#ffffff'), hand(82, 0, 6, '#ffffff'), hand(94, 22, 2.6, '#ff9500', 'needle'), '#ff9500'),
    ]);
};

/** Four large numerals and two hands; nothing else. */
const typograph = () => {
  const ink = '#1d1b17';
  const big = F(PLAYFAIR, 52, 700, ink);
  return face('typograph', 'Typograph', ['#f4f0e7', '#eae4d6'], '', [
    X(120, 42, '12', big), X(198, 120, '3', big), X(120, 198, '6', big), X(42, 120, '9', big),
    H(hand(50, 8, 7, ink), hand(84, 10, 5, ink), null, '#d9412b'),
  ]);
};

/** Three rings for the day's three goals, the time above them, the numbers beside them. */
const rings = () => {
  const move = '#fa114f', exercise = '#a6ff00', stand = '#00d8fe';
  const track = (r: number, c: string) => `<circle cx="96" cy="136" r="${r}" fill="none" stroke="${c}" stroke-width="15"/>`;
  return face('rings', 'Rings', ['#000000', null],
    track(66, '#3d0a18') + track(49, '#253a00') + track(32, '#003640') + arc(66, 0, 290, 15, move, 96, 136) + arc(49, 0, 230, 15, exercise, 96, 136) + arc(32, 0, 170, 15, stand, 96, 136), [
      T(158, 44, F(OUTFIT, 22, 500, '#ffffff'), { colon: true, gap: 1 }),
      V('kcal', 202, 112, F(OUTFIT, 15, 600, move)), V('steps', 200, 138, F(OUTFIT, 15, 600, exercise)), V('heartRate', 202, 164, F(OUTFIT, 15, 600, stand)),
    ]);
};

/** A field watch: hours in cream, the afternoon hours inside them, an olive dial. */
const field = () => {
  const cream = '#efe6cc', sand = '#c9b26b';
  return face('field', 'Field', ['#333d2a', '#262e1f'],
    ticks(60, 106, 113, 1.2, cream, (i) => i % 5 !== 0) + ticks(12, 102, 113, 2.6, cream, (i) => i !== 0) + `<path d="M120 4L112 18H128Z" fill="${cream}"/>`, [
      ...round(86, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'], () => F(ARCHIVO, 16, 700, cream)),
      ...round(60, ['13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23', '24'], () => F(ARCHIVO, 8, 600, sand)),
      H(hand(46, 0, 9, cream), hand(80, 0, 6, cream), hand(96, 22, 2.4, '#e5482f', 'needle'), '#e5482f'),
    ]);
};

/** Tonal and rounded: thick lavender hands, soft hour bars, a dot that travels the rim for the seconds. */
const pilot = () => {
  const tone = '#d0bcff', deep = '#4f378b';
  return face('pilot', 'Pilot', ['#1c1b1f', null],
    ticks(12, 94, 110, 7, deep, undefined, 'round') + ticks(4, 90, 110, 7, tone, undefined, 'round') + `<rect x="92" y="162" width="56" height="26" rx="13" fill="#2b2930"/>`, [
      W(110, 175, F(OUTFIT, 10, 600, tone, { spacing: 1 })), D(136, 175, F(OUTFIT, 11, 700, '#eaddff')),
      H(hand(46, 0, 15, tone), hand(84, 0, 10, '#eaddff'), { length: 102, tail: 0, width: 9, color: '#ffb4ab', shape: 'orb' }, '#1c1b1f'),
    ]);
};

/** Dot-matrix time inside a ring of dots, one of them red. */
const glyph = () => face('glyph', 'Glyph', ['#000000', null],
  dots(60, 108, (i) => (i % 5 === 0 ? 2.6 : 1.3), '#ffffff') + `<circle cx="120" cy="12" r="4" fill="#d71921"/><rect x="100" y="182" width="40" height="1" fill="#3a3a3c"/>`, [
    T(120, 106, F(DOTO, 60, 900, '#ffffff'), { arrangement: 'stacked', colon: false, gap: 6 }),
    W(104, 196, F(DOTO, 12, 900, '#9a9a9e', { spacing: 1 })), D(138, 196, F(DOTO, 12, 900, '#ffffff')),
  ]);

/** An analogue dial drawn only in dots, with a red second hand. */
const dotted = () => face('dotted', 'Dotted', ['#050505', null],
  dots(60, 106, (i) => (i % 5 === 0 ? 3.4 : 1.4), '#ffffff') + dots(12, 88, () => 1, '#5a5a5e'), [
    D(120, 176, F(DOTO, 14, 900, '#9a9a9e')),
    H(hand(50, 0, 5, '#ffffff'), hand(86, 0, 3.4, '#ffffff'), { length: 80, tail: 18, width: 9, color: '#d71921', shape: 'lollipop' }, '#d71921'),
  ]);

// ---------- drawn from one sheet of dot-matrix and analogue dials supplied as a picture ----------

const MONO = 'JetBrains Mono Variable';
const RED = '#ff4a1c';
const ring = (cx: number, cy: number, r: number, from: number, to: number, width: number, color: string, cap = 'butt') => {
  const [x1, y1] = at(r, from, cx, cy), [x2, y2] = at(r, to, cx, cy);
  return `<path d="M${x1} ${y1}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}" stroke="${color}" stroke-width="${width}" stroke-linecap="${cap}" fill="none"/>`;
};
const disc = (cx: number, cy: number, r: number, color: string) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}"/>`;

/** Even hours, a minute count round the edge, and a two-part ring: grey for the battery, white for the calories. */
const bezel = () => {
  let grey = '';
  for (let a = 226; a < 400; a += 22) grey += ring(120, 120, 62, a, a + 20, 14, '#6e6e70');
  return face('bezel', 'Bezel', ['#000000', null],
    ticks(60, 100, 104, 1, '#b9b9bb', (i) => i % 5 !== 0) + ticks(12, 98, 104, 1.6, '#ffffff') + grey + ring(120, 120, 62, 56, 206, 14, '#ffffff'), [
      ...round(112, ['05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55', '60'], () => F(ARCHIVO, 6, 500, '#8e8e90')),
      ...round(86, [null, '2', null, '4', null, '6', null, '8', null, '10', null, '12'], () => F(ARCHIVO, 15, 400, '#ffffff')),
      X(120, 76, 'BATT', F(ARCHIVO, 7, 600, '#ffffff', { spacing: 1 })), X(120, 165, 'KCAL', F(ARCHIVO, 7, 600, '#ffffff', { spacing: 1 })),
      H(hand(44, 8, 8, '#ffffff'), hand(78, 8, 6, '#ffffff'), hand(102, 30, 2.6, RED, 'needle'), RED),
    ]);
};

/** Twelve red bars and three fine white hands. */
const bars = () => face('bars', 'Bars', ['#000000', null], ticks(12, 60, 92, 8, RED), [
  H(hand(36, 0, 4, '#ffffff'), hand(92, 0, 5, '#ffffff', 'needle'), { length: 78, tail: 0, width: 7, color: RED, shape: 'lollipop' }, '#ffffff'),
]);

/** Two white discs, a small clock in one and the date in the other, beside two red rings. */
const discs = () => face('discs', 'Discs', ['#000000', null],
  disc(84, 82, 40, '#ffffff') + disc(84, 162, 40, '#ffffff') + ring(162, 82, 34, 270, 540, 10, RED) +
  `<circle cx="162" cy="162" r="27" fill="none" stroke="${RED}" stroke-width="22"/><rect x="118" y="152" width="34" height="20" fill="#000000"/>`, [
    X(134, 162, '%', F(MONO, 14, 700, '#ffffff')),
    V('kcal', 162, 76, F(MONO, 11, 600, '#ffffff')), X(162, 90, 'kcal', F(MONO, 9, 500, '#ffffff')),
    W(84, 154, F(MONO, 13, 600, '#111111', { spacing: 1 })), D(84, 172, F(MONO, 13, 600, '#111111')),
    { ...H(hand(20, 0, 4, '#111111'), hand(32, 0, 3, '#111111'), hand(36, 8, 1.6, RED, 'needle'), '#111111'), x: 84, y: 82 },
  ]);

/** Dot-matrix time, the hour in red, beside two small gauges. */
const twin = () => {
  const label = F(MONO, 8, 600, '#ffffff', { spacing: 1 }), num = F(MONO, 13, 600, '#ffffff');
  return face('twin', 'Twin', ['#000000', null],
    ring(62, 84, 25, 200, 290, 8, '#8fd3ff') + ring(62, 84, 25, 290, 380, 8, '#f3f3f3') + ring(62, 84, 25, 20, 160, 8, '#ff9a3d') +
    ring(62, 166, 25, 200, 520, 8, '#ffffff') + ring(62, 166, 25, 236, 242, 12, RED), [
      X(62, 52, 'BATT', label), V('battery', 62, 86, num), X(62, 134, 'KCAL', label), V('kcal', 62, 168, num),
      T(168, 122, F(DOTO, 66, 900, RED), { arrangement: 'stacked', colon: false, gap: 8, minuteStyle: F(DOTO, 66, 900, '#ffffff') }),
    ]);
};

/** The time as large as the dial allows, in dots. Only part of this dial was in the picture. */
const bigDots = () => face('bigdots', 'Big dots', ['#000000', null], `<circle cx="246" cy="64" r="26" fill="none" stroke="${RED}" stroke-width="10"/>`, [
  T(108, 120, F(DOTO, 96, 900, '#ffffff'), { arrangement: 'stacked', colon: false, gap: 6 }),
]);

/** Month, hour, minute and seconds in one column, three discs down the edge. Only part of this dial was in the picture. */
const column = () => face('column', 'Column', ['#000000', null], disc(214, 48, 38, RED) + disc(214, 122, 36, '#ffffff') + disc(214, 196, 36, '#6f6f73') + `<path d="M214 48L196 36" stroke="#000000" stroke-width="2"/>`, [
  { ...(newLayer('monthName') as LabelsLayer), x: 74, y: 62, style: F(MONO, 15, 400, '#d6d6d8'), labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] },
  T(74, 118, F(OUTFIT, 36, 600, '#ffffff'), { arrangement: 'stacked', colon: false, gap: 8, minuteStyle: F(OUTFIT, 36, 200, '#ffffff') }),
  { ...newLayer('seconds'), x: 74, y: 178, style: F(OUTFIT, 15, 300, '#8e8e92') } as Layer,
]);

/** A grey dial with two white windows for the battery and the pulse. Only part of this dial was in the picture. */
const portholes = () => {
  const dark = F(MONO, 13, 600, '#111111');
  return face('portholes', 'Portholes', ['#2b2c30', '#232427'],
    ticks(60, 106, 113, 1.2, '#f2f2f2', (i) => i % 5 !== 0) + ticks(12, 102, 113, 3, '#ffffff') + disc(120, 62, 27, '#ffffff') + disc(120, 178, 27, '#ffffff') +
    ring(70, 120, 24, 200, 380, 6, '#6c6d72'), [
      V('battery', 120, 58, dark), X(120, 72, '%', F(MONO, 8, 600, '#111111')),
      V('heartRate', 120, 174, dark), X(120, 189, 'BPM', F(MONO, 8, 600, '#111111')),
      H(hand(46, 0, 7, '#ffffff'), hand(82, 0, 5, '#ffffff'), hand(100, 24, 2, '#b9babd', 'needle'), '#8e8f93'),
    ]);
};

/** A dark dial with a lighter centre: the hour is a short bar floating near the rim, the minute a long one from the middle. */
const float = () => {
  const orange = '#ff6a3d';
  const num = (size: number) => F(OUTFIT, size, 500, '#f4f4f4');
  return face('float', 'Float', ['#050505', null],
    `<linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c2c2c"/><stop offset="1" stop-color="#1c1c1c"/></linearGradient>` + disc(120, 120, 74, 'url(#c)') +
    // a figure with raised arms, and a shoe, as on the reference
    `<g fill="${orange}"><circle cx="78" cy="105" r="2.6"/><path d="M73 110h10l-1.6 8h-6.8z"/><path d="M72 104l-3-4M84 104l3-4M78 100v-4" stroke="${orange}" stroke-width="1.4" stroke-linecap="round"/>` +
    `<path d="M113 150l5-5 5 3 4 4v3h-14z"/></g>`, [
      V('heartRate', 78, 132, num(17)),
      W(164, 110, F(OUTFIT, 11, 600, orange, { spacing: 1 })), D(164, 132, num(17)),
      V('steps', 120, 170, F(OUTFIT, 14, 500, '#f4f4f4')),
      H({ length: 104, tail: 30, width: 12, color: '#ffffff', shape: 'pill' }, hand(102, 0, 11, '#ffffff'), hand(106, 0, 2, orange), orange),
    ]);
};

/** A cream chronograph dial: fine numerals, a minute count round the edge and three subdials. The subdial hands are drawn, not live. */
const dessau = () => {
  const ink = '#26262a', dial = '#ece6d3', shade = '#e2dac4', blue = '#55697a';
  const sub = (cx: number, cy: number) => `<circle cx="${cx}" cy="${cy}" r="27" fill="${shade}" stroke="#bdb49c" stroke-width=".8"/>` +
    `<path d="${Array.from({ length: 12 }, (_, i) => `M${at(22, i * 30, cx, cy).join(' ')}L${at(25, i * 30, cx, cy).join(' ')}`).join('')}" stroke="${ink}" stroke-width=".8"/>` + `<circle cx="${cx}" cy="${cy}" r="2.2" fill="${ink}"/>`;
  const tiny = F(OUTFIT, 7, 500, ink), hour = F(OUTFIT, 15, 300, ink), minute = F(OUTFIT, 8, 400, blue);
  let pips = '';
  for (let m = 0; m < 60; m++) if (m % 5) pips += `<circle cx="${at(97, m * 6)[0]}" cy="${at(97, m * 6)[1]}" r=".9"/>`;
  return face('dessau', 'Dessau', [dial, '#e6dfca'],
    `<g fill="${ink}">${pips}</g>` + ticks(12, 93, 100, 1, ink) + sub(78, 120) + sub(162, 120) + sub(120, 164) +
    `<path d="M78 120V100M162 120L146 116" stroke="${ink}" stroke-width="1.4" stroke-linecap="round"/><path d="M120 164H140" stroke="#d6302a" stroke-width="1.4" stroke-linecap="round"/>` +
    arc(34, 236, 262, 4, ink, 120, 164) + arc(34, 226, 234, 4, '#d6302a', 120, 164) + `<rect x="155" y="152" width="18" height="14" fill="#fbf8ee" stroke="${ink}" stroke-width=".8"/>`, [
      ...round(108, ['05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55', null], () => minute),
      ...round(82, ['1', '2', null, '4', '5', null, '7', '8', null, '10', '11', '12'], () => hour),
      X(78, 104, '30', tiny), X(66, 130, '20', tiny), X(90, 130, '10', tiny),
      X(162, 104, '24', tiny), X(178, 120, '6', tiny), X(162, 137, '12', tiny), X(146, 120, '18', tiny),
      X(120, 148, '60', tiny), X(120, 176, 'SOLAR', F(OUTFIT, 5, 700, ink)),
      X(120, 60, 'my watch', F(OUTFIT, 8, 400, ink, { spacing: 2 })),
      D(164, 159, F(OUTFIT, 10, 500, ink)),
      H(hand(52, 6, 5, ink, 'needle'), hand(88, 8, 4, ink, 'needle'), hand(98, 22, 1.6, ink), '#b9bcc0'),
    ]);
};

/** A silver-white dial: five numerals, bars between them, the minutes counted in red at the edge, a small seconds dial at six. */
const saxon = () => {
  const ink = '#23242c', red = '#d9473f';
  let fine = '';
  for (let r = 6; r <= 22; r += 4) fine += `<circle cx="120" cy="160" r="${r}" fill="none" stroke="#d3cec4" stroke-width=".6"/>`;
  return face('saxon', 'Saxon', ['#f0ede7', '#e7e3db'],
    ticks(60, 107, 112, 0.8, ink, (i) => i % 5 !== 0) + ticks(12, 104, 112, 1.2, ink) + ticks(12, 70, 86, 3.2, ink, (i) => i % 2 === 1) +
    `<circle cx="120" cy="160" r="25" fill="#e9e5dd" stroke="#bdb7ab" stroke-width=".8"/>` + fine +
    `<path d="M120 160L134 170" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/><circle cx="120" cy="160" r="2" fill="${ink}"/>` +
    `<rect x="111" y="191" width="18" height="15" fill="#fbfaf7" stroke="${ink}" stroke-width=".8"/>`, [
      ...round(98, ['05', '10', '15', '20', '25', null, '35', '40', '45', '50', '55', '60'], () => F(OUTFIT, 6, 500, red)),
      ...round(78, [null, '2', null, '4', null, null, null, '8', null, '10', null, '12'], () => F(OUTFIT, 20, 500, ink)),
      X(120, 82, 'MY WATCH', F(OUTFIT, 7, 500, ink, { spacing: 3 })),
      D(120, 199, F(OUTFIT, 10, 600, ink)),
      H(hand(50, 0, 7, '#2b3040', 'needle'), hand(86, 0, 6, '#2b3040', 'needle'), null, '#2b3040'),
    ]);
};

/** A warm grey dial inside a fluted gold ring, four violet jewels for the quarters, orange hands. */
const jewel = () => {
  const gold = '#d6a441', orange = '#ff9a1f';
  const gem = (x: number, y: number) => disc(x, y, 7.5, '#2f2a28') + disc(x, y, 5.2, '#9a35cf') + disc(x - 1.4, y - 1.6, 1.6, '#e6b8ff');
  return face('jewel', 'Jewel', ['#4a4441', '#433d3a'],
    `<circle cx="120" cy="120" r="108" fill="none" stroke="${gold}" stroke-width="12"/>` + ticks(150, 102, 114, 0.9, '#8a6420') + ring(120, 120, 115, 0, 359.9, 2, '#2b2726') + ring(120, 120, 101, 0, 359.9, 1, '#2b2726') +
    gem(84, 84) + gem(156, 84) + gem(84, 158) + gem(156, 158), [
      X(120, 54, 'MY WATCH', F(OUTFIT, 6, 600, '#e2bd6a', { spacing: 2 })),
      H(hand(44, 0, 10, orange, 'needle'), hand(74, 0, 9, orange, 'needle'), hand(98, 0, 2.2, orange), '#d9c392'),
    ]);
};

const MAKERS: (() => FaceDesign)[] = [saxon, jewel, float, dessau, bezel, bars, discs, twin, bigDots, column, portholes, california, utility, typograph, rings, field, pilot, glyph, dotted];

/** Fresh copies of the eight faces. */
export function brandFaces(): FaceDesign[] {
  return MAKERS.map((make) => make());
}

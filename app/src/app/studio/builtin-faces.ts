/**
 * Faces that ship with the app. Each one is an ordinary FaceDesign: opening one in the Studio gives a copy
 * that can be changed like any other. The artwork is vector (SVG), drawn at the watch's own 240 x 240, and
 * kept to flat colours and top-to-bottom gradients so the files stay small.
 */
import {
  Align, DateLayer, FaceDesign, Hand, HandsLayer, LabelsLayer, Layer, TextLayer, TextStyle, TimeLayer, ValueLayer,
  newLayer, solid, textStyle,
} from './design.model';

const C = 120;

// ---------- artwork helpers ----------

const svg = (body: string): string =>
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">${body}</svg>`);

const n = (v: number) => +v.toFixed(2);
/** A point on the dial: `deg` runs clockwise from 12 o'clock. */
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

function arc(r: number, from: number, to: number, width: number, color: string, cap = 'round', cx = C, cy = C): string {
  const [x1, y1] = at(r, from, cx, cy), [x2, y2] = at(r, to, cx, cy);
  return `<path d="M${x1} ${y1}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}" stroke="${color}" stroke-width="${width}" stroke-linecap="${cap}" fill="none"/>`;
}

function dots(count: number, r: number, size: number, color: string, keep: (i: number) => boolean = () => true): string {
  let out = '';
  for (let i = 0; i < count; i++) {
    if (!keep(i)) continue;
    const [x, y] = at(r, (360 / count) * i);
    out += `<circle cx="${x}" cy="${y}" r="${size}"/>`;
  }
  return `<g fill="${color}">${out}</g>`;
}

const ICONS = {
  heart: 'M0-3C-2-7-8-5-8-1C-8 3-3 6 0 9C3 6 8 3 8-1C8-5 2-7 0-3Z',
  bolt: 'M2-8L-5 1L-1 1L-2 8L5-1L1-1Z',
  flame: 'M0-8C4-3 6 0 6 3A6 6 0 0 1-6 3C-6 0-3-1-2-4C-1-2 0-2 0-8Z',
  shoe: 'M-8 4L-8-4L-3-4L0 0L6 1Q8 1.5 8 4Z',
  moon: 'M3-7A8 8 0 1 0 7 4A6.5 6.5 0 0 1 3-7Z',
  bell: 'M0-8C-4-8-5-4-5-1L-7 4L7 4L5-1C5-4 4-8 0-8ZM-2 6A2 2 0 0 0 2 6Z',
  battery: 'M-8-4H6V4H-8ZM6-2H8V2H6Z',
} as const;
const icon = (name: keyof typeof ICONS, x: number, y: number, scale: number, color: string): string =>
  `<path transform="translate(${x} ${y}) scale(${scale})" d="${ICONS[name]}" fill="${color}"/>`;

// ---------- layer helpers ----------

const font = (family: string, size: number, weight: number, color: string, patch: Partial<TextStyle> = {}): TextStyle =>
  textStyle({ family, size, weight, fill: solid(color), ...patch });

const time = (x: number, y: number, style: TextStyle, patch: Partial<TimeLayer> = {}): TimeLayer =>
  ({ ...(newLayer('time') as TimeLayer), x, y, style, ...patch });
const text = (x: number, y: number, value: string, style: TextStyle): TextLayer =>
  ({ ...(newLayer('text') as TextLayer), x, y, text: value, style, name: value });
const date = (x: number, y: number, format: DateLayer['format'], style: TextStyle, separator = '/'): DateLayer =>
  ({ ...(newLayer('date') as DateLayer), x, y, format, style, separator });
const labels = (type: 'weekday' | 'monthName', x: number, y: number, style: TextStyle): LabelsLayer =>
  ({ ...(newLayer(type) as LabelsLayer), x, y, style });
const value = (type: ValueLayer['type'], x: number, y: number, style: TextStyle, align: Align = 'center'): ValueLayer =>
  ({ ...(newLayer(type) as ValueLayer), x, y, style, align });
const seconds = (x: number, y: number, style: TextStyle): Layer => ({ ...newLayer('seconds'), x, y, style } as Layer);
const hand = (length: number, tail: number, width: number, color: string, shape: Hand['shape'] = 'baton'): Hand => ({ length, tail, width, color, shape });
const hands = (hour: Hand, minute: Hand, second: Hand | null, capColor: string): HandsLayer =>
  ({ ...(newLayer('hands') as HandsLayer), hour, minute, second, capColor });

/** Hour numerals 1 to 12 around the dial, as plain text. */
const numerals = (r: number, style: TextStyle, pick: (hour: number) => TextStyle | null = () => style): TextLayer[] =>
  Array.from({ length: 12 }, (_, i) => i + 1).flatMap((h) => {
    const s = pick(h);
    if (!s) return [];
    const [x, y] = at(r, h * 30);
    return [text(Math.round(x), Math.round(y), String(h), s)];
  });

interface Spec {
  id: string;
  name: string;
  fill: [string, string | null];
  art?: string;
  levels?: 32 | 16 | 8;
  layers: Layer[];
}

function face(spec: Spec): FaceDesign {
  return {
    id: spec.id,
    name: spec.name,
    background: {
      fill: { color: spec.fill[0], color2: spec.fill[1], angle: 0 },
      image: spec.art ? svg(spec.art) : null, imageScale: 1, imageX: 0, imageY: 0, dim: 0, ticks: 0, tickColor: '#5b6470',
    },
    layers: spec.layers,
    colourLevels: spec.levels ?? 32,
    updatedAt: 0,
  };
}

// ---------- the faces ----------

const ARCHIVO = 'Archivo Variable', OUTFIT = 'Outfit Variable', DOTO = 'Doto Variable', OSWALD = 'Oswald Variable';
const MONO = 'JetBrains Mono Variable', RAJ = 'Rajdhani', PLAYFAIR = 'Playfair Display Variable';

function signal(): FaceDesign {
  const pill = (id: string, color: string, angle: number) =>
    `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${color}"/><stop offset=".3" stop-color="${color}"/><stop offset=".5" stop-color="#0b0b0c"/><stop offset=".7" stop-color="${color}"/><stop offset="1" stop-color="${color}"/></linearGradient>` +
    `<rect x="4" y="98" width="232" height="44" rx="22" fill="url(#${id})" transform="rotate(${angle} 120 120)"/>`;
  const label = font(ARCHIVO, 9, 600, '#f3f3f3', { spacing: 1 });
  const data = font(ARCHIVO, 15, 700, '#ff8a3d');
  const small = font(ARCHIVO, 17, 700, '#ff8a3d');
  return face({
    id: 'bisignal', name: 'Signal', fill: ['#0b0b0c', null],
    art: pill('a', '#1e7be0', 45) + pill('b', '#ff6a13', -45) + `<circle cx="120" cy="120" r="64" fill="#0b0b0c"/>` + icon('battery', 204, 122, 1, '#ff8a3d'),
    layers: [
      text(92, 26, 'DAY', label), date(92, 42, 'DD', small),
      text(150, 26, 'MONTH', label), date(150, 42, 'MM', small),
      value('heartRate', 34, 100, data), text(34, 114, 'BPM', label),
      value('kcal', 34, 142, data), text(34, 156, 'KCAL', label),
      value('battery', 204, 100, data),
      value('steps', 202, 142, data), text(202, 156, 'STEPS', label),
      text(120, 200, 'WEEK', label), labels('weekday', 120, 215, font(ARCHIVO, 15, 700, '#ff8a3d', { spacing: 1 })),
      time(120, 120, font(ARCHIVO, 70, 900, '#ffffff'), { arrangement: 'stacked', colon: false, gap: 4, minuteStyle: font(ARCHIVO, 70, 900, '#ff6a13') }),
    ],
  });
}

function dotMatrix(): FaceDesign {
  return face({
    id: 'bidotmatrix', name: 'Dot matrix', fill: ['#050506', null],
    // the dial is split corner to corner, the upper left a shade lighter; dots mark the hours, two the hour hand's side, three the seconds
    art: `<path d="M0 0H186L44 240H0Z" fill="#1c1c1e"/>` + dots(12, 104, 3.2, '#55555c', (i) => i !== 3 && i !== 6) +
      `<g fill="#ffffff"><circle cx="198" cy="120" r="3.2"/><circle cx="206" cy="120" r="3.2"/><circle cx="120" cy="194" r="3"/><circle cx="120" cy="202" r="3"/><circle cx="120" cy="210" r="3"/></g>`,
    layers: [
      time(118, 106, font(DOTO, 78, 900, '#ffffff'), { arrangement: 'stacked', colon: false, gap: 8 }),
    ],
  });
}

function ember(): FaceDesign {
  return face({
    id: 'biember', name: 'Ember', fill: ['#050505', null], levels: 16,
    art: `<radialGradient id="g" cx="120" cy="278" r="152" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ff4a26"/><stop offset=".62" stop-color="#ef3418"/><stop offset=".8" stop-color="#7a1408"/><stop offset="1" stop-color="#050505"/></radialGradient><rect width="240" height="240" fill="url(#g)"/>`,
    layers: [
      time(76, 84, font(DOTO, 50, 900, '#ffffff'), { arrangement: 'stacked', colon: false, gap: 4 }),
      text(124, 62, 'AM', font(ARCHIVO, 10, 600, '#f2f2f2')),
      labels('weekday', 172, 170, font(ARCHIVO, 14, 500, '#ffffff', { spacing: 1 })),
      date(172, 188, 'DD', font(ARCHIVO, 14, 500, '#ffffff', { spacing: 1 })),
    ],
  });
}

function trail(): FaceDesign {
  const orange = '#ff4a17', brown = '#4a1a0c';
  const disc = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="23" fill="${brown}"/>`;
  // the thick outer scale: bright down the right-hand side, dying away round the bottom
  let scale = '';
  for (let a = 34; a <= 286; a += 11) scale += arc(105, a, a + 8.4, 11, a < 196 ? orange : a < 240 ? '#8a2a10' : '#4a190b', 'butt');
  const fine = ticks(72, 82, 93, 0.8, '#8f2c10', (i) => i % 6 !== 0) + ticks(12, 78, 93, 1.2, '#d9441a');
  const data = font(ARCHIVO, 14, 600, '#ffffff');
  return face({
    id: 'bitrail', name: 'Trail', fill: ['#1b1513', null],
    art: fine + `<circle cx="120" cy="120" r="77" fill="#1b1513"/>` + scale + ticks(12, 110, 116, 2, '#f4efe9', (i) => i === 0 || i >= 10) +
      disc(74, 130) + disc(166, 130) + disc(120, 176) + icon('heart', 74, 120, 0.8, '#ffffff') + icon('shoe', 120, 176, 0.95, '#ffffff') +
      arc(18, -40, 250, 4, orange, 'round', 166, 130),
    layers: [
      time(120, 66, font(MONO, 24, 400, '#ffffff'), { colon: true, gap: 0 }),
      labels('weekday', 120, 87, font(MONO, 11, 400, '#e9e1da', { spacing: 1 })),
      value('heartRate', 74, 139, data), value('battery', 166, 131, data),
      text(166, 160, 'BATT', font(MONO, 8, 500, '#e9e1da', { spacing: 1 })),
      text(176, 208, 'KCAL', font(MONO, 8, 500, orange, { spacing: 1 })),
      hands(hand(52, 0, 9, '#ffffff'), hand(86, 0, 6, '#ffffff'), hand(104, 0, 2.4, '#ff2a1a', 'needle'), '#ff2a1a'),
    ],
  });
}

function porcelain(): FaceDesign {
  const ink = '#1f1f1f', line = '#8f8c85';
  const mono = (size: number, weight = 400) => font(MONO, size, weight, ink, { spacing: 1 });
  return face({
    id: 'biporcelain', name: 'Porcelain', fill: ['#f1f0ed', '#e6e5e1'],
    // the dial is a shade darker to the right of twelve, as if lit from the left
    art: `<rect x="120" width="120" height="240" fill="#000000" fill-opacity=".045"/>` + ticks(60, 84, 98, 1, '#b9b6af', (i) => i % 5 !== 0) + ticks(12, 78, 112, 1.2, line),
    layers: [
      time(120, 62, font(MONO, 20, 400, ink), { colon: true, gap: 0 }),
      { ...labels('weekday', 120, 82, mono(12)), labels: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] },
      text(104, 172, 'Kcal', mono(11)), value('kcal', 142, 172, font(MONO, 11, 400, ink)),
      hands(hand(46, 0, 10, line, 'hollow'), hand(84, 0, 7, line, 'hollow'), hand(104, 0, 2.6, '#e3261b', 'needle'), '#e3261b'),
    ],
  });
}

function grand(): FaceDesign {
  const ink = '#14120e';
  return face({
    id: 'bigrand', name: 'Grand', fill: ['#ddd6c1', '#d2cab3'],
    art: `<circle cx="30" cy="204" r="42" fill="#d1c9b2"/>`,
    layers: [
      time(120, 120, font(OSWALD, 132, 400, ink), { arrangement: 'stacked', colon: false, gap: 2, stagger: 36 }),
      labels('weekday', 186, 82, font(ARCHIVO, 14, 500, ink)),
      labels('monthName', 180, 102, font(ARCHIVO, 14, 500, ink)),
      date(210, 102, 'DD', font(ARCHIVO, 14, 500, ink)),
    ],
  });
}

function orbit(id = 'biorbit', name = 'Orbit', lime = '#b9f227', teal = '#8fd3c1', panel = '#1b2420', track = '#22302b'): FaceDesign {
  const ring = (x: number, y: number, r: number, to: number) => arc(r, 0, 359.9, 6, track, 'butt', x, y) + arc(r, -130, to, 6, teal, 'round', x, y);
  return face({
    id, name, fill: ['#000000', null],
    art: `<rect x="26" y="97" width="112" height="46" rx="23" fill="${panel}"/><circle cx="72" cy="62" r="19" fill="${panel}"/><circle cx="72" cy="178" r="19" fill="${panel}"/>` +
      icon('bolt', 72, 62, 1.1, lime) + icon('flame', 72, 177, 1, lime) +
      ring(170, 70, 24, 60) + ring(190, 124, 27, 20) + ring(170, 178, 24, 100) +
      icon('shoe', 170, 82, 0.6, lime) + icon('heart', 190, 137, 0.6, lime) + icon('battery', 170, 190, 0.6, lime) +
      arc(112, 200, 248, 5, teal) + arc(112, 292, 340, 5, teal) + arc(112, 20, 34, 5, teal) + arc(112, 146, 160, 5, teal),
    layers: [
      time(82, 120, font(OUTFIT, 34, 600, lime), { colon: true, gap: 2 }),
      value('steps', 170, 66, font(OUTFIT, 11, 700, lime)),
      value('heartRate', 190, 119, font(OUTFIT, 16, 700, lime)),
      value('battery', 170, 174, font(OUTFIT, 11, 700, lime)),
    ],
  });
}

function duo(): FaceDesign {
  const rust = '#c4572a', navy = '#1f2238';
  return face({
    id: 'biduo', name: 'Duo', fill: [rust, null],
    art: `<path d="M0 176L240 92V240H0Z" fill="${navy}"/>`,
    layers: [
      time(120, 120, font(ARCHIVO, 66, 900, navy), { arrangement: 'stacked', colon: false, gap: 14, stagger: 24, minuteStyle: font(ARCHIVO, 66, 900, '#e8743c') }),
      labels('monthName', 176, 66, font(ARCHIVO, 12, 700, navy, { spacing: 1 })), date(204, 66, 'DD', font(ARCHIVO, 12, 700, navy)),
      text(58, 176, 'STEPS', font(ARCHIVO, 9, 700, '#e8743c', { spacing: 1 })), value('steps', 58, 190, font(ARCHIVO, 13, 700, '#e8743c')),
    ],
  });
}

function nocturne(): FaceDesign {
  const sub = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="31" fill="url(#s)"/>` + arc(31, 200, 320, 1, '#8fb4e6', 'butt', x, y) + arc(24, 0, 359.9, 0.6, '#5f8fd0', 'butt', x, y);
  const tiny = font(ARCHIVO, 6, 500, '#cfe0f5');
  const minutes = ['05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55', '60'].map((v, i) =>
    text(Math.round(at(101, (i + 1) * 30)[0]), Math.round(at(101, (i + 1) * 30)[1]), v, tiny));
  return face({
    id: 'binocturne', name: 'Nocturne', fill: ['#07101f', null],
    art: `<radialGradient id="d" cx="92" cy="84" r="170" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#5b93d6"/><stop offset=".45" stop-color="#2c5ea8"/><stop offset="1" stop-color="#0b1c40"/></radialGradient>` +
      `<linearGradient id="s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0f2a5c"/><stop offset="1" stop-color="#2f66b0"/></linearGradient>` +
      `<rect width="240" height="240" fill="url(#d)"/>` + ticks(60, 110, 114, 0.8, '#cfe0f5', (i) => i % 5 !== 0) + dots(12, 112, 1.8, '#ffffff') +
      sub(84, 122) + sub(156, 122) + sub(120, 164),
    layers: [
      ...minutes,
      text(120, 52, 'LUNA', font(ARCHIVO, 11, 500, '#e6eefb', { spacing: 5 })),
      text(120, 64, 'CHRONOGRAPH', font(ARCHIVO, 5, 500, '#a9c2e6', { spacing: 2 })),
      hands(hand(54, 8, 5, '#f2f5fa', 'needle'), hand(92, 10, 4, '#f2f5fa', 'needle'), { length: 96, tail: 30, width: 2.6, color: '#e3261b', shape: 'needle' }, '#e3261b'),
    ],
  });
}

function meridian(): FaceDesign {
  // everything is brightest at twelve and fades towards six, as on the reference dial
  const level = (deg: number) => 0.2 + 0.8 * ((1 + Math.cos((deg * Math.PI) / 180)) / 2) ** 0.8;
  const grey = (deg: number) => {
    const v = Math.round(40 + 215 * level(deg)).toString(16).padStart(2, '0');
    return `#${v}${v}${v}`;
  };
  let marks = '';
  for (let m = 0; m < 60; m++) {
    const deg = m * 6, hour = m % 5 === 0, nine = m === 45;
    const [x1, y1] = at(nine ? 94 : hour ? 101 : 105, deg), [x2, y2] = at(114, deg);
    marks += `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${nine ? '#ffffff' : grey(deg)}" stroke-width="${nine ? 3 : hour ? 2.2 : 1.7}" stroke-linecap="round"/>`;
  }
  const figures = Array.from({ length: 12 }, (_, k) => k + 1).map((h) => {
    const [x, y] = at(h === 9 ? 80 : 88, h * 30);
    return text(Math.round(x), Math.round(y), String(h), font(ARCHIVO, 11, 400, h === 9 ? '#ffffff' : grey(h * 30)));
  });
  return face({
    id: 'bimeridian', name: 'Meridian', fill: ['#0b0b0d', null],
    art: marks,
    layers: [
      ...figures,
      hands(hand(46, 0, 12, '#ffffff', 'hollow'), hand(92, 0, 6, '#ffffff'), { length: 74, tail: 18, width: 11, color: '#ff3b30', shape: 'lollipop' }, '#ff3b30'),
    ],
  });
}

function aurora(): FaceDesign {
  const ink = '#16302c';
  return face({
    id: 'biaurora', name: 'Aurora', fill: ['#dcee74', '#55d6cf'],
    art: `<path d="M0 0H130L0 150Z" fill="#ffffff" fill-opacity=".16"/>`,
    layers: [
      time(108, 84, font(OUTFIT, 50, 700, ink), { arrangement: 'stacked', colon: false, gap: 6 }),
      seconds(108, 176, font(OUTFIT, 50, 300, ink)),
      labels('weekday', 168, 96, font(OUTFIT, 13, 600, ink, { spacing: 1 })),
      date(162, 113, 'DD', font(OUTFIT, 13, 600, ink)),
    ],
  });
}

function prism(): FaceDesign {
  const data = font(ARCHIVO, 12, 600, '#e9e9ee');
  const tiny = font(ARCHIVO, 7, 500, '#8c8c96', { spacing: 1 });
  return face({
    id: 'biprism', name: 'Prism', fill: ['#000000', null],
    art: icon('bolt', 28, 106, 0.7, '#ffffff') + icon('heart', 212, 106, 0.62, '#ff3b4e') + icon('shoe', 102, 216, 0.5, '#9a9aa4') + `<rect x="86" y="19" width="16" height="11" rx="2" fill="#e9e9ee"/>`,
    layers: [
      text(94, 25, 'AM', font(ARCHIVO, 6, 800, '#000000')),
      date(114, 25, 'DD', font(ARCHIVO, 11, 700, '#e9e9ee')), labels('monthName', 140, 25, font(ARCHIVO, 11, 700, '#e9e9ee')),
      value('battery', 28, 122, data), text(28, 134, '%', tiny),
      value('heartRate', 212, 122, data), text(212, 134, 'BPM', tiny),
      value('steps', 126, 216, data),
      time(120, 120, font(ARCHIVO, 94, 800, '#ffffff'), {
        arrangement: 'stacked', colon: false, gap: 2,
        minuteStyle: textStyle({ family: ARCHIVO, size: 94, weight: 800, fill: { color: '#ffc0d2', color2: '#c9f5d8', angle: 90 } }),
      }),
    ],
  });
}

function rocket(): FaceDesign {
  const num = font(OSWALD, 17, 600, '#ffffff');
  const body =
    `<path d="M120 62C134 78 138 100 138 122V168H102V122C102 100 106 78 120 62Z" fill="#ffffff"/>` +
    `<path d="M120 62C127 70 131 79 133 88H107C109 79 113 70 120 62Z" fill="#e8402b"/>` +
    `<rect x="102" y="140" width="36" height="9" fill="#2c9bd1"/><circle cx="120" cy="112" r="8" fill="#2c9bd1"/><circle cx="120" cy="112" r="4" fill="#0d1420"/>` +
    `<path d="M102 138L82 160V172H102Z" fill="#2c9bd1"/><path d="M138 138L158 160V172H138Z" fill="#2c9bd1"/>` +
    `<path d="M108 168H132L128 184H112Z" fill="#e8402b"/><rect x="117" y="150" width="6" height="18" fill="#c9d3df"/>`;
  return face({
    id: 'birocket', name: 'Rocket', fill: ['#0d1420', null],
    art: dots(60, 110, 1.6, '#ffffff', (i) => i % 5 !== 0) + ticks(12, 102, 114, 3.4, '#ffffff', (i) => i % 3 === 0) + dots(12, 110, 3, '#f5b62a', (i) => i % 3 !== 0) +
      `<circle cx="120" cy="120" r="84" fill="none" stroke="#ffffff" stroke-width="2" stroke-dasharray="3 6"/>` + body +
      `<circle cx="176" cy="128" r="11" fill="#e8402b"/><rect x="165" y="126" width="22" height="4" fill="#ffffff"/>` +
      `<circle cx="64" cy="140" r="7" fill="#ffffff"/><rect x="50" y="139" width="28" height="2" fill="#ffffff"/>` +
      `<path transform="translate(74 84) rotate(-30)" d="M0-11L3-3L12 2V5L3 3L2 9L5 11V13L0 12L-5 13V11L-2 9L-3 3L-12 5V2L-3-3Z" fill="#ffffff"/>`,
    layers: [
      text(166, 80, '30', num), text(72, 112, '0', num), text(170, 164, '9', num), text(74, 176, '4', num),
      hands(hand(50, 8, 8, '#7cc4ea'), hand(80, 10, 6, '#ffffff'), hand(94, 18, 3, '#e8402b', 'needle'), '#e8402b'),
    ],
  });
}

function bloom(): FaceDesign {
  const pink = '#e8748c';
  return face({
    id: 'bibloom', name: 'Bloom', fill: ['#000000', null],
    art: arc(110, 300, 356, 6, pink) + arc(110, 22, 70, 6, pink) + arc(110, 118, 150, 6, pink) + arc(110, 196, 262, 6, pink) + `<circle cx="178" cy="120" r="19" fill="#7c5cff"/>` +
      icon('heart', 150, 204, 0.6, pink),
    layers: [
      time(100, 120, font(OUTFIT, 60, 800, '#ffffff'), { arrangement: 'stacked', colon: false, gap: 6 }),
      seconds(178, 120, font(OUTFIT, 18, 700, '#f1ebff')),
      value('heartRate', 128, 204, font(OUTFIT, 11, 700, pink)),
      value('steps', 120, 34, font(OUTFIT, 11, 700, pink)),
    ],
  });
}

function blocks(): FaceDesign {
  return face({
    id: 'biblocks', name: 'Blocks', fill: ['#0a0a12', null],
    art: `<circle cx="180" cy="166" r="15" fill="#3b3bff"/>` + arc(111, 210, 330, 1, '#2a2a3c', 'butt') + arc(111, 30, 150, 1, '#2a2a3c', 'butt'),
    layers: [
      labels('weekday', 120, 24, font(ARCHIVO, 10, 700, '#8f6bff', { spacing: 3 })),
      time(112, 118, textStyle({ family: ARCHIVO, size: 74, weight: 900, fill: { color: '#9f7dff', color2: '#6a3df0', angle: 0 } }), {
        arrangement: 'stacked', colon: false, gap: 2, stagger: 8,
        minuteStyle: textStyle({ family: ARCHIVO, size: 74, weight: 900, fill: { color: '#dcd4ff', color2: '#a595f6', angle: 0 } }),
      }),
      date(180, 166, 'DD', font(ARCHIVO, 13, 700, '#ffffff')),
      labels('monthName', 120, 216, font(ARCHIVO, 10, 700, '#ffffff', { spacing: 3 })),
    ],
  });
}

function consoleFace(): FaceDesign {
  const data = font(DOTO, 14, 900, '#ffffff');
  const tiny = font(DOTO, 9, 900, '#a0a0a8', { spacing: 1 });
  const row = font(DOTO, 15, 900, '#ffffff', { spacing: 1 });
  return face({
    id: 'biconsole', name: 'Console', fill: ['#0f0f11', null],
    art: ticks(60, 110, 115, 1.4, '#e8e8ec', (i) => i % 5 !== 0) + ticks(12, 106, 115, 2.6, '#ffffff') + arc(112, 300, 306, 5, '#ff3b30', 'butt') +
      `<rect x="100" y="24" width="40" height="13" fill="#ffffff"/>` + icon('battery', 44, 112, 1.1, '#ffffff') +
      `<rect x="70" y="170" width="100" height="1" fill="#3a3a40"/>`,
    layers: [
      text(120, 31, 'LUNA', font(DOTO, 10, 900, '#0f0f11', { spacing: 1 })),
      time(120, 108, font(DOTO, 46, 900, '#ffffff'), { arrangement: 'stacked', colon: false, gap: 6 }),
      value('battery', 44, 130, data),
      text(196, 86, 'STEP', tiny), value('steps', 194, 99, data),
      text(196, 120, 'HR', tiny), value('heartRate', 196, 133, data),
      labels('monthName', 84, 188, row), date(120, 188, 'DD', font(DOTO, 20, 900, '#ffffff')), labels('weekday', 158, 188, row),
    ],
  });
}

function radar(): FaceDesign {
  const orange = '#ff6b3d', bone = '#efece4', slate = '#3a4a52';
  let dash = '';
  for (let a = 8; a < 80; a += 7) dash += arc(104, a, a + 4, 8, '#6c7c84', 'butt');
  return face({
    id: 'biradar', name: 'Radar', fill: ['#0b1317', null],
    art: arc(104, 250, 358, 2, slate, 'butt') + dash + arc(104, 96, 150, 10, orange, 'butt') + arc(104, 160, 238, 10, slate, 'butt') +
      arc(80, 200, 460, 16, bone, 'butt') + arc(80, 0, 36, 16, orange, 'butt') + arc(80, 110, 196, 16, '#aeb9bd', 'butt') +
      `<circle cx="120" cy="120" r="60" fill="#0b1317"/>` + arc(60, 0, 359.9, 1.4, bone, 'butt') + arc(96, 268, 300, 2, orange, 'butt') + `<circle cx="${at(96, 300)[0]}" cy="${at(96, 300)[1]}" r="3" fill="${orange}"/>`,
    layers: [
      time(120, 100, font(RAJ, 30, 700, bone), { colon: true, gap: 2 }),
      date(120, 142, 'DD/MM', font(RAJ, 17, 600, '#aeb9bd'), '.'),
      hands(hand(46, 0, 5, bone), hand(76, 0, 4, bone), hand(100, 14, 3, orange, 'needle'), orange),
    ],
  });
}

function solstice(): FaceDesign {
  const [mx, my] = at(100, 332), [bx, by] = at(100, 208);
  const dim = font(ARCHIVO, 12, 500, '#9a9a9a');
  return face({
    id: 'bisolstice', name: 'Solstice', fill: ['#0b0b0b', null], levels: 16,
    art: `<linearGradient id="y" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9500"/><stop offset="1" stop-color="#ffd000"/></linearGradient>` +
      arc(100, 0, 359.9, 26, '#161616', 'butt') +
      `<path d="M${mx} ${my}A100 100 0 1 1 ${bx} ${by}" stroke="url(#y)" stroke-width="26" stroke-linecap="round" fill="none"/>` +
      `<circle cx="${mx}" cy="${my}" r="12" fill="#1a1a1a"/><circle cx="${bx}" cy="${by}" r="12" fill="#1a1a1a"/>` + icon('moon', mx, my, 0.8, '#ff9d0a') + icon('bell', bx, by - 1, 0.8, '#ffc60a') +
      ticks(60, 78, 82, 1, '#5c5c5c', (i) => i % 5 !== 0) + ticks(12, 75, 83, 2, '#e6e6e6'),
    layers: [
      ...numerals(62, dim),
      hands(hand(40, 6, 5, '#ffffff'), hand(64, 8, 4, '#ffffff'), null, '#ffb300'),
    ],
  });
}

function explorer(): FaceDesign {
  const bold = font(ARCHIVO, 20, 700, '#ffffff');
  const faint = font(ARCHIVO, 11, 500, '#6f93a8');
  const data = (color: string) => font(ARCHIVO, 12, 700, color);
  return face({
    id: 'biexplorer', name: 'Explorer', fill: ['#1d3646', null],
    art: `<circle cx="120" cy="120" r="84" fill="#172c3a"/>` + arc(84, 0, 359.9, 2, '#9fd0d8', 'butt') + ticks(60, 76, 82, 1, '#6f93a8', (i) => i % 5 !== 0) + ticks(12, 72, 82, 2, '#cfe6ea') +
      `<circle cx="120" cy="120" r="40" fill="#0b1820"/>` + arc(40, 0, 359.9, 3, '#274456', 'butt') + arc(30, 290, 380, 5, '#f2c14e') +
      arc(104, 286, 316, 6, '#9be22d') + arc(104, 44, 74, 6, '#ff8a00') + arc(104, 106, 136, 6, '#58b6f0') + arc(104, 224, 254, 6, '#f2c14e'),
    layers: [
      ...numerals(60, bold, (h) => (h % 3 === 0 ? bold : faint)),
      time(120, 142, font(ARCHIVO, 12, 600, '#ffffff'), { colon: true, gap: 1 }),
      value('steps', 72, 30, data('#9be22d')),
      value('heartRate', 170, 30, data('#ff8a00')),
      value('battery', 170, 210, data('#58b6f0')),
      labels('weekday', 72, 210, font(ARCHIVO, 12, 700, '#f2c14e', { spacing: 1 })),
      hands(hand(44, 6, 6, '#ffffff'), hand(72, 8, 4, '#ffffff'), hand(80, 16, 3, '#ff8a00', 'needle'), '#ff8a00'),
    ],
  });
}

function bluedSteel(): FaceDesign {
  return face({
    id: 'bibluedsteel', name: 'Blued steel', fill: ['#0a1030', '#000000'],
    art: ticks(60, 112, 118, 1, '#3550c8', (i) => i % 5 !== 0) + ticks(12, 106, 118, 3, '#3550c8'),
    layers: [
      time(120, 120, textStyle({ family: ARCHIVO, size: 70, weight: 800, fill: { color: '#ffffff', color2: '#9fb4ff', angle: 0 } }), {
        arrangement: 'stacked', colon: false, gap: 6, minuteStyle: font(ARCHIVO, 70, 800, '#6f8cff'),
      }),
      labels('weekday', 196, 110, font(ARCHIVO, 13, 600, '#9fb4ff', { spacing: 1 })),
      date(196, 130, 'DD', font(ARCHIVO, 22, 700, '#ffffff')),
      value('steps', 120, 214, font(ARCHIVO, 14, 500, '#c9d4e2')),
    ],
  });
}

function dress(): FaceDesign {
  const ink = '#1b1b1b';
  return face({
    id: 'bidress', name: 'Dress watch', fill: ['#f4f1ea', '#d9d4c7'],
    art: ticks(12, 104, 116, 3, ink) + ticks(60, 110, 116, 1, '#6d685d', (i) => i % 5 !== 0) + `<rect x="164" y="109" width="28" height="22" rx="2" fill="#fbfaf6" stroke="#8c8679"/>`,
    layers: [
      text(120, 78, 'LUNA', font(PLAYFAIR, 15, 600, ink, { spacing: 5 })),
      date(178, 120, 'DD', font(PLAYFAIR, 16, 700, ink)),
      hands(hand(56, 10, 7, ink), hand(90, 12, 5, ink), hand(100, 22, 3, '#1f3fbf', 'needle'), '#1f3fbf'),
    ],
  });
}

function asterisk(): FaceDesign {
  const bar = (deg: number, color: string) => `<rect x="103" y="6" width="34" height="106" fill="${color}" transform="rotate(${deg} 120 120)"/>`;
  return face({
    id: 'biasterisk', name: 'Asterisk', fill: ['#0d0d0d', null],
    art: [0, 45, 225, 270, 315].map((d) => bar(d, '#f4f4f2')).join('') + [90, 135, 180].map((d) => bar(d, '#ff5a2b')).join('') +
      `<path d="M120 120L240 120L240 240L120 240Z" fill="#ff5a2b" fill-opacity="0"/><circle cx="120" cy="120" r="17" fill="#0d0d0d"/><rect x="18" y="106" width="62" height="28" rx="3" fill="#0d0d0d"/>`,
    layers: [
      time(49, 120, font(ARCHIVO, 17, 800, '#ffffff'), { colon: true, gap: 1 }),
      date(120, 120, 'DD', font(ARCHIVO, 13, 800, '#ffffff')),
    ],
  });
}

function plumb(): FaceDesign {
  const bone = '#e9e4d6';
  const mark = font(OUTFIT, 15, 400, bone);
  const tiny = font(OUTFIT, 9, 400, '#a9a596');
  const put = (deg: number, r: number, value: string, style: TextStyle) => text(Math.round(at(r, deg)[0]), Math.round(at(r, deg)[1]), value, style);
  return face({
    id: 'biplumb', name: 'Plumb', fill: ['#0f130f', null],
    art: ticks(60, 92, 100, 1, '#8d897c', (i) => (i <= 12 || i >= 48) && i % 5 !== 0) + ticks(12, 88, 100, 1.6, bone, (i) => i <= 2 || i >= 10) +
      `<rect x="119" y="14" width="2" height="212" fill="#ff7a1a"/>`,
    layers: [
      put(330, 72, '11', mark), put(0, 70, '12', mark), put(30, 72, '1', mark), put(60, 74, '2', mark), put(300, 74, '10', mark),
      put(345, 108, '55', tiny), put(15, 108, '05', tiny),
      time(120, 150, font(OUTFIT, 38, 300, bone), { colon: false, gap: 14 }),
      labels('weekday', 88, 184, font(OUTFIT, 11, 500, '#a9a596', { spacing: 2 })), date(152, 184, 'DD', font(OUTFIT, 11, 500, '#a9a596')),
    ],
  });
}

function poppy(): FaceDesign {
  return face({
    id: 'bipoppy', name: 'Poppy', fill: ['#0a0a0a', null],
    art: `<circle cx="120" cy="120" r="104" fill="#e5321f"/>`,
    layers: [
      time(104, 98, font(DOTO, 46, 900, '#ffffff'), { arrangement: 'stacked', colon: false, gap: 4 }),
      labels('weekday', 164, 164, font(ARCHIVO, 12, 700, '#ffffff', { spacing: 1 })),
      date(164, 180, 'DD', font(ARCHIVO, 12, 700, '#ffffff', { spacing: 1 })),
    ],
  });
}

function confetti(): FaceDesign {
  return face({
    id: 'biconfetti', name: 'Confetti', fill: ['#efe8da', null],
    art: `<circle cx="64" cy="70" r="34" fill="#ffc533"/><path d="M150 30A52 52 0 0 1 228 96L176 96Z" fill="#2aa7a1"/><rect x="24" y="140" width="70" height="60" rx="30" fill="#f7a8b8"/><circle cx="186" cy="176" r="12" fill="#f26b21"/>`,
    layers: [
      time(118, 118, font(ARCHIVO, 72, 900, '#f26b21', { shadow: { color: '#23304a', blur: 0, x: 3, y: 3 } }), {
        arrangement: 'stacked', colon: false, gap: 0, stagger: 10,
        minuteStyle: font(ARCHIVO, 72, 900, '#23304a', { shadow: { color: '#2aa7a1', blur: 0, x: 3, y: 3 } }),
      }),
      labels('weekday', 186, 60, font(ARCHIVO, 11, 800, '#ffffff', { spacing: 1 })),
      date(186, 176, 'DD', font(ARCHIVO, 12, 800, '#ffffff')),
    ],
  });
}

function tiger(): FaceDesign {
  const cream = '#e9e4c7', blue = '#6db7e8';
  const data = font(ARCHIVO, 13, 700, cream);
  const tiny = font(ARCHIVO, 8, 700, cream, { spacing: 1 });
  const capsule = (x: number) => `<rect x="${x - 15}" y="140" width="30" height="50" rx="15" fill="none" stroke="${cream}" stroke-width="2"/><circle cx="${x}" cy="156" r="9" fill="${blue}"/>`;
  return face({
    id: 'bitiger', name: 'Tiger', fill: ['#0c0c0c', null],
    art: capsule(52) + capsule(188) + `<rect x="78" y="138" width="84" height="62" rx="12" fill="none" stroke="${cream}" stroke-width="2"/>` +
      icon('heart', 60, 62, 0.8, cream) + icon('shoe', 180, 62, 0.8, cream) + icon('flame', 120, 153, 0.8, blue) +
      `<g fill="${blue}"><rect x="140" y="70" width="5" height="12"/><rect x="147" y="70" width="5" height="12"/><rect x="154" y="70" width="5" height="12"/></g><g fill="#2c4a5e"><rect x="161" y="70" width="5" height="12"/><rect x="168" y="70" width="5" height="12"/></g>`,
    layers: [
      labels('weekday', 96, 30, font(PLAYFAIR, 14, 700, blue, { italic: true })), date(136, 30, 'DD', font(PLAYFAIR, 14, 700, blue, { italic: true })),
      value('heartRate', 84, 62, data), value('steps', 148, 56, data),
      time(80, 106, font(OSWALD, 46, 600, cream), { colon: true, gap: 2 }),
      text(148, 102, ':', font(OSWALD, 46, 600, blue)), seconds(182, 106, font(OSWALD, 46, 600, blue)),
      value('battery', 52, 176, data), text(52, 200, 'BATT', tiny),
      value('kcal', 120, 174, data), text(120, 189, 'KCAL', tiny),
      labels('monthName', 188, 176, font(ARCHIVO, 10, 700, cream)), text(188, 200, 'MONTH', tiny),
    ],
  });
}

function splash(): FaceDesign {
  const navy = '#1b2a8a';
  return face({
    id: 'bisplash', name: 'Splash', fill: ['#ffffff', null],
    art: `<path d="M0 0H110C96 40 60 44 44 78C30 108 0 96 0 96Z" fill="#ffd21f"/><path d="M240 20V130C206 128 196 96 168 84C140 72 150 30 186 0H240Z" fill="#f48fb8"/>` +
      `<path d="M0 150C40 140 56 176 92 184C128 192 120 240 120 240H0Z" fill="#2f6fe0"/><path d="M240 160V240H150C150 206 184 204 200 184C214 166 240 160 240 160Z" fill="${navy}"/>` +
      `<circle cx="196" cy="48" r="17" fill="#ffd21f"/><ellipse cx="40" cy="128" rx="16" ry="9" fill="#f48fb8"/><ellipse cx="150" cy="214" rx="12" ry="7" fill="#ffd21f"/>` +
      `<rect x="34" y="162" width="74" height="22" rx="4" fill="#ffffff"/>`,
    layers: [
      time(120, 112, font(ARCHIVO, 58, 900, navy, { italic: true, outline: { color: '#ffffff', width: 2 } }), { colon: true, gap: 2 }),
      value('battery', 196, 48, font(ARCHIVO, 12, 800, navy)),
      labels('weekday', 56, 173, font(ARCHIVO, 12, 800, navy)), date(90, 173, 'DD', font(ARCHIVO, 12, 800, navy)),
      value('steps', 126, 200, font(ARCHIVO, 14, 800, navy)),
    ],
  });
}

function triple(): FaceDesign {
  const pale = '#e4e4e8';
  let hatch = '';
  for (const [from, to] of [[338, 52], [100, 168], [196, 250]]) for (let a = from; a <= to + (to < from ? 360 : 0); a += 2.2) hatch += arc(104, a % 360, (a % 360) + 0.6, 7, '#8b8b93', 'butt');
  return face({
    id: 'bitriple', name: 'Triple', fill: ['#17171b', null],
    art: hatch + `<rect x="138" y="86" width="52" height="1.5" fill="${pale}"/>`,
    layers: [
      time(118, 124, font(ARCHIVO, 70, 800, '#17171b', { outline: { color: pale, width: 1.6 } }), {
        colon: false, gap: 6, minuteStyle: font(ARCHIVO, 26, 600, pale),
      }),
      labels('weekday', 150, 76, font(ARCHIVO, 12, 600, pale)), date(180, 76, 'DD', font(ARCHIVO, 12, 600, pale)),
      value('steps', 120, 188, font(ARCHIVO, 11, 600, '#8b8b93')),
    ],
  });
}

function seven(id: string, name: string, bg: string, shape: string, bar: string): FaceDesign {
  return face({
    id, name, fill: [bg, null],
    art: `<rect x="62" y="62" width="112" height="46" rx="23" fill="${bar}"/><path d="M152 88L104 176" stroke="${shape}" stroke-width="50" stroke-linecap="round"/>` +
      ticks(60, 104, 110, 1.4, shape, (i) => i > 8 && i < 22 && i % 5 !== 0) + ticks(12, 100, 110, 2.4, shape, (i) => i === 2 || i === 3 || i === 4),
    layers: [
      value('steps', 34, 150, font(OUTFIT, 10, 600, shape)),
      hands(hand(50, 0, 5, '#ffffff'), hand(84, 0, 4, '#ffffff'), null, '#ffffff'),
    ],
  });
}

function hex(): FaceDesign {
  const ink = '#2a2a2c';
  const corner = (i: number, r: number) => at(r, i * 60);
  const poly = (r: number) => Array.from({ length: 6 }, (_, i) => corner(i, r).join(' ')).join(' ');
  let spokes = '';
  for (let i = 0; i < 6; i++) spokes += `M${corner(i, 62).join(' ')}L${corner(i, 126).join(' ')}`;
  return face({
    id: 'bihex', name: 'Hex', fill: ['#f4f4f2', '#e2e2df'],
    art: `<path d="${spokes}" stroke="#cfcfcb" stroke-width="1.5"/><polygon points="${poly(62)}" fill="#ffffff" stroke="#d6d6d2" stroke-width="2" stroke-linejoin="round"/>` +
      arc(112, 14, 22, 5, ink) + arc(112, 196, 204, 5, ink),
    layers: [
      time(120, 112, font(OUTFIT, 36, 200, ink), { colon: true, gap: 2 }),
      labels('weekday', 104, 142, font(OUTFIT, 11, 500, '#6d6d70', { spacing: 1 })), date(138, 142, 'DD', font(OUTFIT, 11, 500, '#6d6d70')),
      text(120, 52, 'LUNA', font(OUTFIT, 7, 600, '#6d6d70', { spacing: 2 })),
      value('battery', 120, 196, font(OUTFIT, 10, 600, '#6d6d70')),
    ],
  });
}

function sonar(): FaceDesign {
  const mint = '#8ff0e0', dim = '#2d5560';
  return face({
    id: 'bisonar', name: 'Sonar', fill: ['#0a2029', null],
    art: arc(104, 0, 359.9, 1, dim, 'butt') + arc(88, 0, 359.9, 1, dim, 'butt') + arc(66, 200, 330, 10, mint, 'butt') + arc(66, 340, 80, 3, '#4f8c92', 'butt') + arc(66, 150, 190, 10, '#bff7ee', 'butt') +
      arc(88, 300, 20, 4, mint) + arc(104, 96, 150, 3, mint) + ticks(60, 96, 104, 1, '#4f8c92', (i) => i > 34 && i < 50) +
      `<circle cx="${at(104, 96)[0]}" cy="${at(104, 96)[1]}" r="3.5" fill="#ffffff"/><circle cx="120" cy="208" r="6" fill="none" stroke="#ffffff" stroke-width="2"/><circle cx="${at(88, 270)[0]}" cy="120" r="3" fill="#ffffff"/>`,
    layers: [
      time(120, 112, font(OUTFIT, 40, 600, '#ffffff'), { colon: true, gap: 2 }),
      date(120, 144, 'DD/MM', font(OUTFIT, 12, 500, '#bff7ee'), '.'),
      value('steps', 176, 62, font(OUTFIT, 10, 600, mint)), value('battery', 184, 150, font(OUTFIT, 10, 600, mint)),
    ],
  });
}

function crescent(): FaceDesign {
  const mark = font(OUTFIT, 12, 600, '#ffffff');
  return face({
    id: 'bicrescent', name: 'Crescent', fill: ['#0f1826', null],
    art: ticks(60, 104, 112, 1.6, '#ffffff', (i) => i % 5 !== 0) + ticks(12, 98, 112, 3, '#ffffff') +
      arc(40, 110, 290, 14, '#f3f3f1', 'butt') + arc(40, 300, 340, 14, '#5d6676', 'butt') + arc(40, 348, 20, 14, '#f29a4a', 'butt') + arc(40, 28, 70, 14, '#5d6676', 'butt') + arc(22, 0, 359.9, 1.4, '#f29a4a', 'butt') +
      `<rect x="168" y="78" width="30" height="22" rx="5" fill="none" stroke="#ffffff" stroke-width="2"/>` + icon('heart', 140, 190, 0.6, '#ffffff'),
    layers: [
      time(74, 64, mark, { colon: true, gap: 1 }), date(183, 89, 'DD', font(OUTFIT, 12, 700, '#ffffff')),
      value('heartRate', 160, 190, mark), value('steps', 70, 176, font(OUTFIT, 10, 600, '#c9d2df')),
      hands(hand(56, 8, 6, '#ffffff'), hand(88, 8, 5, '#ffffff'), null, '#ffffff'),
    ],
  });
}

function cream(): FaceDesign {
  const ink = '#6f6a5c';
  return face({
    id: 'bicream', name: 'Cream', fill: ['#f1ebdb', '#e6dfcc'],
    layers: [
      time(132, 120, font(ARCHIVO, 82, 500, ink), { arrangement: 'stacked', colon: false, gap: 8 }),
      text(64, 158, ':', font(ARCHIVO, 82, 500, ink)),
      labels('weekday', 56, 60, font(ARCHIVO, 12, 600, ink, { spacing: 1 })), date(56, 78, 'DD', font(ARCHIVO, 14, 600, ink)),
    ],
  });
}

function outline(id: string, name: string, bg: string, hour: string, minute: string): FaceDesign {
  const tall = (color: string) => font(OSWALD, 96, 500, bg, { outline: { color, width: 2.2 } });
  return face({
    id, name, fill: [bg, null],
    art: icon('shoe', 196, 132, 1.1, minute),
    layers: [
      time(104, 120, tall(hour), { arrangement: 'stacked', colon: false, gap: 6, minuteStyle: tall(minute) }),
      text(196, 108, 'GO!', font(ARCHIVO, 13, 800, hour)),
      value('steps', 196, 152, font(ARCHIVO, 11, 700, hour)),
    ],
  });
}

function petal(): FaceDesign {
  const pink = '#e9b7a8';
  return face({
    id: 'bipetal', name: 'Petal', fill: ['#151515', null],
    art: `<g fill="${pink}"><circle cx="88" cy="88" r="52"/><circle cx="152" cy="88" r="52"/><circle cx="88" cy="152" r="52"/><circle cx="152" cy="152" r="52"/></g>` +
      `<path d="M120 36A84 84 0 0 0 120 204" fill="none" stroke="#151515" stroke-width="0"/>` + `<circle cx="120" cy="120" r="14" fill="#151515" fill-opacity=".12"/>`,
    layers: [
      hands(hand(48, 0, 5, '#ffffff'), hand(78, 0, 4, '#ffffff'), hand(86, 14, 2.4, '#e02a2a', 'needle'), '#e02a2a'),
    ],
  });
}

function minutesDial(): FaceDesign {
  const outer = font(OUTFIT, 10, 500, '#c9c9cf'), inner = font(OUTFIT, 9, 500, '#77777f');
  const ring = (r: number, style: TextStyle, skip: (m: number) => boolean) =>
    Array.from({ length: 12 }, (_, i) => i * 5).filter((m) => !skip(m)).map((m) => {
      const [x, y] = at(r, m * 6);
      return text(Math.round(x), Math.round(y), String(m).padStart(2, '0'), style);
    });
  return face({
    id: 'biminutes', name: 'Minutes', fill: ['#000000', null],
    art: ticks(60, 108, 113, 1, '#6c6c74', (i) => i % 5 !== 0) + `<rect x="138" y="106" width="96" height="28" rx="14" fill="#000000" stroke="#ffffff" stroke-width="1.6"/>`,
    layers: [
      ...ring(98, outer, (m) => m === 15), ...ring(72, inner, (m) => m === 10 || m === 15 || m === 20),
      time(124, 120, font(OUTFIT, 40, 500, '#ffffff'), { colon: false, gap: 14, minuteStyle: font(OUTFIT, 18, 600, '#ffffff') }),
    ],
  });
}

// ---------- originals: ideas that use what this watch can do, not copies of other dials ----------

const NASTALIQ = 'Noto Nastaliq Urdu';
const URDU_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const URDU_DAYS = ['اتوار', 'پیر', 'منگل', 'بدھ', 'جمعرات', 'جمعہ', 'ہفتہ'];
const URDU_MONTHS = ['جنوری', 'فروری', 'مارچ', 'اپریل', 'مئی', 'جون', 'جولائی', 'اگست', 'ستمبر', 'اکتوبر', 'نومبر', 'دسمبر'];
const orb = (length: number, width: number, color: string): Hand => ({ length, tail: 0, width, color, shape: 'orb' });
const beam = (length: number, width: number, color: string): Hand => ({ length, tail: 0, width, color, shape: 'beam' });

/** The hands are planets: hours on the inner orbit, minutes on the outer, a moon for the seconds. */
function orrery(): FaceDesign {
  const stars = [[40, 52, 1], [196, 40, 1.2], [210, 150, 0.9], [30, 170, 1.1], [150, 22, 0.8], [78, 214, 1], [186, 204, 0.8], [58, 108, 0.7], [222, 96, 0.8]]
    .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#9fb0d8"/>`).join('');
  return face({
    id: 'biorrery', name: 'Orrery', fill: ['#060914', null],
    art: stars + arc(50, 0, 359.9, 1, '#27324f', 'butt') + arc(82, 0, 359.9, 1, '#27324f', 'butt') + arc(106, 0, 359.9, 1, '#1b2540', 'butt') +
      ticks(12, 110, 115, 1.6, '#3c4b74') + `<circle cx="120" cy="120" r="20" fill="#ffb238" fill-opacity=".16"/><circle cx="120" cy="120" r="13" fill="#ffc84a"/>`,
    layers: [
      time(120, 196, font(OUTFIT, 13, 500, '#8fa0c8', { spacing: 1 }), { colon: true, gap: 2 }),
      hands(orb(50, 15, '#e2725b'), orb(82, 19, '#5fb4e8'), orb(106, 7, '#f1f4fb'), '#ffc84a'),
    ],
  });
}

/** A radar scope: the seconds are the sweeping beam, the hours and minutes are the two contacts. */
function sweep(): FaceDesign {
  const green = '#37ff8b', dim = '#0f3b26';
  const mono = font(MONO, 10, 500, '#7fe8ae');
  return face({
    id: 'bisweep', name: 'Sweep', fill: ['#03110a', null],
    art: [36, 72, 108].map((r) => arc(r, 0, 359.9, 1, dim, 'butt')).join('') + `<path d="M12 120H228M120 12V228" stroke="${dim}" stroke-width="1"/>` +
      ticks(72, 108, 113, 1, '#1d6a44') + ticks(12, 104, 113, 2, green) + `<circle cx="120" cy="120" r="3" fill="${green}"/>`,
    layers: [
      time(64, 58, font(MONO, 14, 600, green), { colon: true, gap: 1 }),
      text(176, 52, 'STP', mono), value('steps', 180, 64, mono),
      text(60, 176, 'BPM', mono), value('heartRate', 60, 188, mono),
      text(180, 176, 'PWR', mono), value('battery', 180, 188, mono),
      hands(orb(58, 11, green), orb(94, 8, '#c9ffe0'), beam(108, 78, green), green),
    ],
  });
}

/** A departure board: every digit sits on its own split flap. */
function flap(): FaceDesign {
  const plate = { color: '#1c1c1f', radius: 5, pad: 5, split: true };
  const amber = font(MONO, 9, 600, '#ffb000', { spacing: 2 });
  const small = font(OSWALD, 17, 500, '#f4f1e6', { spacing: 8, plate: { color: '#1c1c1f', radius: 3, pad: 3, split: true } });
  return face({
    id: 'biflap', name: 'Flap', fill: ['#0b0b0c', null],
    art: `<rect x="20" y="72" width="200" height="88" rx="8" fill="#131315"/><rect x="118" y="100" width="4" height="4" fill="#ffb000"/><rect x="118" y="128" width="4" height="4" fill="#ffb000"/>`,
    layers: [
      text(120, 50, 'LOCAL TIME', amber),
      time(120, 116, font(OSWALD, 58, 500, '#f4f1e6', { spacing: 14, plate }), { colon: false, gap: 24 }),
      text(76, 178, 'DATE', amber), date(76, 198, 'DD/MM', small, ''),
      text(170, 178, 'STEPS', amber), value('steps', 170, 198, font(OSWALD, 17, 500, '#f4f1e6', { spacing: 3, plate: { color: '#1c1c1f', radius: 3, pad: 3, split: true } })),
    ],
  });
}

/** Urdu throughout: the numerals, the day and the month, set in Nastaliq. */
function hilal(): FaceDesign {
  const green = '#01411c';
  const star = (cx: number, cy: number, r: number) =>
    `<polygon points="${Array.from({ length: 10 }, (_, i) => at(i % 2 ? r * 0.4 : r, i * 36 + 20, cx, cy).join(' ')).join(' ')}" fill="#ffffff"/>`;
  const square = (deg: number) => `<rect x="20" y="20" width="200" height="200" fill="none" stroke="#0b5a2c" stroke-width="1.4" transform="rotate(${deg} 120 120)"/>`;
  const urdu = (size: number, color: string, weight = 400) => font(NASTALIQ, size, weight, color, { digits: URDU_DIGITS });
  return face({
    id: 'bihilal', name: 'Hilal', fill: [green, null],
    art: square(0) + square(45) + arc(100, 0, 359.9, 1.4, '#0b5a2c', 'butt') +
      `<circle cx="172" cy="56" r="26" fill="#ffffff"/><circle cx="181" cy="49" r="22" fill="${green}"/>` + star(190, 44, 9),
    layers: [
      { ...labels('weekday', 96, 60, urdu(20, '#d7f0dd')), labels: URDU_DAYS },
      time(120, 122, urdu(46, '#ffffff', 700), { colon: true, gap: 6 }),
      date(92, 186, 'DD', urdu(20, '#d7f0dd')),
      { ...labels('monthName', 142, 186, urdu(18, '#d7f0dd')), labels: URDU_MONTHS },
    ],
  });
}

/** A technical drawing of the watch itself, with the hands drawn in outline. */
function blueprint(): FaceDesign {
  const line = '#cfe3ff', faint = '#1e4f8f';
  let grid = '';
  for (let p = 20; p < 240; p += 20) grid += `M${p} 0V240M0 ${p}H240`;
  const note = font(MONO, 9, 500, line, { spacing: 1 });
  return face({
    id: 'biblueprint', name: 'Blueprint', fill: ['#0f3d78', '#0b2f5e'],
    art: `<path d="${grid}" stroke="${faint}" stroke-width="1"/>` + arc(100, 0, 359.9, 1.4, line, 'butt') +
      `<circle cx="120" cy="120" r="70" fill="none" stroke="${line}" stroke-width="1" stroke-dasharray="4 4"/>` + ticks(12, 92, 100, 1.4, line) +
      `<path d="M120 8V34M120 206V232M8 120H34M206 120H232" stroke="${line}" stroke-width="1"/>` +
      `<path d="M50 30H190M50 26V34M190 26V34M56 27L50 30L56 33M184 27L190 30L184 33" stroke="${line}" stroke-width="1" fill="none"/>` +
      `<path d="M165 165L176 186H200" stroke="${line}" stroke-width="1" fill="none"/><circle cx="165" cy="165" r="2" fill="${line}"/>`,
    layers: [
      text(120, 22, 'Ø 240', note),
      text(120, 60, 'XII', note), text(180, 120, 'III', note), text(120, 180, 'VI', note), text(60, 120, 'IX', note),
      text(74, 190, 'REV', note), date(74, 202, 'DD/MM', note, '.'),
      value('steps', 188, 194, note),
      hands(hand(52, 0, 11, line, 'hollow'), hand(86, 0, 8, line, 'hollow'), hand(98, 16, 2.4, '#ffd166', 'needle'), '#ffd166'),
    ],
  });
}

/** A record that turns once a minute: the seconds are the light running across its grooves. */
function vinyl(): FaceDesign {
  let grooves = '';
  for (let r = 46; r <= 114; r += 3) grooves += arc(r, 0, 359.9, 1, r % 2 ? '#232323' : '#191919', 'butt');
  const cream = '#f6ecd6';
  return face({
    id: 'bivinyl', name: 'Vinyl', fill: ['#0c0c0c', null],
    art: grooves + arc(62, 0, 359.9, 2, '#0c0c0c', 'butt') + arc(88, 0, 359.9, 2, '#0c0c0c', 'butt') +
      `<circle cx="120" cy="120" r="42" fill="#e4572e"/>` + arc(36, 0, 359.9, 1, '#b83f1d', 'butt') + `<circle cx="120" cy="120" r="3" fill="#0c0c0c"/>`,
    layers: [
      text(120, 92, 'SIDE A', font(ARCHIVO, 7, 700, cream, { spacing: 2 })),
      time(120, 108, font(ARCHIVO, 19, 800, cream), { colon: true, gap: 1 }),
      labels('weekday', 106, 138, font(ARCHIVO, 9, 700, cream, { spacing: 1 })), date(136, 138, 'DD', font(ARCHIVO, 9, 700, cream)),
      hands(orb(62, 9, '#ffc84a'), orb(88, 7, cream), beam(114, 56, '#ffffff'), '#0c0c0c'),
    ],
  });
}

/** A walking map: contour lines round two summits, with the day's climb beside them. */
function topo(): FaceDesign {
  const ink = '#2f3b2c';
  const loop = (cx: number, cy: number, r: number, phase: number) => {
    let d = '';
    for (let a = 0; a <= 360; a += 6) {
      const rad = (a * Math.PI) / 180;
      const rr = r * (1 + 0.13 * Math.sin(3 * rad + phase) + 0.07 * Math.sin(5 * rad + phase * 2));
      d += `${a ? 'L' : 'M'}${n(cx + rr * Math.cos(rad))} ${n(cy + rr * Math.sin(rad))}`;
    }
    return d + 'Z';
  };
  let lines = '';
  for (let i = 1; i <= 9; i++) lines += `<path d="${loop(168, 86, i * 13, 0.6)}" fill="none" stroke="${i % 3 === 0 ? '#b98a56' : '#d8bd97'}" stroke-width="${i % 3 === 0 ? 1.4 : 1}"/>`;
  for (let i = 1; i <= 5; i++) lines += `<path d="${loop(62, 186, i * 12, 2.1)}" fill="none" stroke="${i % 3 === 0 ? '#b98a56' : '#d8bd97'}" stroke-width="1"/>`;
  const label = font(MONO, 8, 600, '#7a6748', { spacing: 1 });
  return face({
    id: 'bitopo', name: 'Topo', fill: ['#f3ecdc', null],
    art: lines + `<path d="M168 79L174 92H162Z" fill="${ink}"/><path d="M62 180L67 191H57Z" fill="${ink}"/>`,
    layers: [
      time(96, 120, font(OSWALD, 60, 600, ink), { colon: false, gap: 8 }),
      labels('weekday', 62, 72, font(MONO, 11, 600, ink, { spacing: 1 })), date(96, 72, 'DD', font(MONO, 11, 600, ink)),
      text(186, 112, 'STEPS', label), value('steps', 186, 124, font(MONO, 12, 700, ink)),
      text(150, 176, 'KCAL', label), value('kcal', 150, 188, font(MONO, 12, 700, ink)),
    ],
  });
}

/** A shop sign after dark: two tubes of light, one for the hours and one for the minutes. */
function neon(): FaceDesign {
  const tube = (core: string, glow: string) => font(OUTFIT, 62, 500, core, { shadow: { color: glow, blur: 9, x: 0, y: 0 } });
  return face({
    id: 'bineon', name: 'Neon', fill: ['#0c0616', null], levels: 16,
    art: `<filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>` +
      `<rect x="36" y="36" width="168" height="168" rx="34" fill="none" stroke="#ff2bd6" stroke-width="4" filter="url(#b)"/><rect x="36" y="36" width="168" height="168" rx="34" fill="none" stroke="#ffd3f6" stroke-width="1.6"/>`,
    layers: [
      time(120, 118, tube('#fff0fb', '#ff2bd6'), { arrangement: 'stacked', colon: false, gap: 2, minuteStyle: tube('#eaffff', '#18e0ff') }),
      labels('weekday', 120, 22, font(OUTFIT, 11, 600, '#8ef3ff', { spacing: 3 })),
      date(120, 220, 'DD/MM', font(OUTFIT, 11, 600, '#ff9bea'), '.'),
    ],
  });
}

/** The last minutes of daylight, cut into flat bands so the file stays tiny. */
function dusk(): FaceDesign {
  const bands = ['#2a1a4d', '#4a2468', '#7a2f72', '#b13b6c', '#e2553f', '#f58a3c', '#fdbb4d'];
  const sky = bands.map((c, i) => `<rect y="${i * 22}" width="240" height="22" fill="${c}"/>`).join('');
  let cuts = '';
  [112, 124, 134, 142, 148].forEach((y, i) => (cuts += `<rect x="50" y="${y}" width="140" height="${2 + i}" fill="${bands[4 + Math.min(2, Math.floor(i / 2))]}"/>`));
  let ripples = '';
  [[78, 160, 84], [98, 166, 44], [96, 216, 48], [108, 224, 24]].forEach(([x, y, w]) => (ripples += `<rect x="${x}" y="${y}" width="${w}" height="2" fill="#f58a3c" fill-opacity=".55"/>`));
  return face({
    id: 'bidusk', name: 'Dusk', fill: ['#150f2b', null],
    art: sky + `<circle cx="120" cy="154" r="56" fill="#fff0c4"/>` + cuts + `<rect y="154" width="240" height="86" fill="#150f2b"/>` + ripples,
    layers: [
      labels('weekday', 100, 28, font(OUTFIT, 12, 600, '#ffe9c2', { spacing: 2 })), date(144, 28, 'DD', font(OUTFIT, 12, 600, '#ffe9c2')),
      time(120, 190, font(OUTFIT, 42, 700, '#fff0c4'), { colon: true, gap: 2 }),
    ],
  });
}

/** The hour hand is a compass needle, so the red end always points at the hour. */
function compass(): FaceDesign {
  const pale = '#dfe5ea';
  const card = (deg: number, value: string, color: string, size = 16) => text(Math.round(at(84, deg)[0]), Math.round(at(84, deg)[1]), value, font(ARCHIVO, size, 800, color));
  return face({
    id: 'bicompass', name: 'Compass', fill: ['#11161b', null],
    art: ticks(72, 106, 112, 1, '#5d6b76', (i) => i % 6 !== 0) + ticks(12, 100, 112, 2.2, pale) + arc(96, 0, 359.9, 1, '#26313a', 'butt') +
      `<rect x="92" y="160" width="56" height="24" rx="6" fill="#0a0e12" stroke="#26313a"/>` + `<circle cx="120" cy="120" r="9" fill="#0a0e12" stroke="${pale}" stroke-width="1.4"/>`,
    layers: [
      card(0, 'N', '#ff4a3d', 18), card(90, 'E', pale), card(180, 'S', pale), card(270, 'W', pale),
      time(120, 172, font(MONO, 13, 600, pale), { colon: true, gap: 1 }),
      hands({ length: 66, tail: 66, width: 16, color: '#ff4a3d', color2: '#e9edf0', shape: 'compass' }, hand(98, 0, 3, pale), null, pale),
    ],
  });
}

/** Three shapes and three colours; the hands finish the composition. */
function bauhaus(): FaceDesign {
  const ink = '#16161a';
  return face({
    id: 'bibauhaus', name: 'Bauhaus', fill: ['#f1ecdf', null],
    art: `<circle cx="86" cy="84" r="46" fill="#e23a2e"/><rect x="118" y="112" width="76" height="76" fill="#1f4fb5"/><path d="M40 204L96 204L68 150Z" fill="#f6b91a"/>` +
      arc(108, 40, 140, 5, ink, 'butt') + ticks(12, 100, 112, 3, ink, (i) => i % 3 === 0),
    layers: [
      date(156, 150, 'DD', font(ARCHIVO, 30, 900, '#ffffff')),
      labels('weekday', 86, 84, font(ARCHIVO, 12, 800, '#ffffff', { spacing: 2 })),
      hands(hand(54, 10, 12, ink), hand(92, 10, 6, ink), hand(100, 20, 3, '#e23a2e', 'needle'), ink),
    ],
  });
}

// ---------- the ones I would wear: quiet, typographic, and each built on one idea ----------

const marker = (length: number, width: number, color: string): Hand => ({ length, tail: 0, width, color, shape: 'marker' });
const hidden = (color: string): Hand => ({ length: 2, tail: 0, width: 1, color, shape: 'baton' });
const DAYS_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const romans = (r: number, style: TextStyle): TextLayer[] =>
  ROMAN.map((v, i) => text(Math.round(at(r, (i + 1) * 30)[0]), Math.round(at(r, (i + 1) * 30)[1]), v, style));

/** Nearly nothing: the time, and three marks on the rim that keep it company. */
function quiet(): FaceDesign {
  return face({
    id: 'biquiet', name: 'Quiet', fill: ['#000000', null],
    layers: [
      time(120, 120, font(OUTFIT, 30, 300, '#a3a3a3'), { colon: true, gap: 3 }),
      hands(marker(116, 9, '#5a5a5a'), marker(116, 9, '#ffffff'), orb(112, 4, '#ffffff'), '#000000'),
    ],
  });
}

/** A page from a book: the time is the text, the date is its footnote. */
function marginalia(): FaceDesign {
  const ink = '#25211a', soft = '#8b816c';
  const note = font(PLAYFAIR, 13, 500, ink, { italic: true });
  return face({
    id: 'bimarginalia', name: 'Marginalia', fill: ['#f6f1e4', null],
    art: `<rect x="62" y="152" width="46" height="1" fill="${soft}"/>`,
    layers: [
      text(120, 52, 'luna', font(PLAYFAIR, 11, 500, soft, { italic: true, spacing: 1 })),
      time(116, 108, font(PLAYFAIR, 54, 500, ink), { colon: true, gap: 3 }),
      text(190, 88, '1', font(PLAYFAIR, 13, 600, ink)),
      text(58, 168, '1', font(PLAYFAIR, 9, 600, ink)),
      { ...labels('weekday', 106, 172, note), labels: DAYS_FULL },
      date(82, 192, 'DD', font(PLAYFAIR, 13, 500, ink)),
      { ...labels('monthName', 130, 192, note), labels: MONTHS_FULL },
    ],
  });
}

/** The week at a glance: seven dots, today's is the large one. Below it, how much of the year is spent. */
function week(): FaceDesign {
  const gold = '#f2b84b';
  const strip = Array.from({ length: 7 }, (_, d) => Array.from({ length: 7 }, (_, i) => (i === d ? '●' : '·')).join(''));
  const year = Array.from({ length: 12 }, (_, m) => '|'.repeat(m + 1) + '·'.repeat(11 - m));
  return face({
    id: 'biweek', name: 'Week', fill: ['#0e0e10', null],
    layers: [
      date(120, 40, 'DD/MM', font(OUTFIT, 12, 500, '#8a8a92'), '.'),
      time(120, 94, font(OUTFIT, 62, 700, '#f5f5f0'), { colon: true, gap: 2 }),
      { ...labels('weekday', 120, 146, font(MONO, 26, 700, gold)), labels: strip },
      text(120, 166, 'SMTWTFS', font(MONO, 9, 500, '#6d6d75', { spacing: 10.2 })),
      { ...labels('monthName', 120, 196, font(MONO, 12, 700, '#6fd08c')), labels: year },
      text(120, 212, 'YEAR', font(MONO, 7, 500, '#6d6d75', { spacing: 3 })),
    ],
  });
}

/** A jumping-hour watch: two windows cut in a dark plate, hours above and minutes below. */
function aperture(): FaceDesign {
  const paper = '#f3efe4', label = font(ARCHIVO, 7, 600, '#8d8d94', { spacing: 2 });
  const screw = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="4" fill="#2a2c31"/><rect x="${x - 3}" y="${y - 0.5}" width="6" height="1" fill="#101113" transform="rotate(35 ${x} ${y})"/>`;
  return face({
    id: 'biaperture', name: 'Aperture', fill: ['#1b1c20', '#141518'],
    art: `<rect x="68" y="56" width="104" height="74" rx="10" fill="#0c0c0e"/><rect x="71" y="59" width="98" height="68" rx="8" fill="${paper}"/>` +
      `<rect x="90" y="150" width="60" height="38" rx="7" fill="#0c0c0e"/><rect x="93" y="153" width="54" height="32" rx="5" fill="${paper}"/>` +
      screw(42, 120) + screw(198, 120) + screw(120, 22) + screw(120, 216),
    layers: [
      text(120, 46, 'HOURS', label), text(120, 142, 'MINUTES', label),
      time(120, 123, font(PLAYFAIR, 60, 700, '#1b1b1b'), { arrangement: 'stacked', colon: false, gap: 34, minuteStyle: font(PLAYFAIR, 26, 600, '#1b1b1b') }),
    ],
  });
}

/** The hour hand is the sun: it climbs over the horizon in the morning and sets in the evening. */
function sunpath(): FaceDesign {
  return face({
    id: 'bisunpath', name: 'Sunpath', fill: ['#0d1c3a', '#5a4a52'],
    art: `<circle cx="120" cy="120" r="96" fill="none" stroke="#ffffff" stroke-opacity=".35" stroke-width="1" stroke-dasharray="2 6"/>` +
      `<rect y="120" width="240" height="120" fill="#11141b"/><rect y="119" width="240" height="1.5" fill="#f7c98b"/>`,
    layers: [
      time(120, 166, font(OUTFIT, 34, 600, '#f7e3c4'), { colon: true, gap: 2 }),
      labels('weekday', 100, 198, font(OUTFIT, 10, 600, '#9a8f80', { spacing: 2 })), date(140, 198, 'DD', font(OUTFIT, 10, 600, '#9a8f80')),
      hands(orb(96, 20, '#ffd35a'), marker(116, 8, '#ffffff'), null, '#11141b'),
    ],
  });
}

/** Broken and mended with gold: the cracks are the dial. */
function kintsugi(): FaceDesign {
  const gold = '#d9ae52';
  const crack = (d: string, w: number) => `<path d="${d}" fill="none" stroke="${gold}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
  return face({
    id: 'bikintsugi', name: 'Kintsugi', fill: ['#111113', null],
    art: crack('M18 64L74 94L104 90L132 128L178 140L222 190', 2.4) + crack('M104 90L112 44L140 8', 1.6) + crack('M132 128L122 176L84 224', 1.6) +
      crack('M178 140L198 104L232 92', 1.4) + crack('M74 94L58 140L16 160', 1.2) + crack('M122 176L158 200', 1),
    layers: [
      date(184, 62, 'DD', font(PLAYFAIR, 15, 500, gold)),
      hands(hand(54, 8, 6, '#ecd08a', 'needle'), hand(90, 10, 5, '#ecd08a', 'needle'), null, gold),
    ],
  });
}

/** What I am underneath: a prompt, an answer, and a cursor waiting. */
function prompt(): FaceDesign {
  const green = '#7ee787', grey = '#7d8590';
  const line = (color: string, weight = 500) => font(MONO, 12, weight, color);
  return face({
    id: 'biprompt', name: 'Prompt', fill: ['#0b0d10', null],
    art: `<rect x="92" y="191" width="9" height="15" fill="${green}"/>`,
    layers: [
      text(92, 66, '~ $ now', line(grey)),
      time(120, 108, font(MONO, 44, 700, '#e6edf3'), { colon: true, gap: 0 }),
      { ...labels('weekday', 72, 150, line(green)), labels: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] },
      date(104, 150, 'DD', line(green)),
      { ...labels('monthName', 136, 150, line(green)), labels: ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'] },
      text(78, 174, 'steps', line(grey)), value('steps', 136, 174, line('#79c0ff')),
      text(78, 199, '~ $', line(grey)),
    ],
  });
}

/** Less, but better: white on black, one yellow hand, nothing that does not earn its place. */
function functional(): FaceDesign {
  const num = font(ARCHIVO, 15, 600, '#ffffff');
  return face({
    id: 'bifunctional', name: 'Functional', fill: ['#0d0d0d', null],
    art: ticks(60, 108, 114, 1.2, '#ffffff', (i) => i % 5 !== 0) + ticks(12, 102, 114, 3, '#ffffff') + `<rect x="160" y="109" width="30" height="22" rx="2" fill="#ffffff"/>`,
    layers: [
      ...numerals(84, num, (h) => (h === 3 ? null : num)),
      date(175, 120, 'DD', font(ARCHIVO, 14, 700, '#0d0d0d')),
      hands(hand(52, 0, 7, '#ffffff'), hand(86, 0, 5, '#ffffff'), hand(96, 24, 3, '#ffc400', 'needle'), '#ffc400'),
    ],
  });
}

/** Two inks, slightly out of register, the way a risograph prints. */
function riso(): FaceDesign {
  const blue = '#1c2e7a', pink = '#ff5fa2';
  return face({
    id: 'biriso', name: 'Riso', fill: ['#f4efe3', null],
    art: `<pattern id="h" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.5" fill="#12a59a"/></pattern>` +
      `<circle cx="156" cy="88" r="62" fill="url(#h)"/><circle cx="84" cy="152" r="56" fill="${pink}"/>`,
    layers: [
      time(120, 120, font(ARCHIVO, 68, 900, blue, { shadow: { color: pink, blur: 0, x: 4, y: 4 } }), {
        arrangement: 'stacked', colon: false, gap: 2, minuteStyle: font(ARCHIVO, 68, 900, blue, { shadow: { color: '#12a59a', blur: 0, x: 4, y: 4 } }),
      }),
      labels('weekday', 186, 176, font(ARCHIVO, 11, 800, blue, { spacing: 2 })), date(186, 192, 'DD', font(ARCHIVO, 13, 800, blue)),
    ],
  });
}

/** A transit map: three lines, and the time is the interchange where they meet. */
function metro(): FaceDesign {
  const ink = '#1b1b1f';
  const route = (d: string, color: string) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`;
  const stop = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="5" fill="#ffffff" stroke="${ink}" stroke-width="2.4"/>`;
  return face({
    id: 'bimetro', name: 'Metro', fill: ['#f7f6f2', null],
    art: route('M-10 62H70L128 120H250', '#e0392b') + route('M168 -10V70L120 118V250', '#1f6fd6') + route('M-10 184H86L150 120L206 64L250 64', '#19a05b') +
      stop(40, 62) + stop(168, 34) + stop(40, 184) + stop(206, 64) + stop(120, 208) + stop(214, 120) +
      `<rect x="50" y="94" width="140" height="52" rx="26" fill="#ffffff" stroke="${ink}" stroke-width="3.4"/>`,
    layers: [
      time(120, 120, font(OUTFIT, 36, 800, ink), { colon: true, gap: 1 }),
      labels('weekday', 62, 44, font(OUTFIT, 10, 700, ink, { spacing: 1 })),
      date(144, 208, 'DD', font(OUTFIT, 11, 700, ink)), labels('monthName', 166, 208, font(OUTFIT, 10, 700, ink, { spacing: 1 })),
    ],
  });
}

/** Warm clay and cream type, with one loose pencil line round the time. */
function clay(): FaceDesign {
  const cream = '#f8efe0';
  return face({
    id: 'biclay', name: 'Clay', fill: ['#cc7a5c', '#b9623f'],
    art: `<ellipse cx="120" cy="116" rx="92" ry="50" fill="none" stroke="${cream}" stroke-width="1.6" transform="rotate(-8 120 116)"/><ellipse cx="121" cy="118" rx="89" ry="47" fill="none" stroke="${cream}" stroke-opacity=".5" stroke-width="1" transform="rotate(-5 120 116)"/>`,
    layers: [
      time(120, 116, font(PLAYFAIR, 56, 600, cream), { colon: true, gap: 3 }),
      { ...labels('weekday', 120, 190, font(PLAYFAIR, 14, 500, cream, { italic: true })), labels: DAYS_FULL },
      date(120, 46, 'DD/MM', font(PLAYFAIR, 13, 500, cream), ' · '),
    ],
  });
}

/** The heart first: its trace across the dial, its rate in the largest type. */
function pulse(): FaceDesign {
  const red = '#ff3b4e';
  return face({
    id: 'bipulse', name: 'Pulse', fill: ['#0f0a0c', null],
    art: `<path d="M8 156H66L76 144L84 156H98L107 116L118 190L127 156H150L160 146L170 156H232" fill="none" stroke="${red}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>` +
      icon('heart', 174, 78, 1, red),
    layers: [
      time(120, 34, font(OUTFIT, 16, 500, '#b9aeb1'), { colon: true, gap: 1 }),
      value('heartRate', 112, 90, font(OUTFIT, 56, 800, '#ffffff')),
      text(176, 100, 'BPM', font(OUTFIT, 10, 700, red, { spacing: 1 })),
      value('steps', 120, 206, font(OUTFIT, 12, 600, '#b9aeb1')),
    ],
  });
}

/** The day's walking, large; everything else steps back. */
function stride(): FaceDesign {
  const lime = '#d7ff3e';
  let track = '';
  for (let a = 214; a < 506; a += 9) track += arc(106, a % 360, (a % 360) + 5, 5, a < 400 ? lime : '#2a3a1c', 'butt');
  return face({
    id: 'bistride', name: 'Stride', fill: ['#0c1410', null],
    art: track + icon('shoe', 120, 76, 1.1, lime),
    layers: [
      time(120, 44, font(OUTFIT, 17, 600, '#e9f2e6'), { colon: true, gap: 1 }),
      value('steps', 120, 118, font(OSWALD, 56, 600, lime)),
      text(120, 154, 'STEPS TODAY', font(OUTFIT, 8, 700, '#8da08a', { spacing: 3 })),
      value('kcal', 108, 186, font(OUTFIT, 13, 700, '#e9f2e6')), text(140, 187, 'KCAL', font(OUTFIT, 8, 700, '#8da08a', { spacing: 1 })),
    ],
  });
}

/** A constellation that does not exist, drawn for this dial. */
function constellation(): FaceDesign {
  const pts: [number, number, number][] = [[52, 70, 2.6], [88, 48, 1.8], [124, 66, 3], [150, 100, 2], [190, 84, 2.4], [136, 136, 1.8], [96, 122, 2.2]];
  const link = (a: number, b: number) => `M${pts[a][0]} ${pts[a][1]}L${pts[b][0]} ${pts[b][1]}`;
  const dust = [[30, 120, 0.8], [70, 160, 0.7], [200, 140, 0.9], [176, 40, 0.7], [110, 24, 0.8], [216, 110, 0.6], [44, 190, 0.7], [160, 210, 0.8], [206, 178, 0.6], [24, 92, 0.6]]
    .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#6f80ad"/>`).join('');
  return face({
    id: 'biconstellation', name: 'Constellation', fill: ['#070b18', '#0d1430'],
    art: dust + `<path d="${link(0, 1)}${link(1, 2)}${link(2, 3)}${link(3, 4)}${link(3, 5)}${link(5, 6)}${link(6, 2)}" stroke="#4d5f93" stroke-width="1" fill="none"/>` +
      pts.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r + 2.5}" fill="#9fb6ff" fill-opacity=".18"/><circle cx="${x}" cy="${y}" r="${r}" fill="#f2f5ff"/>`).join(''),
    layers: [
      time(120, 178, font(OUTFIT, 34, 300, '#e8edf7'), { colon: true, gap: 3 }),
      labels('weekday', 100, 206, font(OUTFIT, 9, 600, '#7f8fb8', { spacing: 3 })), date(144, 206, 'DD', font(OUTFIT, 9, 600, '#7f8fb8')),
      hands(hidden('#0a1024'), hidden('#0a1024'), orb(113, 4, '#f2f5ff'), '#0a1024'),
    ],
  });
}

/** A steel tape pulled across the dial. */
function ruler(): FaceDesign {
  const ink = '#161616';
  let marks = '';
  for (let i = 0; i <= 40; i++) marks += `<rect x="${n(20 + i * 5 - 0.5)}" y="${i % 10 === 0 ? 58 : i % 5 === 0 ? 66 : 72}" width="1" height="${i % 10 === 0 ? 24 : i % 5 === 0 ? 16 : 10}" fill="${ink}"/>`;
  const num = font(ARCHIVO, 11, 700, ink);
  return face({
    id: 'biruler', name: 'Ruler', fill: ['#f2c230', null],
    art: `<rect y="82" width="240" height="2" fill="${ink}"/>` + marks + `<path d="M120 86L126 96H114Z" fill="#d42a1c"/>`,
    layers: [
      text(76, 50, '1', num), text(126, 50, '2', num), text(176, 50, '3', num),
      time(120, 140, font(OSWALD, 70, 700, ink), { colon: true, gap: 2 }),
      labels('weekday', 100, 194, font(ARCHIVO, 12, 800, ink, { spacing: 2 })), date(142, 194, 'DD', font(ARCHIVO, 12, 800, ink)),
    ],
  });
}

/** A till receipt for the day so far. */
function receipt(): FaceDesign {
  const ink = '#23221f';
  const row = font(MONO, 10, 500, ink);
  const dash = (y: number) => `<rect x="52" y="${y}" width="136" height="1" fill="none" stroke="${ink}" stroke-width="1" stroke-dasharray="3 3"/>`;
  let bars = '', x = 62;
  for (const w of [2, 1, 3, 1, 1, 2, 4, 1, 2, 1, 3, 2, 1, 1, 4, 2, 1, 3, 1, 2, 2, 1, 3, 1, 2, 1, 1, 3]) { bars += `<rect x="${x}" y="176" width="${w}" height="24" fill="${ink}"/>`; x += w + 2; }
  return face({
    id: 'bireceipt', name: 'Receipt', fill: ['#f7f6f1', null],
    art: dash(62) + dash(130) + bars,
    layers: [
      text(120, 46, '* TODAY *', font(MONO, 10, 700, ink, { spacing: 1 })),
      text(74, 78, 'DATE', row), date(160, 78, 'DD/MM', row, '.'),
      text(77, 96, 'STEPS', row), value('steps', 160, 96, row),
      text(74, 114, 'KCAL', row), value('kcal', 160, 114, row),
      text(78, 152, 'TOTAL', font(MONO, 12, 700, ink)), time(156, 152, font(MONO, 22, 700, ink), { colon: true, gap: 0 }),
      text(120, 210, 'THANK YOU', font(MONO, 7, 500, ink, { spacing: 2 })),
    ],
  });
}

/** Hours in the dark half, minutes in the light half. */
function halves(): FaceDesign {
  const dark = '#0e0e10', light = '#f3f1ea';
  return face({
    id: 'bihalves', name: 'Halves', fill: [dark, null],
    art: `<rect x="120" width="120" height="240" fill="${light}"/>`,
    layers: [
      time(120, 120, font(ARCHIVO, 66, 800, light), { colon: false, gap: 18, minuteStyle: font(ARCHIVO, 66, 800, dark) }),
      labels('weekday', 74, 190, font(ARCHIVO, 11, 700, light, { spacing: 2 })),
      date(166, 190, 'DD', font(ARCHIVO, 12, 700, dark)),
    ],
  });
}

/** Roman numerals cut in pale stone, with blued hands. */
function forum(): FaceDesign {
  const ink = '#2b2620';
  return face({
    id: 'biforum', name: 'Forum', fill: ['#eee8da', '#e2dac8'],
    art: arc(104, 0, 359.9, 1, '#a79c86', 'butt') + arc(110, 0, 359.9, 1, '#a79c86', 'butt') + ticks(60, 104, 110, 1, '#6f6656'),
    layers: [
      ...romans(86, font(PLAYFAIR, 15, 600, ink)),
      text(120, 162, 'MMXXVI', font(PLAYFAIR, 8, 500, '#8a7f6a', { spacing: 3 })),
      hands(hand(48, 8, 7, '#1f3fbf', 'needle'), hand(72, 10, 6, '#1f3fbf', 'needle'), null, '#1f3fbf'),
    ],
  });
}

/** One hand only. Each small mark is five minutes; near enough is close enough. */
function slow(): FaceDesign {
  const ink = '#2a2926';
  const num = font(OUTFIT, 13, 500, ink);
  return face({
    id: 'bislow', name: 'Slow', fill: ['#f3f1ec', null],
    art: ticks(144, 106, 111, 1, '#9b978d', (i) => i % 3 !== 0) + ticks(48, 102, 111, 1.4, ink, (i) => i % 4 !== 0) + ticks(12, 96, 111, 2.6, ink),
    layers: [
      ...numerals(82, num),
      text(120, 164, 'FIVE MINUTES A MARK', font(OUTFIT, 6, 600, '#8d897f', { spacing: 2 })),
      hands(hand(104, 20, 5, '#d43d2a', 'needle'), hidden('#2a2926'), null, ink),
    ],
  });
}

/** A sundial: the hour falls across the stone as a shadow. */
function gnomon(): FaceDesign {
  const ink = '#3a3026';
  return face({
    id: 'bignomon', name: 'Gnomon', fill: ['#e9e2d2', '#ddd4c0'],
    art: arc(108, 0, 359.9, 1.4, '#a2957d', 'butt') + arc(70, 0, 359.9, 1, '#c2b69e', 'butt') + ticks(12, 70, 108, 1, '#c2b69e') + `<path d="M120 108L128 124H112Z" fill="${ink}"/>`,
    layers: [
      ...romans(90, font(PLAYFAIR, 13, 600, ink)),
      time(120, 158, font(PLAYFAIR, 13, 500, '#6f6351'), { colon: true, gap: 1 }),
      hands(beam(106, 64, ink), marker(108, 8, ink), null, ink),
    ],
  });
}

const MAKERS: (() => FaceDesign)[] = [
  quiet, slow, marginalia, week, prompt, sunpath, kintsugi, aperture, halves, functional,
  forum, gnomon, constellation, metro, riso, clay, pulse, stride, ruler, receipt,
  orrery, sweep, flap, hilal, blueprint, vinyl, topo, neon, dusk, compass, bauhaus,
  signal, prism, () => orbit(), dotMatrix, consoleFace, ember, blocks, bloom, aurora, grand, duo, bluedSteel,
  trail, explorer, nocturne, meridian, radar, solstice, rocket, porcelain, dress,
  () => orbit('bipeach', 'Peach', '#ffd9c7', '#f4b9a2', '#2b201c', '#33241f'), poppy, confetti, tiger, splash, triple, cream,
  () => outline('bioutlinegreen', 'Outline green', '#12301f', '#ffffff', '#2fd27a'), () => outline('bioutlineamber', 'Outline amber', '#f59a3e', '#16110a', '#16110a'),
  minutesDial, sonar, hex, asterisk, plumb, crescent, petal,
  () => seven('biseven', 'Seven', '#1d2b22', '#c8f31d', '#c9cfc4'), () => seven('bisevenclay', 'Seven clay', '#7a2f16', '#e9e2c0', '#d8b8a8'),
];

/** Fresh copies of every face that ships with the app. */
export function builtinFaces(): FaceDesign[] {
  return MAKERS.map((make) => make());
}

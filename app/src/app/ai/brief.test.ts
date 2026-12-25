import { describe, expect, it } from 'vitest';
import { HandsLayer, TextLayer, TimeLayer, ValueLayer } from '../studio/design.model';
import { BriefLayer, FaceBrief, briefToDesign } from './brief';

const style = (patch: Partial<BriefLayer['style'] & object> = {}) => ({
  family: 'Orbitron Variable', weight: 700, italic: false, size: 30, spacing: 1, color: '#ffffff', color2: null, glow: null, outline: null, ...patch,
});

const layer = (patch: Partial<BriefLayer>): BriefLayer => ({
  type: 'text', x: 120, y: 120, style: style(), text: null, arrangement: null, colon: null, minuteColor: null, dateFormat: null, align: null, hands: null, ...patch,
});

const brief = (layers: BriefLayer[], patch: Partial<FaceBrief> = {}): FaceBrief => ({
  name: 'Test face',
  background: { color: '#101820', color2: '#000000', angle: 45, ticks: 'hours', tickColor: '#44556a' },
  layers,
  ...patch,
});

describe('briefToDesign', () => {
  it('turns a brief into a design with the same layers, styles and background', () => {
    const d = briefToDesign(brief([
      layer({ type: 'time', x: 120, y: 100, style: style({ size: 60, color: '#00e5ff', glow: '#00e5ff' }), arrangement: 'stacked', colon: false, minuteColor: '#ff3366' }),
      layer({ type: 'steps', x: 200, y: 210, align: 'right' }),
      layer({ type: 'text', x: 120, y: 30, text: 'NEON' }),
    ]));

    expect(d.name).toBe('Test face');
    expect(d.background.fill).toEqual({ color: '#101820', color2: '#000000', angle: 45 });
    expect(d.background.ticks).toBe(12);
    expect(d.background.tickColor).toBe('#44556a');
    expect(d.background.image).toBeNull();
    expect(d.layers.map((l) => l.type)).toEqual(['time', 'steps', 'text']);

    const time = d.layers[0] as TimeLayer;
    expect(time.arrangement).toBe('stacked');
    expect(time.colon).toBe(false);
    expect(time.style.size).toBe(60);
    expect(time.style.family).toBe('Orbitron Variable');
    expect(time.style.fill.color).toBe('#00e5ff');
    expect(time.style.shadow).toEqual({ color: '#00e5ff', blur: 6, x: 0, y: 0 });
    expect(time.minuteStyle?.fill.color).toBe('#ff3366');
    expect((d.layers[1] as ValueLayer).align).toBe('right');
    expect((d.layers[2] as TextLayer).text).toBe('NEON');
    expect(new Set(d.layers.map((l) => l.id)).size).toBe(3);
  });

  it('pulls positions, sizes and weights back inside what the watch can show', () => {
    const d = briefToDesign(brief([
      layer({ type: 'time', x: -40, y: 900, style: style({ size: 500, weight: 1234, spacing: 99 }) }),
    ]));
    const time = d.layers[0] as TimeLayer;
    expect([time.x, time.y]).toEqual([0, 239]);
    expect(time.style.size).toBe(120);
    expect(time.style.weight).toBe(900);
    expect(time.style.spacing).toBe(20);
  });

  it('replaces colours that are not hex and fonts the app does not ship', () => {
    const d = briefToDesign(brief(
      [layer({ type: 'time', style: style({ family: 'Comic Sans', color: 'red', color2: 'blue', glow: 'nope', outline: 'x' }) })],
      { background: { color: 'black', color2: 'javascript:1', angle: 0, ticks: 'none', tickColor: '??' } },
    ));
    const time = d.layers[0] as TimeLayer;
    expect(time.style.family).toBe('Archivo Variable');
    expect(time.style.fill).toEqual({ color: '#ffffff', color2: null, angle: 0 });
    expect(time.style.shadow).toBeNull();
    expect(time.style.outline).toBeNull();
    expect(d.background.fill).toEqual({ color: '#000000', color2: null, angle: 0 });
    expect(d.background.ticks).toBe(0);
  });

  it('keeps at most four different number styles, the most the watch can hold', () => {
    const d = briefToDesign(brief([
      layer({ type: 'time', style: style({ size: 60 }), minuteColor: '#ff0000' }),
      layer({ type: 'seconds', style: style({ size: 20 }) }),
      layer({ type: 'date', style: style({ size: 18 }), dateFormat: 'DD' }),
      layer({ type: 'steps', style: style({ size: 14 }) }),
      layer({ type: 'heartRate', style: style({ size: 15 }) }),
      layer({ type: 'battery', style: style({ size: 16 }) }),
    ]));
    const styles = new Set<string>();
    for (const l of d.layers) {
      if (l.type === 'time') {
        styles.add('t' + JSON.stringify(l.style));
        styles.add('t' + JSON.stringify(l.minuteStyle ?? l.style));
      } else if (l.type === 'seconds' || l.type === 'date') {
        styles.add('t' + JSON.stringify(l.style));
      } else if (l.type === 'steps' || l.type === 'heartRate' || l.type === 'kcal' || l.type === 'battery') {
        styles.add('v' + JSON.stringify(l.style));
      }
    }
    expect(d.layers).toHaveLength(6);
    expect(styles.size).toBeLessThanOrEqual(4);
  });

  it('adds a time layer when the brief has neither digits nor hands', () => {
    const d = briefToDesign(brief([layer({ type: 'text', text: 'HELLO' })]));
    expect(d.layers.some((l) => l.type === 'time')).toBe(true);
  });

  it('keeps one of each layer that the watch can only show once', () => {
    const d = briefToDesign(brief([
      layer({ type: 'time' }), layer({ type: 'time' }), layer({ type: 'steps' }), layer({ type: 'steps' }),
      layer({ type: 'text', text: 'A' }), layer({ type: 'text', text: 'B' }),
    ]));
    expect(d.layers.map((l) => l.type)).toEqual(['time', 'steps', 'text', 'text']);
  });

  it('draws hands above everything else and uses their colours', () => {
    const d = briefToDesign(brief([
      layer({ type: 'hands', style: null, hands: { hourColor: '#111111', minuteColor: '#222222', secondColor: null, capColor: '#333333', shape: 'needle' } }),
      layer({ type: 'date', dateFormat: 'DD' }),
    ]));
    expect(d.layers.map((l) => l.type)).toEqual(['date', 'hands']);
    const hands = d.layers[1] as HandsLayer;
    expect(hands.hour.color).toBe('#111111');
    expect(hands.minute.color).toBe('#222222');
    expect(hands.hour.shape).toBe('needle');
    expect(hands.second).toBeNull();
    expect(hands.capColor).toBe('#333333');
    expect([hands.x, hands.y]).toEqual([120, 120]);
  });
});

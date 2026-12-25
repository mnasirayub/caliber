import { describe, expect, it } from 'vitest';
import { HandsLayer, TimeLayer, newDesign, newLayer, textStyle } from './design.model';
import { scaleDesign } from './scale-design';

describe('scaleDesign', () => {
  it('multiplies every position, size and effect, and leaves the original alone', () => {
    const d = newDesign();
    const time = d.layers[0] as TimeLayer;
    Object.assign(time, { x: 100, y: 80, gap: 6, stagger: 4 });
    time.style = textStyle({ size: 50, spacing: 2, shadow: { color: '#000000', blur: 3, x: 1, y: 2 }, outline: { color: '#ffffff', width: 1.5 }, plate: { color: '#111111', radius: 5, pad: 4, split: true } });
    time.minuteStyle = textStyle({ size: 20 });
    const s = scaleDesign(d, 4);
    const t = s.layers[0] as TimeLayer;
    expect([t.x, t.y, t.gap, t.stagger]).toEqual([400, 320, 24, 16]);
    expect(t.style.size).toBe(200);
    expect(t.style.spacing).toBe(8);
    expect(t.style.shadow).toEqual({ color: '#000000', blur: 12, x: 4, y: 8 });
    expect(t.style.outline).toEqual({ color: '#ffffff', width: 6 });
    expect(t.style.plate).toEqual({ color: '#111111', radius: 20, pad: 16, split: true });
    expect(t.minuteStyle?.size).toBe(80);
    expect(time.x).toBe(100);
    expect(time.style.size).toBe(50);
  });

  it('scales hands and where a background picture sits', () => {
    const d = newDesign();
    d.background.imageX = 10;
    d.background.imageY = -5;
    d.layers = [newLayer('hands')];
    const h = scaleDesign(d, 2).layers[0] as HandsLayer;
    const o = d.layers[0] as HandsLayer;
    expect([h.x, h.y]).toEqual([240, 240]);
    expect([h.hour.length, h.hour.tail, h.hour.width]).toEqual([o.hour.length * 2, o.hour.tail * 2, o.hour.width * 2]);
    expect(h.second?.length).toBe(o.second!.length * 2);
    expect([scaleDesign(d, 2).background.imageX, scaleDesign(d, 2).background.imageY]).toEqual([20, -10]);
  });

  it('scales a style once even when several layers share it', () => {
    const d = newDesign();
    const shared = textStyle({ size: 10 });
    d.layers = [{ ...newLayer('text'), style: shared }, { ...newLayer('text'), style: shared }, { ...newLayer('text'), style: shared }] as typeof d.layers;
    const s = scaleDesign(d, 2);
    expect(s.layers.map((l) => (l as TimeLayer).style.size)).toEqual([20, 20, 20]);
    expect(shared.size).toBe(10);
  });

  it('returns an equal copy at scale 1', () => {
    const d = newDesign();
    expect(scaleDesign(d, 1)).toEqual(d);
    expect(scaleDesign(d, 1)).not.toBe(d);
  });
});

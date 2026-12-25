import { describe, expect, it } from 'vitest';
import { FaceDesign, HandsLayer, Layer, LayerType, TextLayer, TimeLayer, ValueLayer, newDesign, newLayer, solid, textStyle } from './design.model';
import { applyTheme } from './theme';

/** A face with the given layers and background colour. */
function faceWith(layers: Layer[], background = '#000000'): FaceDesign {
  const d = newDesign();
  d.background.fill = solid(background);
  d.layers = layers;
  return d;
}
const styled = <T extends Layer>(type: LayerType, patch: Parameters<typeof textStyle>[0]): T => ({ ...newLayer(type), style: textStyle(patch) }) as T;
/** Adds a layer the way the Studio does. */
function add<T extends Layer>(design: FaceDesign, type: LayerType): T {
  const layer = newLayer(type);
  applyTheme(design, layer);
  return layer as T;
}

describe('applyTheme', () => {
  it('gives a new counter the exact look of a counter already on the face', () => {
    const kcal = styled<ValueLayer>('kcal', { family: 'Oswald Variable', size: 15, weight: 500, fill: solid('#ff8a3d'), spacing: 1 });
    const steps = add<ValueLayer>(faceWith([newLayer('time'), kcal]), 'steps');
    expect(steps.style).toEqual(kcal.style);
    expect(steps.style).not.toBe(kcal.style);
  });

  it('takes the font and colour of the time, but not its size, when the time is all there is', () => {
    const time = styled<TimeLayer>('time', { family: 'Playfair Display Variable', size: 50, weight: 600, fill: { color: '#f6e2a0', color2: '#b78a2e', angle: 0 } });
    const text = add<TextLayer>(faceWith([time]), 'text');
    expect(text.style.family).toBe('Playfair Display Variable');
    expect(text.style.fill).toEqual({ color: '#f6e2a0', color2: '#b78a2e', angle: 0 });
    expect(text.style.size).toBe(14);
    expect(text.style.spacing).toBe(4);
  });

  it('prefers a layer of the same kind over any other', () => {
    const time = styled<TimeLayer>('time', { family: 'Archivo Variable', size: 70, fill: solid('#ffffff') });
    const date = styled('date', { family: 'JetBrains Mono Variable', size: 11, fill: solid('#7ee787') });
    const steps = styled<ValueLayer>('steps', { family: 'Oswald Variable', size: 13, fill: solid('#79c0ff') });
    const battery = add<ValueLayer>(faceWith([time, date, steps]), 'battery');
    expect(battery.style.family).toBe('Oswald Variable');
    expect(battery.style.fill.color).toBe('#79c0ff');
  });

  it('matches the small type next to it when no layer of its own kind exists', () => {
    const time = styled<TimeLayer>('time', { family: 'Archivo Variable', size: 70, fill: solid('#ffffff') });
    const date = styled('date', { family: 'JetBrains Mono Variable', size: 11, weight: 500, fill: solid('#7ee787') });
    const weekday = add<Layer & { style: ReturnType<typeof textStyle> }>(faceWith([time, date]), 'weekday');
    expect(weekday.style.family).toBe('JetBrains Mono Variable');
    expect(weekday.style.size).toBe(11);
    expect(weekday.style.fill.color).toBe('#7ee787');
  });

  it('carries shadow, outline and custom numerals with the look', () => {
    const time = styled<TimeLayer>('time', {
      family: 'Noto Nastaliq Urdu', size: 46, fill: solid('#ffffff'), digits: '۰۱۲۳۴۵۶۷۸۹',
      shadow: { color: '#ff2bd6', blur: 9, x: 0, y: 0 }, outline: { color: '#000000', width: 1 },
    });
    const steps = add<ValueLayer>(faceWith([time]), 'steps');
    expect(steps.style.digits).toBe('۰۱۲۳۴۵۶۷۸۹');
    expect(steps.style.shadow).toEqual({ color: '#ff2bd6', blur: 9, x: 0, y: 0 });
    expect(steps.style.outline).toEqual({ color: '#000000', width: 1 });
  });

  it('does not copy the tile behind split-flap digits onto a different kind of layer', () => {
    const time = styled<TimeLayer>('time', { size: 58, plate: { color: '#1c1c1f', radius: 5, pad: 5, split: true } });
    expect(add<TextLayer>(faceWith([time]), 'text').style.plate).toBeUndefined();
  });

  it('uses dark type on a light dial and light type on a dark dial when the face has no type yet', () => {
    expect(add<TextLayer>(faceWith([], '#f3f1ec'), 'text').style.fill.color).toBe('#16161a');
    expect(add<TextLayer>(faceWith([], '#0b0d10'), 'text').style.fill.color).toBe('#ffffff');
  });

  it('colours new hands from the face: the type colour for hours and minutes, the accent for seconds', () => {
    const time = styled<TimeLayer>('time', { fill: solid('#f2f2ee') });
    const steps = styled<ValueLayer>('steps', { fill: solid('#ff7a1a') });
    const hands = add<HandsLayer>(faceWith([time, steps]), 'hands');
    expect(hands.hour.color).toBe('#f2f2ee');
    expect(hands.minute.color).toBe('#f2f2ee');
    expect(hands.second?.color).toBe('#ff7a1a');
    expect(hands.capColor).toBe('#ff7a1a');
  });

  it('gives hands on a light dial a dark colour when nothing else is on the face', () => {
    const hands = add<HandsLayer>(faceWith([], '#eee8da'), 'hands');
    expect(hands.hour.color).toBe('#16161a');
    expect(hands.minute.color).toBe('#16161a');
  });

  it('gives a new time the font and colour of the face, at its own size', () => {
    const date = styled('date', { family: 'Outfit Variable', size: 12, weight: 500, fill: solid('#8f9bd6') });
    const time = add<TimeLayer>(faceWith([date]), 'time');
    expect(time.style.family).toBe('Outfit Variable');
    expect(time.style.fill.color).toBe('#8f9bd6');
    expect(time.style.size).toBe(64);
  });

  it('ignores hidden layers when a visible one can set the look', () => {
    const hidden = { ...styled<ValueLayer>('kcal', { family: 'Oswald Variable', fill: solid('#ff0000') }), visible: false };
    const shown = styled<ValueLayer>('battery', { family: 'Outfit Variable', fill: solid('#00ff00') });
    expect(add<ValueLayer>(faceWith([hidden, shown]), 'steps').style.family).toBe('Outfit Variable');
  });
});

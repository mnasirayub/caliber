import { describe, expect, it } from 'vitest';
import { Layer, LayerType, newDesign, newLayer } from './design.model';
import { layerBox, placeLayer } from './placement';

const overlaps = (a: Layer, b: Layer): boolean => {
  const p = layerBox(a), q = layerBox(b);
  return p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom;
};

/** Adds layers the way the Studio does. */
function addAll(types: LayerType[]): Layer[] {
  const layers = newDesign().layers;
  for (const type of types) {
    const layer = newLayer(type);
    Object.assign(layer, placeLayer(layers, layer));
    layers.push(layer);
  }
  return layers;
}

describe('placeLayer', () => {
  it('leaves a new layer at its usual place when nothing is there', () => {
    const [, steps] = addAll(['steps']);
    expect([steps.x, steps.y]).toEqual([120, 190]);
  });

  it('moves the second of two layers that share a usual place', () => {
    const [, steps, battery] = addAll(['steps', 'battery']);
    expect([steps.x, steps.y]).toEqual([120, 190]);
    expect(overlaps(steps, battery)).toBe(false);
  });

  it('keeps every text layer clear of the others when one of each is added', () => {
    const layers = addAll(['battery', 'steps', 'monthName', 'weekday', 'date', 'heartRate', 'kcal', 'seconds']);
    for (let i = 0; i < layers.length; i++) {
      for (let j = i + 1; j < layers.length; j++) {
        expect(overlaps(layers[i], layers[j]), `${layers[i].type} over ${layers[j].type}`).toBe(false);
      }
    }
  });

  it('keeps every new layer fully on the screen', () => {
    for (const layer of addAll(['battery', 'steps', 'monthName', 'weekday', 'date', 'heartRate', 'kcal', 'seconds', 'text'])) {
      const b = layerBox(layer);
      expect(b.left, layer.type).toBeGreaterThanOrEqual(0);
      expect(b.top, layer.type).toBeGreaterThanOrEqual(0);
      expect(b.right, layer.type).toBeLessThanOrEqual(240);
      expect(b.bottom, layer.type).toBeLessThanOrEqual(240);
    }
  });

  it('keeps hands on the centre of the dial', () => {
    const layers = addAll(['steps', 'hands']);
    const hands = layers[2];
    expect([hands.x, hands.y]).toEqual([120, 120]);
  });

  it('ignores hands when looking for room: they sweep over everything anyway', () => {
    const [, , steps] = addAll(['hands', 'steps']);
    expect([steps.x, steps.y]).toEqual([120, 190]);
  });

  it('still gives a place on the screen when the face is full', () => {
    const types: LayerType[] = Array.from({ length: 30 }, () => 'text');
    for (const layer of addAll(types)) {
      expect(layer.x).toBeGreaterThanOrEqual(0);
      expect(layer.x).toBeLessThanOrEqual(239);
      expect(layer.y).toBeGreaterThanOrEqual(0);
      expect(layer.y).toBeLessThanOrEqual(239);
    }
  });
});

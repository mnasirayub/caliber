import { describe, expect, it } from 'vitest';
import { forgetWatch, recallWatch, rememberWatch } from './remembered';

/** A stand-in for localStorage. */
function store(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
}

describe('the remembered watch', () => {
  it('is nothing until a watch has been connected', () => {
    expect(recallWatch(store())).toBeNull();
  });

  it('comes back with its id and name after it is remembered', () => {
    const s = store();
    rememberWatch(s, { id: 'AA:BB:CC:DD:EE:FF', name: 'LUNA PRO' });
    expect(recallWatch(s)).toEqual({ id: 'AA:BB:CC:DD:EE:FF', name: 'LUNA PRO' });
  });

  it('is gone after it is forgotten', () => {
    const s = store();
    rememberWatch(s, { id: 'AA:BB', name: 'Watch' });
    forgetWatch(s);
    expect(recallWatch(s)).toBeNull();
  });

  it('ignores a saved value that is not a watch', () => {
    expect(recallWatch(store({ 'my-watch.device.v1': 'not json' }))).toBeNull();
    expect(recallWatch(store({ 'my-watch.device.v1': '{"name":"no id"}' }))).toBeNull();
    expect(recallWatch(store({ 'my-watch.device.v1': '{"id":7,"name":"x"}' }))).toBeNull();
  });
});

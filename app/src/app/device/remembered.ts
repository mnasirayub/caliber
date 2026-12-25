/** The watch this phone last connected to, kept so the app can go back to it without asking. */
export interface RememberedWatch {
  id: string;
  name: string;
}
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const KEY = 'my-watch.device.v1';

export function recallWatch(store: Store): RememberedWatch | null {
  try {
    const saved = JSON.parse(store.getItem(KEY) ?? 'null');
    return saved && typeof saved.id === 'string' && saved.id ? { id: saved.id, name: typeof saved.name === 'string' ? saved.name : 'Watch' } : null;
  } catch {
    return null;
  }
}

export function rememberWatch(store: Store, watch: RememberedWatch): void {
  try {
    store.setItem(KEY, JSON.stringify({ id: watch.id, name: watch.name }));
  } catch {
    // storage unavailable: the watch simply has to be picked again next time
  }
}

export function forgetWatch(store: Store): void {
  try {
    store.removeItem(KEY);
  } catch {
    // nothing to forget
  }
}

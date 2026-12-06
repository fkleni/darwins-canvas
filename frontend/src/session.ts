const KEY = "darwins-canvas.session-id";
const VALID = /^[A-Za-z0-9_-]{8,64}$/; // the same rule the backend enforces

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** The player's anonymous id: created once, then kept in the browser. */
export function getSessionId(
  store: KeyValueStore = window.localStorage,
  makeId: () => string = () => crypto.randomUUID(),
): string {
  try {
    const saved = store.getItem(KEY);
    if (saved !== null && VALID.test(saved)) return saved;
  } catch {
    // Storage can be blocked (private mode): we simply cannot remember the id.
  }
  const id = makeId();
  try {
    store.setItem(KEY, id);
  } catch {
    // Same: carry on with an id that lives only until the page closes.
  }
  return id;
}
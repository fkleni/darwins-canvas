import { describe, expect, it } from "vitest";
import { getSessionId, type KeyValueStore } from "./session";

function memoryStore(initial: Record<string, string> = {}) {
  const data = { ...initial };
  const store: KeyValueStore = {
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
  return { store, data };
}

const KEY = "darwins-canvas.session-id";

describe("getSessionId", () => {
  it("creates an id and remembers it", () => {
    const { store, data } = memoryStore();
    const id = getSessionId(store, () => "generated-id-123");
    expect(id).toBe("generated-id-123");
    expect(data[KEY]).toBe("generated-id-123");
  });

  it("returns the same id on the next visit", () => {
    const { store } = memoryStore();
    const first = getSessionId(store, () => "first-id-12345");
    const second = getSessionId(store, () => "second-id-12345");
    expect(second).toBe(first);
  });

  it("replaces a stored id the backend would refuse", () => {
    const { store } = memoryStore({ [KEY]: "bad id!" });
    expect(getSessionId(store, () => "fresh-id-12345")).toBe("fresh-id-12345");
  });

  it("makes ids that satisfy the backend's rule", () => {
    const { store } = memoryStore();
    expect(getSessionId(store)).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
  });

  it("still returns an id when the storage is blocked", () => {
    const blocked: KeyValueStore = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(getSessionId(blocked, () => "volatile-id-123")).toBe("volatile-id-123");
  });
});
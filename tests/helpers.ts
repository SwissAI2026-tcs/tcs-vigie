import { vi } from 'vitest';

// In-memory localStorage stub for node-environment tests. Returns the backing
// Map so tests can inspect/seed raw values.
export function installMemoryStorage(): Map<string, string> {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => (store.has(key) ? store.get(key) ?? null : null),
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
    key: (index: number) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
  });
  return store;
}

interface FakeRequest {
  result: unknown;
  error: unknown;
  onsuccess: (() => void) | null;
  onerror: (() => void) | null;
}

// Minimal async IDBRequest stand-in: resolves on a microtask so callers can
// attach onsuccess/onerror synchronously after the call, like real IndexedDB.
function fakeRequest(compute: () => unknown): FakeRequest {
  const req: FakeRequest = {
    result: undefined,
    error: undefined,
    onsuccess: null,
    onerror: null,
  };
  queueMicrotask(() => {
    try {
      req.result = compute();
      req.onsuccess?.();
    } catch (error) {
      req.error = error;
      req.onerror?.();
    }
  });
  return req;
}

// Minimal in-memory IndexedDB covering the subset outbox.ts uses:
// open → onupgradeneeded/onsuccess, transaction().objectStore().
// add/getAll/clear/delete. Single object store, numeric auto-increment keys.
export function installMemoryIndexedDB(): void {
  const rows = new Map<number, Record<string, unknown>>();
  let nextId = 1;

  const objectStore = {
    add: (value: Record<string, unknown>) =>
      fakeRequest(() => {
        const id = nextId;
        nextId += 1;
        const stored = { ...value, id };
        rows.set(id, stored);
        return id;
      }),
    getAll: () =>
      fakeRequest(() => [...rows.values()].map((row) => ({ ...row }))),
    clear: () =>
      fakeRequest(() => {
        rows.clear();
        return undefined;
      }),
    delete: (key: IDBValidKey) =>
      fakeRequest(() => {
        rows.delete(key as number);
        return undefined;
      }),
  };

  const db = {
    objectStoreNames: { contains: () => true },
    createObjectStore: () => ({}),
    transaction: () => ({ objectStore: () => objectStore }),
  };

  vi.stubGlobal('indexedDB', {
    open: () => {
      const req: FakeRequest & { onupgradeneeded: (() => void) | null } = {
        result: db,
        error: undefined,
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
      };
      queueMicrotask(() => {
        try {
          req.onupgradeneeded?.();
          req.onsuccess?.();
        } catch (error) {
          req.error = error;
          req.onerror?.();
        }
      });
      return req;
    },
  });
}

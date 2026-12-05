import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installMemoryStorage } from './helpers';

const KEY = 'vigie:consent:v1';

// consent.ts keeps module-level state initialised from localStorage at import
// time, so each test re-imports it fresh against a clean store.
async function freshConsent() {
  vi.resetModules();
  return await import('../src/lib/consent');
}

function todayLocal(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

describe('consent', () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = installMemoryStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('starts undecided (null) when nothing is stored', async () => {
    const { getConsent, getConsentRecord } = await freshConsent();
    expect(getConsent()).toBeNull();
    expect(getConsentRecord()).toBeNull();
  });

  it('migrates the legacy "1" value to a yes record stamped today', async () => {
    store.set(KEY, '1');
    const { getConsent, getConsentRecord } = await freshConsent();
    expect(getConsent()).toBe(true);
    expect(getConsentRecord()).toEqual({ choice: 'yes', decidedAt: todayLocal() });
  });

  it('migrates the legacy "0" value to a no record stamped today', async () => {
    store.set(KEY, '0');
    const { getConsent, getConsentRecord } = await freshConsent();
    expect(getConsent()).toBe(false);
    expect(getConsentRecord()).toEqual({ choice: 'no', decidedAt: todayLocal() });
  });

  it('treats malformed records as undecided', async () => {
    for (const raw of ['{not json', '2', '"yes"', JSON.stringify({ choice: 'maybe', decidedAt: '2026-01-01' }), JSON.stringify({ choice: 'yes' }), JSON.stringify({ choice: 'yes', decidedAt: 42 })]) {
      store.set(KEY, raw);
      const { getConsent, getConsentRecord } = await freshConsent();
      expect(getConsent(), raw).toBeNull();
      expect(getConsentRecord(), raw).toBeNull();
    }
  });

  it('accepts a valid record and ignores extra keys on write', async () => {
    store.set(KEY, JSON.stringify({ choice: 'no', decidedAt: '2026-12-05', extra: true }));
    const { getConsent, getConsentRecord, setConsent } = await freshConsent();
    expect(getConsent()).toBe(false);
    // parse() validates the shape but keeps extra keys until the next write.
    expect(getConsentRecord()?.choice).toBe('no');
    expect(getConsentRecord()?.decidedAt).toBe('2026-12-05');

    setConsent(true);
    const stored = JSON.parse(store.get(KEY) ?? '{}') as Record<string, unknown>;
    expect(Object.keys(stored).sort()).toEqual(['choice', 'decidedAt']);
    expect(stored.choice).toBe('yes');
  });

  it('preserves decidedAt when re-selecting the same choice', async () => {
    store.set(KEY, JSON.stringify({ choice: 'yes', decidedAt: '2020-01-01' }));
    const { getConsentRecord, setConsent } = await freshConsent();
    expect(getConsentRecord()?.decidedAt).toBe('2020-01-01');

    setConsent(true);
    expect(getConsentRecord()).toEqual({ choice: 'yes', decidedAt: '2020-01-01' });

    setConsent(false);
    expect(getConsentRecord()).toEqual({ choice: 'no', decidedAt: todayLocal() });

    setConsent(true);
    expect(getConsentRecord()).toEqual({ choice: 'yes', decidedAt: todayLocal() });
  });

  it('setConsent(null) clears the record and removes the storage key', async () => {
    const { getConsent, getConsentRecord, setConsent } = await freshConsent();
    setConsent(true);
    expect(getConsent()).toBe(true);
    setConsent(null);
    expect(getConsent()).toBeNull();
    expect(getConsentRecord()).toBeNull();
    expect(store.has(KEY)).toBe(false);
  });

  it('fails safely when localStorage throws', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    });
    const { getConsent, setConsent } = await freshConsent();
    expect(getConsent()).toBeNull();
    expect(() => setConsent(true)).not.toThrow();
    expect(getConsent()).toBe(true); // session-scoped consent still applies
  });
});

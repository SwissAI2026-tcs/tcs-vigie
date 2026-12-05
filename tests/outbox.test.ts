import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installMemoryIndexedDB } from './helpers';
import {
  clearOutbox,
  flushOutbox,
  getQueuedCount,
  getQueuedReports,
  queueReport,
  type OutboxReport,
} from '../src/lib/outbox';

function report(overrides: Partial<OutboxReport> = {}): OutboxReport {
  return {
    kind: 'url',
    rootDomain: 'example.com',
    region: 'zurich',
    risk: 'low',
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

describe('outbox (IndexedDB-backed)', () => {
  beforeEach(() => {
    installMemoryIndexedDB();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('queues reports and returns them with auto-increment ids', async () => {
    await queueReport(report({ kind: 'qr_bill', iban: 'CH6300000000000000001' }));
    await queueReport(report({ kind: 'sms', rootDomain: null }));

    const queued = await getQueuedReports();
    expect(queued).toHaveLength(2);
    expect(queued[0].kind).toBe('qr_bill');
    expect(queued[1].kind).toBe('sms');
    expect(typeof queued[0].id).toBe('number');
    expect(await getQueuedCount()).toBe(2);
  });

  it('clearOutbox empties the queue and notifies listeners', async () => {
    await queueReport(report());
    await queueReport(report());
    expect(await getQueuedCount()).toBe(2);

    const dispatch = vi.fn();
    vi.stubGlobal('window', { dispatchEvent: dispatch });
    await clearOutbox();

    expect(await getQueuedCount()).toBe(0);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch.mock.calls[0][0]).toBeInstanceOf(Event);
    expect((dispatch.mock.calls[0][0] as Event).type).toBe('vigie:outbox-changed');
  });

  it('flushOutbox syncs fresh reports and deletes them', async () => {
    await queueReport(report());
    await queueReport(report());

    const submitted: OutboxReport[] = [];
    const synced = await flushOutbox(async (r) => {
      submitted.push(r);
      return true;
    });

    expect(synced).toBe(2);
    expect(submitted).toHaveLength(2);
    expect(await getQueuedCount()).toBe(0);
  });

  it('flushOutbox keeps reports whose submit fails', async () => {
    await queueReport(report());

    const synced = await flushOutbox(async () => false);
    expect(synced).toBe(0);
    expect(await getQueuedCount()).toBe(1);
  });

  it('flushOutbox drops reports older than the 30-day retention without submitting', async () => {
    const expired = new Date(Date.now() - 31 * 24 * 3600 * 1000).toISOString();
    await queueReport(report({ createdAt: expired }));
    await queueReport(report());

    const submitted: OutboxReport[] = [];
    const synced = await flushOutbox(async (r) => {
      submitted.push(r);
      return true;
    });

    expect(synced).toBe(1);
    expect(submitted).toHaveLength(1);
    expect(submitted[0].createdAt).not.toBe(expired);
    expect(await getQueuedCount()).toBe(0);
  });

  it('flushOutbox on an empty queue returns 0', async () => {
    expect(await flushOutbox(async () => true)).toBe(0);
  });
});

describe('outbox without IndexedDB (node / storage blocked)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('every operation degrades gracefully', async () => {
    // No indexedDB global at all — openDb rejects and withStore swallows it.
    await expect(queueReport(report())).resolves.toBeUndefined();
    await expect(getQueuedReports()).resolves.toEqual([]);
    await expect(getQueuedCount()).resolves.toBe(0);
    await expect(clearOutbox()).resolves.toBeUndefined();
    await expect(flushOutbox(async () => true)).resolves.toBe(0);
  });
});

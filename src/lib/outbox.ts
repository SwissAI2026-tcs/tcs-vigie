// FR-1: IndexedDB outbox — reports created offline are queued locally and
// synced automatically when connectivity returns. Raw PII is stripped before
// queuing (the caller passes only pseudonymized fields).
export interface OutboxReport {
  kind: 'qr_bill' | 'parking_url' | 'url' | 'sms' | 'voice' | 'text';
  iban?: string;
  creditorName?: string;
  rootDomain?: string | null;
  region: string | null;
  risk: string | null;
  extractedText?: string | null;
  lat?: number | null;
  lon?: number | null;
  createdAt: string;
}

const DB_NAME = 'tcs-vigie-outbox';
const STORE = 'reports';
const RETENTION_MS = 30 * 24 * 3600 * 1000; // PRD §5: short retention, 30 days

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) {
        req.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      req.onsuccess = () => resolve(req.result as T);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

interface StoredReport extends OutboxReport {
  id?: IDBValidKey;
}

export async function queueReport(report: OutboxReport): Promise<void> {
  await withStore('readwrite', (store) => store.add(report));
}

export async function getQueuedReports(): Promise<StoredReport[]> {
  const all = await withStore<StoredReport[]>('readonly', (store) => store.getAll());
  return all || [];
}

export async function getQueuedCount(): Promise<number> {
  return (await getQueuedReports()).length;
}

// Deletes every queued report — invoked when consent is revoked so no
// pseudonymised data stays queued on the device. Notifies listeners (e.g. the
// pending-reports counter on the scan screen) via a window event.
export async function clearOutbox(): Promise<void> {
  await withStore('readwrite', (store) => store.clear());
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('vigie:outbox-changed'));
  }
}

// Syncs queued reports: submits each, deletes rows that synced or exceeded the
// 30-day retention. Returns how many were successfully synced.
export async function flushOutbox(submit: (r: OutboxReport) => Promise<boolean>): Promise<number> {
  const reports = await getQueuedReports();
  if (!reports.length) return 0;
  let synced = 0;
  for (const r of reports) {
    const expired = Date.now() - new Date(r.createdAt).getTime() > RETENTION_MS;
    if (expired) {
      if (r.id !== undefined) await withStore('readwrite', (store) => store.delete(r.id!));
      continue;
    }
    if (await submit(r)) {
      synced += 1;
      if (r.id !== undefined) await withStore('readwrite', (store) => store.delete(r.id!));
    }
  }
  return synced;
}

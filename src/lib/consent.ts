import { useSyncExternalStore } from 'react';
import { clearOutbox } from './outbox';

// Opt-in consent for pseudonymised data sharing (collective radar reports,
// radar-hit lookups, scan telemetry). null = undecided, which behaves as
// opted-out: nothing leaves the device until the user explicitly allows it.
// Revocable at any time (Info tab or the scan screen status row).
// Stored as { choice, decidedAt } so the UI can show when the decision was made.
const KEY = 'vigie:consent:v1';

export interface ConsentRecord {
  choice: 'yes' | 'no';
  decidedAt: string; // 'YYYY-MM-DD' in local time
}

function todayLocal(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Accepts the current JSON record and migrates the legacy '1'/'0' values,
// preserving the prior decision and stamping today's date.
function parse(raw: string | null): ConsentRecord | null {
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw) as ConsentRecord;
    if (obj && (obj.choice === 'yes' || obj.choice === 'no') && typeof obj.decidedAt === 'string') {
      return obj;
    }
  } catch {
    // Legacy '1'/'0' format — fall through.
  }
  if (raw === '1') return { choice: 'yes', decidedAt: todayLocal() };
  if (raw === '0') return { choice: 'no', decidedAt: todayLocal() };
  return null;
}

let current: ConsentRecord | null = (() => {
  try {
    return parse(localStorage.getItem(KEY));
  } catch {
    return null;
  }
})();

const listeners = new Set<() => void>();

export function getConsentRecord(): ConsentRecord | null {
  return current;
}

export function getConsent(): boolean | null {
  return current ? current.choice === 'yes' : null;
}

export function setConsent(value: boolean | null): void {
  const prev = current;
  if (value === null) {
    current = null;
  } else {
    const choice = value ? 'yes' : 'no';
    // Re-selecting the same choice keeps the original decision date.
    current = prev && prev.choice === choice ? prev : { choice, decidedAt: todayLocal() };
  }
  try {
    if (current === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Storage blocked — consent still applies for this session.
  }
  // Opting out purges any reports still waiting in the offline outbox so no
  // pseudonymised data lingers on the device after consent is revoked.
  if (value === false) void clearOutbox();
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useConsentRecord(): ConsentRecord | null {
  return useSyncExternalStore(subscribe, () => current);
}

export function useConsent(): boolean | null {
  return useSyncExternalStore(subscribe, () => (current ? current.choice === 'yes' : null));
}

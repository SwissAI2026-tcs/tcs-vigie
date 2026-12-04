import { useSyncExternalStore } from 'react';

// Opt-in consent for pseudonymised data sharing (collective radar reports,
// radar-hit lookups, scan telemetry). null = undecided, which behaves as
// opted-out: nothing leaves the device until the user explicitly allows it.
// Revocable at any time (Info tab or the scan screen status row).
const KEY = 'vigie:consent:v1';

let current: boolean | null = (() => {
  try {
    const raw = localStorage.getItem(KEY);
    return raw === '1' ? true : raw === '0' ? false : null;
  } catch {
    return null;
  }
})();

const listeners = new Set<() => void>();

export function getConsent(): boolean | null {
  return current;
}

export function setConsent(value: boolean | null): void {
  current = value;
  try {
    if (value === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, value ? '1' : '0');
  } catch {
    // Storage blocked — consent still applies for this session.
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useConsent(): boolean | null {
  return useSyncExternalStore(subscribe, () => current);
}

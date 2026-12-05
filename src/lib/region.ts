import { useSyncExternalStore } from 'react';
import { REGIONS } from './privacy';

// Persistent default canton for QR-bill / message scam reports.
// Parking QR checks deliberately ignore this and resolve from live GPS.
const KEY = 'vigie:default-region:v1';

const VALID_REGION_IDS = new Set<string>(REGIONS.map((r) => r.id));

const COVERED_CENTROIDS: Record<string, [number, number]> = {
  geneve: [6.15, 46.2],
  vaud: [6.65, 46.6],
  valais: [7.5, 46.3],
  berne: [7.65, 46.85],
  fribourg: [7.15, 46.75],
  neuchatel: [6.8, 47.05],
  ticino: [8.8, 46.3],
  zurich: [8.65, 47.4],
};

function sanitizeRegion(value: string | null | undefined): string {
  return value && VALID_REGION_IDS.has(value) ? value : '';
}

let current: string = (() => {
  try {
    return sanitizeRegion(localStorage.getItem(KEY));
  } catch {
    return '';
  }
})();

const listeners = new Set<() => void>();

export function getDefaultRegion(): string {
  return current;
}

export function setDefaultRegion(value: string): void {
  const next = sanitizeRegion(value);
  current = next;
  try {
    if (next) localStorage.setItem(KEY, next);
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked — preference still applies for this session.
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useDefaultRegion(): string {
  return useSyncExternalStore(subscribe, () => current);
}

export function nearestCoveredRegion(lat: number, lon: number): string {
  let best: string = REGIONS[0].id;
  let bestD = Infinity;
  for (const r of REGIONS) {
    const centroid = COVERED_CENTROIDS[r.id];
    if (!centroid) continue;
    const [clon, clat] = centroid;
    const d = (lat - clat) ** 2 + (lon - clon) ** 2;
    if (d < bestD) {
      bestD = d;
      best = r.id;
    }
  }
  return best;
}

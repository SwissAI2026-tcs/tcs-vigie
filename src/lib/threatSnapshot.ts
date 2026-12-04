// FR-1: offline threat/allowlist snapshot. When online, active provider alerts
// are fetched and mirrored into localStorage; when offline, the last snapshot
// is served so Line 1 checks still surface collective/admin signals.
export interface SnapshotAlert {
  id: string;
  provider_name: string;
  match_type: 'domain' | 'iid';
  match_value: string;
  region: string | null;
  severity: 'info' | 'warning' | 'high';
  reason: string;
  expires_at: string;
  active: boolean;
}

const KEY = 'tcs-vigie-threat-snapshot-v1';

export function saveSnapshot(alerts: SnapshotAlert[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ alerts, savedAt: Date.now() }));
  } catch {
    // storage full/unavailable — offline snapshot is best-effort
  }
}

export function loadSnapshot(): { alerts: SnapshotAlert[]; savedAt: number | null } {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { alerts: [], savedAt: null };
    const parsed = JSON.parse(raw) as { alerts: SnapshotAlert[]; savedAt: number };
    // Snapshot older than 7 days is stale but still served (better than nothing).
    return { alerts: parsed.alerts || [], savedAt: parsed.savedAt ?? null };
  } catch {
    return { alerts: [], savedAt: null };
  }
}

// Returns active alerts: live when online, last cached snapshot when offline.
export async function getActiveAlerts(): Promise<SnapshotAlert[]> {
  if (navigator.onLine) {
    try {
      const { fetchActiveProviderAlerts } = await import('./radar');
      const live = await fetchActiveProviderAlerts();
      if (live.length >= 0) {
        saveSnapshot(live as SnapshotAlert[]);
        return live as SnapshotAlert[];
      }
    } catch {
      // fall through to snapshot
    }
  }
  const now = new Date().toISOString();
  return loadSnapshot().alerts.filter((a) => a.active && a.expires_at > now);
}

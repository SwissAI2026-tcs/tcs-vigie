// FR-1: offline threat/allowlist snapshot. When online, active provider alerts
// are fetched and mirrored into localStorage; when offline, the last snapshot
// is served so Line 1 checks still surface collective/admin signals.
//
// Issue #7: snapshots can now be stored as a signed envelope
// { payload, signature, savedAt } produced by the vigie-feed edge function
// (ECDSA P-256 / SHA-256 over the JSON payload — see feedCrypto.ts).
//
// Verification policy:
//   - Signed snapshot + valid VITE_FEED_PUBLIC_KEY → verified on every load;
//     a signature that fails verification discards the snapshot (fail-closed).
//   - Signed snapshot + NO public key configured → cannot be authenticated →
//     discarded on load (never fall back to a dev/test key).
//   - Unsigned legacy snapshot ({ alerts, savedAt }) → accepted as before,
//     so existing users' localStorage keeps working until the signed feed
//     endpoint is deployed and VITE_FEED_PUBLIC_KEY is set.
import {
  feedPublicKey,
  feedPublicKeyConfigured,
  isFeedNewerOrEqual,
  verifyFeedEnvelope,
  type FeedEnvelope,
  type ThreatFeedPayload,
} from './feedCrypto';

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

interface StoredSigned {
  payload: string;
  signature: string;
  savedAt: number;
}

interface StoredLegacy {
  alerts: SnapshotAlert[];
  savedAt: number;
}

type StoredSnapshot = StoredSigned | StoredLegacy;

function isSignedEnvelope(value: unknown): value is StoredSigned {
  if (!value || typeof value !== 'object') return false;
  const s = value as Partial<StoredSigned>;
  return (
    typeof s.payload === 'string' &&
    typeof s.signature === 'string' &&
    !!s.payload &&
    !!s.signature
  );
}

function readStored(): StoredSnapshot | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSnapshot;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

function clearStored(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // storage unavailable — nothing to clear
  }
}

/** Decode (without verifying) the generatedAt of a stored signed snapshot. */
function storedGeneratedAt(): { generatedAt: string } | null {
  const stored = readStored();
  if (!stored || !isSignedEnvelope(stored)) return null;
  try {
    const bytes = Uint8Array.from(atob(stored.payload), (c) => c.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Partial<ThreatFeedPayload>;
    if (typeof parsed.generatedAt === 'string' && Number.isFinite(Date.parse(parsed.generatedAt))) {
      return { generatedAt: parsed.generatedAt };
    }
  } catch {
    // fall through
  }
  return null;
}

/**
 * Legacy unsigned write path — used by the direct provider_alerts fetch in
 * getActiveAlerts until the signed vigie-feed endpoint is deployed.
 */
export function saveSnapshot(alerts: SnapshotAlert[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ alerts, savedAt: Date.now() }));
  } catch {
    // storage full/unavailable — offline snapshot is best-effort
  }
}

/**
 * Verify + store a signed feed envelope. Returns true when the envelope was
 * accepted. Older feeds never overwrite a newer stored snapshot
 * (isFeedNewerOrEqual rollback protection on the signed generatedAt).
 */
export async function saveSnapshotEnvelope(envelope: FeedEnvelope): Promise<ThreatFeedPayload | null> {
  const key = feedPublicKey();
  if (!key) return null; // no key configured → signed feeds are not usable yet
  let incoming: ThreatFeedPayload;
  try {
    incoming = await verifyFeedEnvelope(envelope, key);
  } catch {
    return null;
  }
  if (!isFeedNewerOrEqual(incoming, storedGeneratedAt())) return null;
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ payload: envelope.payload, signature: envelope.signature, savedAt: Date.now() }),
    );
  } catch {
    // storage full/unavailable — the payload is still returned for this session
  }
  return incoming;
}

export interface LoadedSnapshot {
  alerts: SnapshotAlert[];
  /** Epoch ms — for signed snapshots this is the signed generatedAt. */
  savedAt: number | null;
}

/**
 * Load the stored snapshot. Signed envelopes are re-verified on every load:
 * verification failure (or a missing public key) discards the snapshot.
 */
export async function loadSnapshot(): Promise<LoadedSnapshot> {
  const stored = readStored();
  if (!stored) return { alerts: [], savedAt: null };

  if (isSignedEnvelope(stored)) {
    const key = feedPublicKey();
    if (!key) {
      // Signed data we cannot authenticate — discard rather than serve it.
      clearStored();
      return { alerts: [], savedAt: null };
    }
    let payload: ThreatFeedPayload;
    try {
      payload = await verifyFeedEnvelope(
        { payload: stored.payload, signature: stored.signature },
        key,
      );
    } catch {
      clearStored();
      return { alerts: [], savedAt: null };
    }
    return {
      alerts: payload.providerAlerts,
      savedAt: Date.parse(payload.generatedAt) || stored.savedAt || null,
    };
  }

  const legacy = stored as StoredLegacy;
  return {
    // Snapshot older than 7 days is stale but still served (better than nothing).
    alerts: Array.isArray(legacy.alerts) ? legacy.alerts : [],
    savedAt: typeof legacy.savedAt === 'number' ? legacy.savedAt : null,
  };
}

/** Synchronous best-effort savedAt for callers that cannot await. */
export function peekSnapshotSavedAt(): number | null {
  const stored = readStored();
  if (!stored) return null;
  if (isSignedEnvelope(stored)) {
    const at = storedGeneratedAt();
    return at ? Date.parse(at.generatedAt) : stored.savedAt ?? null;
  }
  return (stored as StoredLegacy).savedAt ?? null;
}

async function fetchSignedFeedEnvelope(): Promise<FeedEnvelope | null> {
  try {
    const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || '';
    if (!url) return null;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(`${url}/functions/v1/vigie-feed`, {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const body = (await res.json()) as Partial<FeedEnvelope>;
      if (
        typeof body.payload === 'string' &&
        typeof body.signature === 'string' &&
        body.payload &&
        body.signature
      ) {
        return { payload: body.payload, signature: body.signature };
      }
      return null;
    } finally {
      window.clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

// Returns active alerts: live when online, last cached snapshot when offline.
export async function getActiveAlerts(): Promise<SnapshotAlert[]> {
  if (navigator.onLine) {
    // Preferred path once the signed feed is deployed AND VITE_FEED_PUBLIC_KEY
    // is configured: fetch + verify the ECDSA envelope (rollback-protected).
    if (feedPublicKeyConfigured()) {
      const envelope = await fetchSignedFeedEnvelope();
      if (envelope) {
        const feed = await saveSnapshotEnvelope(envelope);
        if (feed) {
          const now = new Date().toISOString();
          return feed.providerAlerts.filter((a) => a.active && a.expires_at > now);
        }
        // Verification failed or feed older than stored — fall through to the
        // direct fetch so a bad/missing feed never degrades availability.
      }
    }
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
  const snap = await loadSnapshot();
  return snap.alerts.filter((a) => a.active && a.expires_at > now);
}

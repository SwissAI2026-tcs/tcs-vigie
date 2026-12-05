// Issue #7: ECDSA P-256 signature verification for offline threat snapshots.
// Ported from qrcatch (src/lib/feedCrypto.ts) and adapted to the vigie feed.
//
// Envelope format (identical to qrcatch's signed feed):
//   {
//     payload:   base64( UTF-8 JSON of ThreatFeedPayload ),
//     signature: base64( ECDSA P-256 / SHA-256 signature, IEEE-P1363 r||s ),
//   }
// The snapshot wrapper stored in localStorage adds `savedAt` (epoch ms).
//
// Public key: build-time env VITE_FEED_PUBLIC_KEY = base64 SPKI DER of the
// P-256 public key matching the edge function's private key. There is NO
// bundled/dev fallback key — if the env var is missing or malformed,
// verification is simply unavailable:
//   - unsigned legacy snapshots keep working exactly as before;
//   - signed snapshots cannot be verified and are DISCARDED on load
//     (fail-closed: we never serve data we cannot authenticate).
import type { SnapshotAlert } from './threatSnapshot';

export interface RadarThreat {
  artifactHash: string;
  artifactKind: string;
  region: string | null;
  reportCount: number;
  lastReportedAt: string;
  summary: string | null;
}

export interface ThreatFeedPayload {
  /** ISO timestamp inside the signed payload — rollback protection. */
  generatedAt: string;
  providerAlerts: SnapshotAlert[];
  radarThreats: RadarThreat[];
}

export interface FeedEnvelope {
  payload: string;
  signature: string;
}

function base64Bytes(value: string): Uint8Array {
  const binary = atob(value);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function base64Encode(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function isSnapshotAlert(value: unknown): value is SnapshotAlert {
  if (!value || typeof value !== 'object') return false;
  const a = value as Partial<SnapshotAlert>;
  return (
    typeof a.id === 'string' &&
    typeof a.provider_name === 'string' &&
    (a.match_type === 'domain' || a.match_type === 'iid') &&
    typeof a.match_value === 'string' &&
    (a.region === null || typeof a.region === 'string' || a.region === undefined) &&
    (a.severity === 'info' || a.severity === 'warning' || a.severity === 'high') &&
    typeof a.reason === 'string' &&
    typeof a.expires_at === 'string' &&
    typeof a.active === 'boolean'
  );
}

function isRadarThreat(value: unknown): value is RadarThreat {
  if (!value || typeof value !== 'object') return false;
  const r = value as Partial<RadarThreat>;
  return (
    typeof r.artifactHash === 'string' &&
    typeof r.artifactKind === 'string' &&
    (r.region === null || typeof r.region === 'string') &&
    typeof r.reportCount === 'number' &&
    Number.isFinite(r.reportCount) &&
    typeof r.lastReportedAt === 'string' &&
    (r.summary === null || typeof r.summary === 'string')
  );
}

export function isThreatFeedPayload(value: unknown): value is ThreatFeedPayload {
  if (!value || typeof value !== 'object') return false;
  const feed = value as Partial<ThreatFeedPayload>;
  return (
    typeof feed.generatedAt === 'string' &&
    Number.isFinite(Date.parse(feed.generatedAt)) &&
    Array.isArray(feed.providerAlerts) &&
    feed.providerAlerts.every(isSnapshotAlert) &&
    Array.isArray(feed.radarThreats) &&
    feed.radarThreats.every(isRadarThreat)
  );
}

/** Rollback protection: an incoming feed must not be older than the stored one. */
export function isFeedNewerOrEqual(
  incoming: Pick<ThreatFeedPayload, 'generatedAt'>,
  stored: Pick<ThreatFeedPayload, 'generatedAt'> | null,
): boolean {
  if (!stored) return true;
  const incomingTime = Date.parse(incoming.generatedAt);
  const storedTime = Date.parse(stored.generatedAt);
  if (!Number.isFinite(incomingTime) || !Number.isFinite(storedTime)) {
    return false;
  }
  return incomingTime >= storedTime;
}

// ---- Public key handling -------------------------------------------------

const RAW_PUBLIC_KEY = ((import.meta.env.VITE_FEED_PUBLIC_KEY as string | undefined) || '').trim();
let warnedInvalidKey = false;

// A P-256 SPKI DER public key is exactly 91 bytes: SEQUENCE(0x30 0x59) …
// uncompressed point (0x04 || X || Y). Cheap sanity check before importKey;
// a malformed key would fail import anyway, this just gives a clearer signal.
function looksLikeP256Spki(keyBase64: string): boolean {
  try {
    const bytes = base64Bytes(keyBase64);
    return bytes.length === 91 && bytes[0] === 0x30 && bytes[1] === 0x59;
  } catch {
    return false;
  }
}

/** Returns the validated public key, or '' when unset/malformed. Never falls back to a dev key. */
export function feedPublicKey(): string {
  if (!RAW_PUBLIC_KEY) return '';
  if (!looksLikeP256Spki(RAW_PUBLIC_KEY)) {
    if (!warnedInvalidKey) {
      warnedInvalidKey = true;
      console.warn('[vigie] VITE_FEED_PUBLIC_KEY is not a base64 SPKI P-256 key — signed snapshots will be rejected.');
    }
    return '';
  }
  return RAW_PUBLIC_KEY;
}

export function feedPublicKeyConfigured(): boolean {
  return feedPublicKey().length > 0;
}

/**
 * Verify a signed feed envelope and return its payload.
 * Throws on: missing fields, bad base64, key import failure, invalid
 * signature, malformed JSON, or unexpected payload shape.
 */
export async function verifyFeedEnvelope(
  envelope: FeedEnvelope,
  publicKeyBase64: string,
): Promise<ThreatFeedPayload> {
  if (
    !envelope ||
    typeof envelope.payload !== 'string' ||
    typeof envelope.signature !== 'string' ||
    !envelope.payload ||
    !envelope.signature
  ) {
    throw new Error('feed signature missing');
  }

  const payloadBytes = base64Bytes(envelope.payload);
  const signature = base64Bytes(envelope.signature);
  const keyBytes = base64Bytes(publicKeyBase64);
  const key = await crypto.subtle.importKey(
    'spki',
    keyBytes,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['verify'],
  );
  const valid = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    signature,
    payloadBytes,
  );
  if (!valid) throw new Error('feed signature invalid');

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(payloadBytes));
  } catch {
    throw new Error('feed payload invalid');
  }
  if (!isThreatFeedPayload(parsed)) throw new Error('feed shape invalid');
  return parsed;
}

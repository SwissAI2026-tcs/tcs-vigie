// vigie-feed — signed offline threat snapshot feed (issue #7).
//
// GET /functions/v1/vigie-feed
//   → { payload: base64(JSON), signature: base64(ECDSA P-256/SHA-256, P1363) }
//
// The payload is { generatedAt, providerAlerts, radarThreats } — the same
// shape verified client-side by src/lib/feedCrypto.ts. Clients store the
// envelope in localStorage and re-verify it on every load; unsigned or
// tampered snapshots are discarded.
//
// ── MANUAL SETUP (deferred — do NOT auto-deploy) ──────────────────────────
// 1. Generate a P-256 keypair (PKCS8 private + SPKI public, base64 DER):
//      node -e "const {generateKeyPairSync}=require('crypto');const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'P-256'});console.log(privateKey.export({type:'pkcs8',format:'der'}).toString('base64'));console.log(publicKey.export({type:'spki',format:'der'}).toString('base64'))"
//    (first line = private key → secret, second line = public key → frontend)
// 2. Store the private key as a Supabase secret (base64 PKCS8 DER or PEM):
//      supabase secrets set FEED_PRIVATE_KEY="<base64-pkcs8-der>"
// 3. Deploy the function:
//      supabase functions deploy vigie-feed
// 4. Configure the frontend build with the PUBLIC key only:
//      VITE_FEED_PUBLIC_KEY="<base64-spki-der>"  (e.g. in .env.production / CI)
//    The private key must NEVER be committed or shipped to clients.
// 5. Rotate: generate a new pair, update the secret, redeploy, rebuild the
//    frontend with the new public key. Old snapshots signed with the previous
//    key are discarded on load (fail-closed).
// ─────────────────────────────────────────────────────────────────────────

import { corsHeaders } from './cors.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
// Accepts base64 PKCS8 DER or PEM ("-----BEGIN PRIVATE KEY-----").
const PRIVATE_KEY = (Deno.env.get('FEED_PRIVATE_KEY') || '').trim();

const RADAR_MIN_REPORTS = 3; // k >= 3 aggregation rule
const RADAR_LIMIT = 100;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function b64encode(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function pemOrDerToBytes(value: string): Uint8Array {
  if (value.includes('BEGIN')) {
    const b64 = value
      .replace(/-----BEGIN [^-]+-----/g, '')
      .replace(/-----END [^-]+-----/g, '')
      .replace(/\s+/g, '');
    return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  }
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
}

async function importSigningKey(): Promise<CryptoKey> {
  const der = pemOrDerToBytes(PRIVATE_KEY);
  return crypto.subtle.importKey(
    'pkcs8',
    der,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
}

async function restGet(path: string): Promise<unknown[] | null> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      Accept: 'application/json',
    },
  });
  if (!res.ok) return null;
  const data = await res.json();
  return Array.isArray(data) ? data : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });
  try {
    if (req.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
    if (!SUPABASE_URL || !SERVICE_KEY) return json({ error: 'not_configured' }, 503);
    if (!PRIVATE_KEY) return json({ error: 'signing_key_missing' }, 503);

    const now = new Date().toISOString();
    const [alerts, radarRows] = await Promise.all([
      restGet(
        `provider_alerts?active=eq.true&expires_at=gt.${encodeURIComponent(now)}` +
          '&select=id,provider_name,match_type,match_value,region,severity,reason,expires_at,active',
      ),
      restGet(
        `radar_summary?report_count=gte.${RADAR_MIN_REPORTS}` +
          `&select=artifact_hash,artifact_kind,region,report_count,last_reported_at` +
          `&order=last_reported_at.desc&limit=${RADAR_LIMIT}`,
      ),
    ]);
    if (alerts === null || radarRows === null) return json({ error: 'upstream_unavailable' }, 502);

    const providerAlerts = alerts.map((a) => ({
      id: String(a.id),
      provider_name: String(a.provider_name),
      match_type: a.match_type === 'iid' ? 'iid' : 'domain',
      match_value: String(a.match_value),
      region: (a.region as string | null) ?? null,
      severity: ['info', 'warning', 'high'].includes(String(a.severity))
        ? (a.severity as 'info' | 'warning' | 'high')
        : 'warning',
      reason: String(a.reason ?? ''),
      expires_at: String(a.expires_at),
      active: true,
    }));

    const radarThreats = radarRows.map((r) => ({
      artifactHash: String(r.artifact_hash),
      artifactKind: String(r.artifact_kind),
      region: (r.region as string | null) ?? null,
      reportCount: Number(r.report_count) || 0,
      lastReportedAt: String(r.last_reported_at),
      summary: null,
    }));

    const payload = {
      generatedAt: now,
      providerAlerts,
      radarThreats,
    };
    const payloadBytes = new TextEncoder().encode(JSON.stringify(payload));

    const key = await importSigningKey();
    // ECDSA P-256/SHA-256 → IEEE-P1363 (raw r||s), matching Web Crypto verify.
    const signature = await crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      key,
      payloadBytes,
    );

    return json({
      payload: b64encode(payloadBytes),
      signature: b64encode(new Uint8Array(signature)),
    });
  } catch {
    return json({ error: 'server_error' }, 500);
  }
});

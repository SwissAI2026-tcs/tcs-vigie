import { buildRadarArtifact, normalizeTemplateKey, type ArtifactKind, type RadarArtifact } from './privacy';

export interface RadarHit {
  artifact_hash: string;
  artifact_kind: string;
  region: string | null;
  report_count: number;
  last_reported_at: string;
}

export interface ProviderAlert {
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

// Active, non-expired temporary provider alerts (PRD FR-5.4). Expired or
// deactivated alerts are filtered server-side and defensively here.
export async function fetchActiveProviderAlerts(): Promise<ProviderAlert[]> {
  try {
    const { supabase } = await import('./supabase');
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('provider_alerts')
      .select('*')
      .eq('active', true)
      .gt('expires_at', now);
    if (error) return [];
    return (data || []).filter((a: ProviderAlert) => a.active && a.expires_at > now);
  } catch {
    return [];
  }
}

export function matchProviderAlerts(
  alerts: ProviderAlert[],
  input: { rootDomain?: string | null; iid?: string | null; region?: string | null },
): ProviderAlert[] {
  const domain = (input.rootDomain || '').toLowerCase();
  const iid = input.iid || null;
  return alerts.filter((a) => {
    if (a.match_type === 'domain' && domain && domain === a.match_value.toLowerCase()) return true;
    if (a.match_type === 'iid' && iid && iid === a.match_value) return true;
    return false;
  });
}

export interface ReportOutcome {
  ok: boolean;
  hash?: string;
  error?: string;
}

// Per-install random ID used to count DISTINCT people on the radar. It never
// leaves the device in the clear: the server stores only an HMAC of
// (artifact hash + this key + server pepper), bound to the artifact so the
// same person reporting different scams stays unlinkable.
const REPORTER_KEY = 'vigie:reporter-id';

function getReporterKey(): string | null {
  try {
    let id = localStorage.getItem(REPORTER_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(REPORTER_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

// Radar hit lookup for one artifact. The keyed hash is computed server-side
// (HMAC with a secret pepper); the client sends only the artifact key.
export async function lookupRadarHit(artifact: RadarArtifact): Promise<RadarHit | null> {
  try {
    const { supabase } = await import('./supabase');
    const { data, error } = await supabase.rpc('radar_lookup', { p_artifact_key: artifact.artifactKey });
    if (error || !data || !data.length) return null;
    const row = data[0];
    return {
      artifact_hash: row.artifact_hash || '',
      artifact_kind: row.artifact_kind,
      region: row.region,
      report_count: Number(row.report_count),
      last_reported_at: row.last_reported_at || '',
    };
  } catch {
    return null;
  }
}

// Community report submission. The raw artifact key / message template are
// sent to the submit_scam_report RPC, which hashes them server-side; the
// client never stores or transmits a reusable hash of raw identifiers.
export async function submitReport(input: {
  kind: ArtifactKind;
  iban?: string;
  creditorName?: string;
  rootDomain?: string | null;
  region?: string | null;
  risk?: string | null;
  synthetic?: boolean;
  extractedText?: string | null;
  lat?: number | null;
  lon?: number | null;
}): Promise<ReportOutcome> {
  try {
    const artifact = buildRadarArtifact({
      kind: input.kind,
      iban: input.iban,
      creditorName: input.creditorName,
      rootDomain: input.rootDomain,
    });
    const templateKey =
      input.kind === 'sms' || input.kind === 'voice' || input.kind === 'text'
        ? normalizeTemplateKey(input.extractedText || '')
        : null;
    const { supabase } = await import('./supabase');
    const baseParams = {
      p_kind: input.kind,
      p_artifact_key: artifact.artifactKey,
      p_template_key: templateKey,
      p_root_domain: input.rootDomain,
      p_region: input.region,
      p_risk: input.risk,
      p_synthetic: input.synthetic || false,
      p_lat: input.lat ?? null,
      p_lon: input.lon ?? null,
    };
    let { data, error } = await supabase.rpc('submit_scam_report', {
      ...baseParams,
      // Synthetic demo rows carry no reporter key: each counts as a distinct
      // reporter server-side, so the k >= 3 demo wave still works.
      p_reporter_key: input.synthetic ? null : getReporterKey(),
    });
    // Fallback to the 9-argument signature when 20261205100000_distinct_reporter_count.sql
    // has not yet been applied on the target Supabase instance (PostgREST PGRST202).
    if (error && (error.code === 'PGRST202' || /p_reporter_key/.test(error.message))) {
      const retry = await supabase.rpc('submit_scam_report', baseParams);
      data = retry.data;
      error = retry.error;
    }
    if (error) return { ok: false, error: error.message };
    return { ok: true, hash: (data as string) || undefined };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'unknown' };
  }
}

// Anonymous scan telemetry (admin summary stats): one row per completed
// analysis, online only, no identifier of any kind. Fire-and-forget.
export async function recordScanEvent(kind: ArtifactKind, risk: string): Promise<void> {
  try {
    const { supabase } = await import('./supabase');
    await supabase.from('scan_events').insert({ artifact_kind: kind, risk });
  } catch {
    // Telemetry must never break or delay the scan flow.
  }
}

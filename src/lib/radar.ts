import { buildRadarArtifact, hashArtifact, type ArtifactKind } from './privacy';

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

export async function fetchRadarHits(hashes: string[]): Promise<RadarHit[]> {
  if (!hashes.length) return [];
  try {
    const { supabase } = await import('./supabase');
    const { data, error } = await supabase
      .from('radar_summary')
      .select('*')
      .in('artifact_hash', hashes);
    if (error) return [];
    return (data || []) as RadarHit[];
  } catch {
    return [];
  }
}

export async function submitReport(input: {
  kind: ArtifactKind;
  iban?: string;
  creditorName?: string;
  rootDomain?: string | null;
  region?: string | null;
  risk?: string | null;
  synthetic?: boolean;
}): Promise<ReportOutcome> {
  try {
    const artifact = buildRadarArtifact({
      kind: input.kind,
      iban: input.iban,
      creditorName: input.creditorName,
      rootDomain: input.rootDomain,
    });
    const hash = await hashArtifact(artifact);
    const { supabase } = await import('./supabase');
    const { error } = await supabase.from('scam_reports').insert({
      artifact_hash: hash,
      artifact_kind: input.kind,
      root_domain: input.rootDomain,
      region: input.region,
      risk: input.risk,
      synthetic: input.synthetic || false,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true, hash };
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

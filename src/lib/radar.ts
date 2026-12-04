import { buildRadarArtifact, hashArtifact, type ArtifactKind } from './privacy';

export interface RadarHit {
  artifact_hash: string;
  artifact_kind: string;
  region: string | null;
  report_count: number;
  last_reported_at: string;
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
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true, hash };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'unknown' };
  }
}

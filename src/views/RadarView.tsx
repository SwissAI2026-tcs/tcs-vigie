import { useEffect, useState } from 'react';
import { Radar as RadarIcon, Info, ShieldAlert, Megaphone, Zap, TrendingUp, Loader2 } from 'lucide-react';
import type { Lang, Dict } from '../lib/i18n';
import { REGIONS } from '../lib/privacy';
import { supabase } from '../lib/supabase';
import { fetchActiveProviderAlerts, submitReport } from '../lib/radar';
import type { RadarHit, ProviderAlert } from '../lib/radar';
import { SYNTHETIC_FRAUD_EVENTS } from '../data/syntheticSwissDatasets';
import SwitzerlandMap from '../components/SwitzerlandMap';

const K_THRESHOLD = 3;

export default function RadarView({ lang, t }: { lang: Lang; t: Dict }) {
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [hits, setHits] = useState<RadarHit[] | null>(null);
  const [providerAlerts, setProviderAlerts] = useState<ProviderAlert[]>([]);
  const [simulating, setSimulating] = useState<string | null>(null);
  const [simDone, setSimDone] = useState<string | null>(null);
  const [trend, setTrend] = useState<{ last7: number; prev7: number } | null>(null);

  const load = async () => {
    try {
      const [radarRes, alertsRes] = await Promise.all([
        supabase.from('radar_summary').select('*').gte('report_count', K_THRESHOLD).order('last_reported_at', { ascending: false }).limit(20),
        fetchActiveProviderAlerts(),
      ]);
      setHits(radarRes.error ? [] : (radarRes.data || []) as RadarHit[]);
      setProviderAlerts(alertsRes);

      // Trend context: synthetic + real reports, last 7 days vs. previous 7.
      const now = Date.now();
      const week = 7 * 24 * 3600 * 1000;
      const last7 = SYNTHETIC_FRAUD_EVENTS.filter((e) => e.daysAgo * 24 * 3600 * 1000 < now % week + week).length;
      const prev7 = SYNTHETIC_FRAUD_EVENTS.filter((e) => e.daysAgo > 7).length;
      void trend; // computed below from real data when available
      const { count: real7 } = await supabase.from('scam_reports').select('id', { count: 'exact', head: true }).gte('created_at', new Date(now - week).toISOString());
      const { count: realPrev } = await supabase.from('scam_reports').select('id', { count: 'exact', head: true }).gte('created_at', new Date(now - 2 * week).toISOString()).lt('created_at', new Date(now - week).toISOString());
      setTrend({ last7: (real7 ?? 0) + Math.round(last7 / 4), prev7: (realPrev ?? 0) + Math.round(prev7 / 8) });
    } catch {
      setHits([]);
    }
  };

  useEffect(() => {
    const on = () => setIsOffline(false);
    const off = () => setIsOffline(true);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    void (async () => {
      await load();
      if (alive) { /* loaded */ }
    })();
    return () => { alive = false; };
  }, []);

  const visible = (hits || []).filter((h) => h.report_count >= K_THRESHOLD);

  // Distinct reported artifacts per region — each already passed the k >= 3 check.
  const countsByRegion = visible.reduce<Record<string, number>>((acc, h) => {
    if (h.region) acc[h.region] = (acc[h.region] || 0) + 1;
    return acc;
  }, {});

  // Canton-spike indicator (PRD "regional/cantonal spikes"): a region holding
  // >= 40% of visible campaign artifacts while >= 2 artifacts report there.
  const totalVisible = visible.length;
  const spikingRegions = new Set(
    Object.entries(countsByRegion)
      .filter(([, n]) => totalVisible >= 2 && n / totalVisible >= 0.4 && n >= 2)
      .map(([r]) => r),
  );

  // Demo control (PRD FR-4.2): simulate a burst of incoming reports for a
  // synthetic campaign that is just below the k >= 3 threshold, crossing it live.
  const simulateWave = async () => {
    const target = SYNTHETIC_FRAUD_EVENTS[0]; // Lausanne parking QR campaign
    setSimulating(target.artifactKey);
    const [kindPart, ...rest] = target.artifactKey.split(':');
    const value = rest.join(':');
    let kind: 'parking_url' | 'url' = 'parking_url';
    let rootDomain: string | null = null;
    if (kindPart === 'url') {
      rootDomain = value;
      kind = target.artifactKey.startsWith('url:park') || target.artifactKey.startsWith('url:pay') ? 'parking_url' : 'url';
    }
    // Push reports toward the same artifact key so they cluster.
    for (let i = 0; i < 2; i++) {
      await submitReport({ kind, rootDomain, region: target.region, risk: target.risk, synthetic: true });
    }
    await load();
    setSimulating(null);
    setSimDone(target.artifactKey);
    setTimeout(() => setSimDone(null), 8000);
  };

  return (
    <div className="animate-slide-up space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-brand-100 flex items-center justify-center">
          <RadarIcon size={26} className="text-brand-700" />
        </div>
        <h2 className="text-2xl font-extrabold text-slate-900">{t.radarTitle}</h2>
      </div>

      <div className="flex items-start gap-3 rounded-2xl bg-brand-50 border border-brand-200 p-4">
        <Info size={20} className="text-brand-700 flex-shrink-0 mt-0.5" />
        <p className="text-sm leading-snug text-brand-950">{t.radarNote}</p>
      </div>

      {/* Trend context */}
      {trend && (
        <div className="flex items-center gap-3 rounded-2xl bg-white border border-slate-200 p-4">
          <TrendingUp size={20} className={trend.last7 >= trend.prev7 ? 'text-red-500' : 'text-emerald-500'} />
          <p className="text-sm font-semibold text-slate-700">
            {t.radarTrend.replace('{last}', String(trend.last7)).replace('{prev}', String(trend.prev7))}
          </p>
        </div>
      )}

      {/* Active temporary provider alerts (PRD FR-5.4) */}
      {providerAlerts.length > 0 && (
        <div className="space-y-2">
          <h3 className="flex items-center gap-2 font-extrabold text-amber-900">
            <Megaphone size={20} /> {t.providerAlertsTitle}
          </h3>
          {providerAlerts.map((a) => (
            <div key={a.id} className={`rounded-2xl border-2 p-4 ${a.severity === 'high' ? 'bg-red-50 border-red-300' : a.severity === 'warning' ? 'bg-amber-50 border-amber-300' : 'bg-slate-50 border-slate-300'}`}>
              <p className="font-bold text-slate-900">{a.provider_name}</p>
              <p className="mt-1 text-sm font-medium text-slate-700 leading-snug">{a.reason}</p>
              <p className="mt-2 text-xs font-semibold text-slate-500">
                {t.providerAlertExpiry}: {new Date(a.expires_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          ))}
        </div>
      )}

      {hits === null && (
        <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center text-slate-500 font-semibold">
          <RadarIcon className="mx-auto animate-spin text-brand-600" size={28} />
        </div>
      )}

      {hits !== null && visible.length === 0 && (
        <div className="rounded-2xl bg-white border-2 border-dashed border-slate-200 p-6 text-center text-slate-600 font-semibold leading-snug">
          {t.radarEmpty}
        </div>
      )}

      {hits !== null && visible.length > 0 && (
        <SwitzerlandMap lang={lang} counts={countsByRegion} />
      )}

      {visible.map((h) => {
        const regionName = REGIONS.find((r) => r.id === h.region);
        const label = regionName ? regionName.labels[lang] : 'Suisse';
        return (
          <div key={h.artifact_hash} className="rounded-2xl bg-red-50 border-2 border-red-300 p-5 pulse-ring">
            <div className="flex items-start gap-3">
              <ShieldAlert size={26} className="text-red-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-lg font-extrabold text-red-900 leading-snug">
                  {lang === 'fr'
                    ? `Signalé par ${h.report_count} membres — ${label}`
                    : `Von ${h.report_count} Mitgliedern gemeldet — ${label}`}
                </p>
                <p className="mt-1 text-sm font-semibold text-red-700">
                  {h.artifact_kind} · {h.report_count} {t.radarHitsSuffix}
                  {h.region && spikingRegions.has(h.region) && (
                    <span className="ml-2 rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">
                      <TrendingUp size={11} className="inline mr-1 -mt-0.5" />{t.spikeBadge}
                    </span>
                  )}
                </p>
              </div>
            </div>
          </div>
        );
      })}

      {/* Demo control: simulate incoming reports crossing k >= 3 (PRD FR-4.2) */}
      {!isOffline && (
      <div className="rounded-2xl bg-brand-950 text-white p-5">
        <h3 className="flex items-center gap-2 font-extrabold"><Zap size={18} className="text-amber-400" /> {t.simulateTitle}</h3>
        <p className="mt-1.5 text-sm leading-snug text-brand-100">{t.simulateHelp}</p>
        <button
          onClick={() => void simulateWave()}
          disabled={simulating !== null}
          className="mt-3 w-full rounded-xl bg-amber-500 text-brand-950 font-extrabold py-3 disabled:opacity-50 hover:bg-amber-400 active:scale-[0.98] transition flex items-center justify-center gap-2"
        >
          {simulating ? <Loader2 size={18} className="animate-spin" /> : <Zap size={18} />}
          {simulating ? t.simulating : t.simulateButton}
        </button>
        {simDone && <p className="mt-2 text-sm font-bold text-amber-300">{t.simulateDone}</p>}
      </div>
      )}
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Radar as RadarIcon, Info, ShieldAlert, Megaphone, TrendingUp, RefreshCw, Filter, WifiOff } from 'lucide-react';
import { LANGS, type Lang, type Dict } from '../lib/i18n';
import { REGIONS } from '../lib/privacy';
import { supabase, supabaseConfigured } from '../lib/supabase';
import { fetchActiveProviderAlerts } from '../lib/radar';
import type { RadarHit, ProviderAlert } from '../lib/radar';
import SwitzerlandMap from '../components/SwitzerlandMap';

const K_THRESHOLD = 3;
const KINDS = ['qr_bill', 'parking_url', 'url', 'sms', 'voice'] as const;
type KindFilter = (typeof KINDS)[number] | 'all';

export default function RadarView({ lang, t }: { lang: Lang; t: Dict }) {
  const navigate = useNavigate();
  const locale = LANGS.find((l) => l.id === lang)?.voice ?? 'fr-CH';
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [hits, setHits] = useState<RadarHit[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [summaries, setSummaries] = useState<Record<string, string>>({});
  const [providerAlerts, setProviderAlerts] = useState<ProviderAlert[]>([]);
  const [trend, setTrend] = useState<{ last7: number; prev7: number } | null>(null);
  const [regionFilter, setRegionFilter] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    setRefreshing(true);
    if (!supabaseConfigured) {
      setHits([]);
      setLoadFailed(true);
      setProviderAlerts([]);
      setRefreshing(false);
      return;
    }
    try {
      const [radarRes, alertsRes] = await Promise.all([
        supabase.from('radar_summary').select('*').gte('report_count', K_THRESHOLD).order('last_reported_at', { ascending: false }).limit(50),
        fetchActiveProviderAlerts(),
      ]);
      if (radarRes.error) {
        setLoadFailed(true);
        setHits((prev) => prev ?? []);
      } else {
        setLoadFailed(false);
        setHits((radarRes.data || []) as RadarHit[]);
      }
      setProviderAlerts(alertsRes);

      // Analyst-approved campaign summaries (public read, RLS-gated): the only
      // privacy-safe "which scam" text the radar may show.
      const { data: sumRows } = await supabase
        .from('campaign_summaries')
        .select('artifact_hash, lang, summary')
        .eq('approved', true)
        .in('lang', [lang, 'en']);
      const map: Record<string, string> = {};
      for (const row of sumRows || []) {
        if (row.lang === lang || !map[row.artifact_hash]) map[row.artifact_hash] = row.summary;
      }
      setSummaries(map);

      // Trend context: real reports last 7 days vs. previous 7.
      const now = Date.now();
      const week = 7 * 24 * 3600 * 1000;
      const { count: real7 } = await supabase.from('scam_reports').select('id', { count: 'exact', head: true }).gte('created_at', new Date(now - week).toISOString());
      const { count: realPrev } = await supabase.from('scam_reports').select('id', { count: 'exact', head: true }).gte('created_at', new Date(now - 2 * week).toISOString()).lt('created_at', new Date(now - week).toISOString());
      setTrend({ last7: real7 ?? 0, prev7: realPrev ?? 0 });
    } catch {
      setLoadFailed(true);
      setHits((prev) => prev ?? []);
    }
    setRefreshing(false);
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
    void load();
    // Live cluster counts while online: poll every 60 s (lightweight reads of
    // the aggregated view only). Stops when offline.
    if (!navigator.onLine) return;
    const iv = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, 60000);
    return () => window.clearInterval(iv);
  }, []);

  const visible = useMemo(
    () => (hits || []).filter((h) =>
      h.report_count >= K_THRESHOLD &&
      (kindFilter === 'all' || h.artifact_kind === kindFilter)),
    [hits, kindFilter],
  );

  // Region counts as maps of the current filter (canton level, per PRD).
  const countsByRegion = useMemo(
    () => visible.reduce<Record<string, number>>((acc, h) => {
      if (h.region) acc[h.region] = (acc[h.region] || 0) + h.report_count;
      return acc;
    }, {}),
    [visible],
  );

  const clustersByRegion = useMemo(
    () => visible.reduce<Record<string, number>>((acc, h) => {
      if (h.region) acc[h.region] = (acc[h.region] || 0) + 1;
      return acc;
    }, {}),
    [visible],
  );

  const filtered = useMemo(
    () => (regionFilter ? visible.filter((h) => h.region === regionFilter) : visible),
    [visible, regionFilter],
  );

  // Canton-spike indicator (PRD "regional/cantonal spikes"): a region holding
  // >= 40% of visible campaign artifacts while >= 2 artifacts report there.
  const totalVisible = visible.length;
  const spikingRegions = useMemo(
    () => new Set(
      Object.entries(clustersByRegion)
        .filter(([, n]) => totalVisible >= 2 && n / totalVisible >= 0.4 && n >= 2)
        .map(([r]) => r),
    ),
    [clustersByRegion, totalVisible],
  );

  const activeRegions = useMemo(
    () => REGIONS.filter((r) => countsByRegion[r.id] > 0),
    [countsByRegion],
  );

  const filteredRegionCount = useMemo(
    () => new Set(filtered.map((h) => h.region).filter(Boolean)).size,
    [filtered],
  );

  const kindLabel = (k: string): string => {
    switch (k) {
      case 'qr_bill': return t.kindQrBill || 'QR';
      case 'parking_url': return t.kindParking || 'Parking';
      case 'url': return t.kindUrl || 'Web';
      case 'sms': return 'SMS';
      case 'voice': return t.kindVoice || 'Voice';
      default: return k;
    }
  };

  const fmtWhen = (iso: string): string => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  };

  const fill = (tpl: string, vars: Record<string, string>) =>
    Object.entries(vars).reduce((s, [k, v]) => s.replace(`{${k}}`, v), tpl);

  const showError = loadFailed && (!hits || hits.length === 0);
  const showEmpty = hits !== null && !loadFailed && visible.length === 0;

  return (
    <div className="animate-slide-up space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-brand-100 flex items-center justify-center">
          <RadarIcon size={26} className="text-brand-700" />
        </div>
        <h2 className="font-display text-2xl font-extrabold text-slate-900">{t.radarTitle}</h2>
        {isOffline ? (
          <span className="ml-auto flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">
            <WifiOff size={14} /> {t.offline}
          </span>
        ) : (
          <button
            onClick={() => void load()}
            className="ml-auto flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:border-brand-400 hover:text-brand-800 transition"
            aria-label={t.radarRefresh}
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} /> {t.radarRefresh}
          </button>
        )}
      </div>

      <div className="flex items-start gap-3 rounded-2xl bg-brand-50 border border-brand-200 p-4">
        <Info size={20} className="text-brand-700 flex-shrink-0 mt-0.5" />
        <p className="text-sm leading-snug text-brand-950">{t.radarNote}</p>
      </div>

      {isOffline && (
        <p className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-sm font-semibold text-amber-800">
          {t.radarOfflineStale}
        </p>
      )}

      {/* Trend context */}
      {trend && (
        <div className="flex items-center gap-3 rounded-2xl bg-white border border-slate-200 p-4">
          <TrendingUp size={20} className={trend.last7 >= trend.prev7 ? 'text-red-500' : 'text-emerald-500'} />
          <p className="text-sm font-semibold text-slate-700">
            {t.radarTrend.replace('{last}', String(trend.last7)).replace('{prev}', String(trend.prev7))}
            <span className={`ml-2 rounded-full px-2 py-0.5 text-xs font-bold ${trend.last7 >= trend.prev7 ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>
              {trend.last7 >= trend.prev7 ? t.radarTrendUp : t.radarTrendDown}
            </span>
          </p>
        </div>
      )}

      {/* Live cluster totals — all three cards share the same filtered scope */}
      {hits !== null && visible.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-2xl bg-red-50 border border-red-200 p-3 text-center">
            <p className="text-2xl font-extrabold text-red-800">{filtered.length}</p>
            <p className="text-xs font-bold text-red-600">{t.radarStatClusters}</p>
          </div>
          <div className="rounded-2xl bg-red-50 border border-red-200 p-3 text-center">
            <p className="text-2xl font-extrabold text-red-800">{filtered.reduce((s, h) => s + h.report_count, 0)}</p>
            <p className="text-xs font-bold text-red-600">{t.radarStatReports}</p>
          </div>
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 text-center">
            <p className="text-2xl font-extrabold text-slate-700">{filteredRegionCount}</p>
            <p className="text-xs font-bold text-slate-500">{t.radarStatCantons}</p>
          </div>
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
                {t.providerAlertExpiry}: {new Date(a.expires_at).toLocaleDateString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          ))}
        </div>
      )}

      {hits === null && (
        <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center" role="status" aria-live="polite">
          <RadarIcon className="mx-auto animate-spin text-brand-600" size={28} />
          <p className="mt-3 text-sm font-bold text-slate-600">{t.radarLoading}</p>
        </div>
      )}

      {showError && (
        <div className="rounded-2xl bg-amber-50 border-2 border-amber-300 p-5" role="alert">
          <div className="flex items-start gap-3">
            <ShieldAlert size={24} className="text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-extrabold text-amber-900">{t.radarError}</p>
              {!isOffline && (
                <button
                  onClick={() => void load()}
                  className="mt-3 rounded-xl bg-verdict-caution-deep text-white font-bold px-4 py-2.5 text-sm hover:bg-verdict-caution active:scale-[0.98] transition"
                >
                  {t.radarRefresh}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Filters: two labeled groups, one shared active style */}
      {hits !== null && activeRegions.length > 0 && (
        <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
            <Filter size={13} /> {t.radarFilters}
          </p>
          <div>
            <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">{t.radarFilterRegion}</p>
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => setRegionFilter(null)}
                className={`rounded-full px-3 py-2 text-xs font-bold transition ${regionFilter === null ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              >
                {t.radarFilterAll}
              </button>
              {activeRegions.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setRegionFilter(regionFilter === r.id ? null : r.id)}
                  className={`rounded-full px-3 py-2 text-xs font-bold transition ${regionFilter === r.id ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                >
                  {r.labels[lang]} · {countsByRegion[r.id]}
                  {spikingRegions.has(r.id) && <TrendingUp size={10} className="inline ml-1 -mt-0.5 text-red-500" />}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">{t.radarFilterKind}</p>
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => setKindFilter('all')}
                className={`rounded-full px-3 py-2 text-xs font-bold transition ${kindFilter === 'all' ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
              >
                {t.radarFilterAnyKind}
              </button>
              {KINDS.map((k) => (
                <button
                  key={k}
                  onClick={() => setKindFilter(kindFilter === k ? 'all' : k)}
                  className={`rounded-full px-3 py-2 text-xs font-bold transition ${kindFilter === k ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                >
                  {kindLabel(k)}
                </button>
              ))}
            </div>
          </div>
          <p className="text-xs font-semibold text-slate-400">{t.radarCountLegend}</p>
        </div>
      )}

      {hits !== null && !showError && (
        <>
          <SwitzerlandMap
            lang={lang}
            mapLabel={t.radarMapLabel}
            safeLabel={t.radarMapLegendSafe}
            uncoveredLabel={t.radarMapLegendUncovered}
            counts={countsByRegion}
            clusters={clustersByRegion}
            showCantonStates
            selected={regionFilter}
            onSelect={setRegionFilter}
          />
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 px-1 text-xs font-semibold text-slate-500">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-red-600" />{t.radarMapLegendAlert}</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />{t.radarMapLegendSafe}</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-slate-300" />{t.radarMapLegendUncovered}</span>
          </div>
        </>
      )}

      {hits !== null && visible.length > 0 && filtered.length === 0 && (
        <div className="rounded-2xl bg-white border-2 border-dashed border-slate-200 p-6 text-center text-slate-600 font-semibold leading-snug">
          {t.radarFilterEmpty}
        </div>
      )}

      {showEmpty && (
        <div className="rounded-2xl bg-white border-2 border-dashed border-slate-200 p-6 text-center text-slate-600 font-semibold leading-snug">
          {t.radarEmpty}
        </div>
      )}

      {filtered.map((h) => {
        const regionName = REGIONS.find((r) => r.id === h.region);
        const regionLabel = regionName ? regionName.labels[lang] : null;
        const headline = regionLabel
          ? fill(t.radarHitHeadline, { count: String(h.report_count), region: regionLabel })
          : fill(t.radarHitHeadlineAny, { count: String(h.report_count) });
        const summary = summaries[h.artifact_hash];
        const when = fmtWhen(h.last_reported_at);
        return (
          <div key={h.artifact_hash} className="rounded-2xl bg-red-50 border-2 border-red-300 p-5">
            <div className="flex items-start gap-3">
              <ShieldAlert size={26} className="text-red-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-lg font-extrabold text-red-900 leading-snug">{headline}</p>
                {summary && (
                  <p className="mt-1.5 text-sm font-medium text-red-800 leading-snug">{summary}</p>
                )}
                <p className="mt-1 text-sm font-semibold text-red-700">
                  {kindLabel(h.artifact_kind)} · {h.report_count} {t.radarReportsUnit}
                  {h.region && spikingRegions.has(h.region) && (
                    <span className="ml-2 rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">
                      <TrendingUp size={11} className="inline mr-1 -mt-0.5" />{t.spikeBadge}
                    </span>
                  )}
                </p>
                {when && (
                  <p className="mt-1 text-xs font-semibold text-red-600">
                    {t.radarHitLastReported.replace('{when}', when)}
                  </p>
                )}
                <button
                  onClick={() => navigate(`/${lang}/scan?radar=${h.artifact_hash}`)}
                  className="mt-3 rounded-xl bg-red-700 text-white font-bold px-4 py-2.5 text-sm hover:bg-red-600 active:scale-[0.98] transition"
                >
                  {t.radarHitCheckCta}
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

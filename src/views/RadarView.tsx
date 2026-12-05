import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Radar as RadarIcon, Info, OctagonX, TriangleAlert, Megaphone, TrendingUp, RefreshCw, Filter, WifiOff } from 'lucide-react';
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
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-12 h-12 rounded-[14px] bg-tcs-blue flex items-center justify-center flex-shrink-0">
          <RadarIcon size={26} className="text-white" />
        </div>
        <h2 className="font-display text-2xl font-extrabold text-ink min-w-[190px] flex-1 break-words">{t.radarTitle}</h2>
        {isOffline ? (
          <span className="ml-auto flex items-center gap-1.5 rounded-[12px] border border-tcs-yellow bg-verdict-caution-soft px-3 py-2 text-sm font-bold text-verdict-caution-deep">
            <WifiOff size={14} className="flex-shrink-0" /> {t.offline}
          </span>
        ) : (
          <button
            onClick={() => void load()}
            className="ml-auto flex items-center gap-1.5 rounded-[12px] border-2 border-tcs-blue bg-surface px-3 py-2 text-sm font-bold text-tcs-blue hover:bg-brand-50 transition"
            aria-label={t.radarRefresh}
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} /> {t.radarRefresh}
          </button>
        )}
      </div>

      <div className="flex items-start gap-3 rounded-[16px] bg-surface border border-border border-l-4 border-l-tcs-blue p-4">
        <Info size={20} className="text-tcs-blue flex-shrink-0 mt-0.5" />
        <p className="text-sm leading-snug text-ink">{t.radarNote}</p>
      </div>

      {isOffline && (
        <p className="rounded-[16px] bg-verdict-caution-soft border border-border border-l-4 border-l-tcs-yellow px-4 py-2.5 text-sm font-semibold text-verdict-caution-deep">
          {t.radarOfflineStale}
        </p>
      )}

      {/* Trend context */}
      {trend && (
        <div className="flex items-center gap-3 rounded-[16px] bg-surface border border-border p-4">
          <TrendingUp size={20} className={`flex-shrink-0 ${trend.last7 >= trend.prev7 ? 'text-tcs-red' : 'text-tcs-blue'}`} />
          <p className="text-sm font-semibold text-ink min-w-0">
            {t.radarTrend.replace('{last}', String(trend.last7)).replace('{prev}', String(trend.prev7))}
            <span className={`ml-2 inline-block rounded-[8px] px-2 py-0.5 text-sm font-bold ${trend.last7 >= trend.prev7 ? 'bg-verdict-danger-soft text-tcs-red-deep' : 'bg-brand-50 text-tcs-blue'}`}>
              {trend.last7 >= trend.prev7 ? t.radarTrendUp : t.radarTrendDown}
            </span>
          </p>
        </div>
      )}

      {/* Live cluster totals — all three cards share the same filtered scope */}
      {hits !== null && visible.length > 0 && (
        <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-2">
          <div className="min-w-0 rounded-[16px] bg-verdict-danger-soft border border-tcs-red/40 p-3 text-center">
            <p className="text-2xl font-extrabold text-tcs-red-deep">{filtered.length}</p>
            <p className="text-sm font-bold text-ink break-words">{t.radarStatClusters}</p>
          </div>
          <div className="min-w-0 rounded-[16px] bg-verdict-danger-soft border border-tcs-red/40 p-3 text-center">
            <p className="text-2xl font-extrabold text-tcs-red-deep">{filtered.reduce((s, h) => s + h.report_count, 0)}</p>
            <p className="text-sm font-bold text-ink break-words">{t.radarStatReports}</p>
          </div>
          <div className="min-w-0 rounded-[16px] bg-surface border border-border p-3 text-center">
            <p className="text-2xl font-extrabold text-tcs-blue">{filteredRegionCount}</p>
            <p className="text-sm font-bold text-slate-600 break-words">{t.radarStatCantons}</p>
          </div>
        </div>
      )}

      {/* Active temporary provider alerts (PRD FR-5.4) */}
      {providerAlerts.length > 0 && (
        <div className="space-y-2">
          <h3 className="flex items-center gap-2 font-extrabold text-verdict-caution-deep">
            <Megaphone size={20} className="flex-shrink-0" /> {t.providerAlertsTitle}
          </h3>
          {providerAlerts.map((a) => (
            <div
              key={a.id}
              className={`rounded-[16px] border border-border border-l-4 p-4 ${
                a.severity === 'high'
                  ? 'bg-verdict-danger-soft border-l-tcs-red'
                  : a.severity === 'warning'
                    ? 'bg-verdict-caution-soft border-l-tcs-yellow'
                    : 'bg-surface border-l-tcs-blue'
              }`}
            >
              <p className="font-bold text-ink">{a.provider_name}</p>
              <p className="mt-1 text-sm font-medium text-slate-700 leading-snug">{a.reason}</p>
              <p className="mt-2 text-sm font-semibold text-slate-600">
                {t.providerAlertExpiry}: {new Date(a.expires_at).toLocaleDateString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          ))}
        </div>
      )}

      {hits === null && (
        <div className="rounded-[20px] bg-surface border border-border p-6 text-center" role="status" aria-live="polite">
          <RadarIcon className="mx-auto animate-spin text-tcs-blue" size={28} />
          <p className="mt-3 text-sm font-bold text-slate-600">{t.radarLoading}</p>
        </div>
      )}

      {showError && (
        <div className="rounded-[20px] bg-verdict-caution-soft border border-border border-l-4 border-l-tcs-yellow p-5" role="alert">
          <div className="flex items-start gap-3">
            <TriangleAlert size={24} className="text-verdict-caution-deep flex-shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="font-extrabold text-verdict-caution-deep">{t.radarError}</p>
              {!isOffline && (
                <button
                  onClick={() => void load()}
                  className="mt-3 rounded-[12px] border-2 border-tcs-blue bg-tcs-yellow text-ink font-bold px-4 py-2.5 text-sm hover:bg-tcs-yellow-hover active:scale-[0.98] transition"
                >
                  {t.radarRefresh}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {hits !== null && !showError && (
        <div className="space-y-2">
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
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 px-1 text-sm font-semibold text-slate-600">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-tcs-red" />{t.radarMapLegendAlert}</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-tcs-blue" />{t.radarMapLegendSafe}</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-border border border-slate-400" />{t.radarMapLegendUncovered}</span>
          </div>
        </div>
      )}

      {/* Filters: compact labeled selects replacing 15 simultaneous pills */}
      {hits !== null && activeRegions.length > 0 && (
        <div className="rounded-[20px] bg-surface border border-border p-4 space-y-3">
          <p className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-slate-600">
            <Filter size={14} className="text-tcs-blue flex-shrink-0" /> {t.radarFilters}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="radar-filter-region" className="block mb-1 text-sm font-bold text-ink">
                {t.radarFilterRegion}
              </label>
              <select
                id="radar-filter-region"
                value={regionFilter ?? ''}
                onChange={(e) => setRegionFilter(e.target.value || null)}
                className="w-full rounded-[12px] border-2 border-border bg-surface px-3 py-2.5 text-base font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-tcs-blue"
              >
                <option value="">{t.radarFilterAll}</option>
                {activeRegions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.labels[lang]} · {countsByRegion[r.id]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="radar-filter-kind" className="block mb-1 text-sm font-bold text-ink">
                {t.radarFilterKind}
              </label>
              <select
                id="radar-filter-kind"
                value={kindFilter}
                onChange={(e) => setKindFilter(e.target.value as KindFilter)}
                className="w-full rounded-[12px] border-2 border-border bg-surface px-3 py-2.5 text-base font-semibold text-ink focus:outline-none focus:ring-2 focus:ring-tcs-blue"
              >
                <option value="all">{t.radarFilterAnyKind}</option>
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {kindLabel(k)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="text-sm font-semibold text-slate-600">{t.radarCountLegend}</p>
        </div>
      )}

      {hits !== null && visible.length > 0 && filtered.length === 0 && (
        <div className="rounded-[20px] bg-surface border border-dashed border-slate-300 p-6 text-center text-slate-600 font-semibold leading-snug">
          {t.radarFilterEmpty}
        </div>
      )}

      {showEmpty && (
        <div className="rounded-[20px] bg-surface border border-dashed border-slate-300 p-6 text-center text-slate-600 font-semibold leading-snug">
          {t.radarEmpty}
        </div>
      )}

      {filtered.map((h) => {
        const regionName = REGIONS.find((r) => r.id === h.region);
        const regionLabel = regionName ? regionName.labels[lang] : null;
        const headline = regionLabel
          ? fill(t.radarHitHeadline, { count: String(h.report_count), region: regionLabel })
          : fill(t.radarHitHeadlineAny, { count: String(h.report_count) });
        const kindText = kindLabel(h.artifact_kind);
        const summary = summaries[h.artifact_hash] || fill(t.radarFallbackSummary, { kind: kindText });
        const when = fmtWhen(h.last_reported_at);
        return (
          <div key={h.artifact_hash} className="rounded-[20px] bg-surface border border-border border-l-4 border-l-tcs-red p-5">
            <div className="flex items-start gap-3">
              <OctagonX size={24} className="text-tcs-red flex-shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-lg font-extrabold text-ink leading-snug">{headline}</p>
                <p className="mt-1.5 text-base text-slate-700 leading-snug text-pretty">{summary}</p>
                <p className="mt-2 text-sm font-semibold text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>
                    {kindText}
                    {when ? ` · ${t.radarHitLastReported.replace('{when}', when)}` : ''}
                  </span>
                  {h.region && spikingRegions.has(h.region) && (
                    <span className="inline-flex items-center rounded-[8px] bg-verdict-danger-soft text-tcs-red-deep border border-tcs-red/40 px-2 py-0.5 text-sm font-bold">
                      <TrendingUp size={12} className="mr-1 flex-shrink-0" />{t.spikeBadge}
                    </span>
                  )}
                </p>
                <button
                  onClick={() => navigate(`/${lang}/scan?radar=${h.artifact_hash}`)}
                  className="mt-3 rounded-[12px] border-2 border-tcs-blue bg-tcs-yellow text-ink font-bold px-4 py-2.5 text-sm hover:bg-tcs-yellow-hover active:scale-[0.98] transition"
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

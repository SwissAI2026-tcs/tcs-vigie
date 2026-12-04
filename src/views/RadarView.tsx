import { useEffect, useState } from 'react';
import { Radar as RadarIcon, Info, ShieldAlert } from 'lucide-react';
import type { Lang } from '../lib/i18n';
import type { Dict } from '../lib/i18n';
import { REGIONS } from '../lib/privacy';
import { supabase } from '../lib/supabase';
import type { RadarHit } from '../lib/radar';
import SwitzerlandMap from '../components/SwitzerlandMap';

export default function RadarView({ lang, t }: { lang: Lang; t: Dict }) {
  const [hits, setHits] = useState<RadarHit[] | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const { data, error } = await supabase
          .from('radar_summary')
          .select('*')
          .gte('report_count', 3)
          .order('last_reported_at', { ascending: false })
          .limit(20);
        if (alive) setHits(error ? [] : (data || []) as RadarHit[]);
      } catch {
        if (alive) setHits([]);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const visible = (hits || []).filter((h) => h.report_count >= 3);

  // Distinct reported artifacts per region — each already passed the k >= 3 check.
  const countsByRegion = visible.reduce<Record<string, number>>((acc, h) => {
    if (h.region) acc[h.region] = (acc[h.region] || 0) + 1;
    return acc;
  }, {});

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
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

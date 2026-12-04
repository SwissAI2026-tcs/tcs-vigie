import type { Lang } from '../lib/i18n';
import { REGIONS } from '../lib/privacy';

interface Props {
  lang: Lang;
  // region id -> number of distinct reported artifacts (k >= 3 each)
  counts: Record<string, number>;
}

// Simplified Switzerland outline, traced as [lon, lat] points (clockwise from Geneva).
const OUTLINE: [number, number][] = [
  [6.05, 45.95], [5.98, 46.2], [6.1, 46.4], [6.45, 46.45], [6.5, 46.75],
  [6.35, 47.0], [6.75, 47.25], [7.0, 47.45], [7.3, 47.55], [7.6, 47.6],
  [7.85, 47.6], [8.15, 47.75], [8.45, 47.65], [8.75, 47.75], [9.1, 47.65],
  [9.6, 47.55], [9.9, 47.5], [10.45, 47.4], [10.5, 47.15], [10.15, 47.0],
  [10.45, 46.85], [10.15, 46.75], [10.05, 46.55], [9.85, 46.5], [9.45, 46.35],
  [9.05, 45.85], [8.7, 45.95], [8.3, 45.95], [7.85, 45.95], [7.5, 45.9],
  [7.1, 45.95], [6.85, 46.1], [6.6, 46.05],
];

// Approximate canton centroids for the regions the app collects.
const CENTROIDS: Record<string, [number, number]> = {
  geneve: [6.15, 46.2],
  vaud: [6.65, 46.6],
  valais: [7.5, 46.3],
  berne: [7.65, 46.85],
  fribourg: [7.15, 46.75],
  neuchatel: [6.8, 47.05],
  ticino: [8.8, 46.3],
  zurich: [8.65, 47.4],
};

const W = 460;
const H = 300;
const LON_MIN = 5.9;
const LON_MAX = 10.55;
const LAT_MIN = 45.8;
const LAT_MAX = 47.85;

function project(lon: number, lat: number): [number, number] {
  return [
    ((lon - LON_MIN) / (LON_MAX - LON_MIN)) * W,
    ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * H,
  ];
}

const outlinePath =
  'M' + OUTLINE.map(([lon, lat]) => project(lon, lat).map((v) => v.toFixed(1)).join(',')).join(' L') + ' Z';

export default function SwitzerlandMap({ lang, counts }: Props) {
  const markers = Object.entries(counts)
    .map(([id, count]) => {
      const region = REGIONS.find((r) => r.id === id);
      const centroid = CENTROIDS[id];
      if (!region || !centroid) return null;
      return { id, count, label: region.labels[lang], xy: project(centroid[0], centroid[1]) };
    })
    .filter((m): m is NonNullable<typeof m> => m !== null)
    .sort((a, b) => b.count - a.count);

  const max = Math.max(1, ...markers.map((m) => m.count));

  return (
    <div className="rounded-2xl bg-white border-2 border-slate-200 p-4">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Map of Switzerland with alert locations">
        <path d={outlinePath} fill="#eef4f7" stroke="#1b5976" strokeWidth="2" strokeLinejoin="round" />
        {markers.map((m) => {
          const r = 8 + (m.count / max) * 14;
          return (
            <g key={m.id}>
              <circle cx={m.xy[0]} cy={m.xy[1]} r={r + 6} fill="rgba(220,38,38,0.15)" className="pulse-ring" />
              <circle cx={m.xy[0]} cy={m.xy[1]} r={r} fill="#dc2626" stroke="#fff" strokeWidth="2.5" />
              <text
                x={m.xy[0]}
                y={m.xy[1] - r - 7}
                textAnchor="middle"
                fontSize="15"
                fontWeight="800"
                fill="#7f1d1d"
                stroke="#fff"
                strokeWidth="3"
                paintOrder="stroke"
              >
                {m.label} · {m.count}
              </text>
            </g>
          );
        })}
        {!markers.length && (
          <text x={W / 2} y={H / 2} textAnchor="middle" fontSize="16" fontWeight="600" fill="#64748b">
            CH
          </text>
        )}
      </svg>
    </div>
  );
}

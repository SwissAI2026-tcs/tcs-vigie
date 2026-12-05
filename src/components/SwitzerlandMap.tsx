import type { Lang } from '../lib/i18n';
import { REGIONS } from '../lib/privacy';

interface Props {
  lang: Lang;
  // Localized accessible name for the map image.
  mapLabel?: string;
  // Localized status words used in marker labels/tooltips.
  safeLabel?: string;
  uncoveredLabel?: string;
  // region id -> total reports in active clusters (k >= 3 each)
  counts: Record<string, number>;
  // region id -> number of distinct active clusters
  clusters?: Record<string, number>;
  // region id -> active cluster count for the trend line
  selected?: string | null;
  onSelect?: (id: string | null) => void;
  // Admin-only: exact report locations (never shown in the public view).
  points?: { lat: number; lon: number; count: number }[];
  // Public radar: draw every canton (green = covered & quiet, grey = not
  // covered). Admin hotspot mode leaves this off to keep points readable.
  showCantonStates?: boolean;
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

// Approximate canton centroids. The 8 covered cantons (REGIONS) collect
// reports; the other 18 are drawn grey so users see the real coverage.
export const CENTROIDS: Record<string, [number, number]> = {
  geneve: [6.15, 46.2],
  vaud: [6.65, 46.6],
  valais: [7.5, 46.3],
  berne: [7.65, 46.85],
  fribourg: [7.15, 46.75],
  neuchatel: [6.8, 47.05],
  ticino: [8.8, 46.3],
  zurich: [8.65, 47.4],
  aargau: [8.1, 47.45],
  'appenzell-ausserrhoden': [9.42, 47.5],
  'appenzell-innerrhoden': [9.35, 47.33],
  'basel-landschaft': [7.75, 47.52],
  'basel-stadt': [7.6, 47.55],
  graubuenden: [9.55, 46.75],
  glarus: [9.08, 47.05],
  jura: [7.3, 47.35],
  luzern: [8.4, 47.05],
  nidwalden: [8.45, 46.95],
  obwalden: [8.3, 46.75],
  schaffhausen: [8.65, 47.7],
  schwyz: [8.85, 47.1],
  solothurn: [7.6, 47.35],
  'st-gallen': [9.35, 47.45],
  thurgau: [9.15, 47.6],
  uri: [8.65, 46.9],
  zug: [8.55, 47.15],
};

// Cantons outside the 8-region coverage, with localized names for labels and
// tooltips. Covered cantons reuse REGIONS labels instead.
const UNCOVERED_CANTONS: { id: string; labels: Record<Lang, string> }[] = [
  { id: 'aargau', labels: { fr: 'Argovie', de: 'Aargau', it: 'Argovia', en: 'Aargau', es: 'Argovia', rm: 'Argovia' } },
  { id: 'appenzell-ausserrhoden', labels: { fr: 'Appenzell Rhodes-Extérieures', de: 'Appenzell Ausserrhoden', it: 'Appenzello Esterno', en: 'Appenzell Ausserrhoden', es: 'Appenzell Exterior', rm: 'Appenzell Aussen' } },
  { id: 'appenzell-innerrhoden', labels: { fr: 'Appenzell Rhodes-Intérieures', de: 'Appenzell Innerrhoden', it: 'Appenzello Interno', en: 'Appenzell Innerrhoden', es: 'Appenzell Interior', rm: 'Appenzell Intern' } },
  { id: 'basel-landschaft', labels: { fr: 'Bâle-Campagne', de: 'Basel-Landschaft', it: 'Basilea-Campagna', en: 'Basel-Landschaft', es: 'Basilea-Campaña', rm: 'Basilea-Chasa' } },
  { id: 'basel-stadt', labels: { fr: 'Bâle-Ville', de: 'Basel-Stadt', it: 'Basilea-Città', en: 'Basel-Stadt', es: 'Basilea-Ciudad', rm: 'Basilea-Cità' } },
  { id: 'graubuenden', labels: { fr: 'Grisons', de: 'Graubünden', it: 'Grigioni', en: 'Grisons', es: 'Grisones', rm: 'Grischuns' } },
  { id: 'glarus', labels: { fr: 'Glaris', de: 'Glarus', it: 'Glarona', en: 'Glarus', es: 'Glaris', rm: 'Glaruna' } },
  { id: 'jura', labels: { fr: 'Jura', de: 'Jura', it: 'Giura', en: 'Jura', es: 'Jura', rm: 'Giura' } },
  { id: 'luzern', labels: { fr: 'Lucerne', de: 'Luzern', it: 'Lucerna', en: 'Lucerne', es: 'Lucerna', rm: 'Lucerna' } },
  { id: 'nidwalden', labels: { fr: 'Nidwald', de: 'Nidwalden', it: 'Nidvaldo', en: 'Nidwalden', es: 'Nidvaldo', rm: 'Nidwald' } },
  { id: 'obwalden', labels: { fr: 'Obwald', de: 'Obwalden', it: 'Obvaldo', en: 'Obwalden', es: 'Obwaldo', rm: 'Obwald' } },
  { id: 'schaffhausen', labels: { fr: 'Schaffhouse', de: 'Schaffhausen', it: 'Sciaffusa', en: 'Schaffhouse', es: 'Schaffhausen', rm: 'Schaffusa' } },
  { id: 'schwyz', labels: { fr: 'Schwyz', de: 'Schwyz', it: 'Svitto', en: 'Schwyz', es: 'Schwyz', rm: 'Schwyz' } },
  { id: 'solothurn', labels: { fr: 'Soleure', de: 'Solothurn', it: 'Soletta', en: 'Solothurn', es: 'Soleura', rm: 'Soloturn' } },
  { id: 'st-gallen', labels: { fr: 'Saint-Gall', de: 'St. Gallen', it: 'San Gallo', en: 'St. Gallen', es: 'San Galo', rm: 'San Gallo' } },
  { id: 'thurgau', labels: { fr: 'Thurgovie', de: 'Thurgau', it: 'Turgovia', en: 'Thurgau', es: 'Turgovia', rm: 'Turgovia' } },
  { id: 'uri', labels: { fr: 'Uri', de: 'Uri', it: 'Uri', en: 'Uri', es: 'Uri', rm: 'Uri' } },
  { id: 'zug', labels: { fr: 'Zoug', de: 'Zug', it: 'Zugo', en: 'Zug', es: 'Zug', rm: 'Zug' } },
];

const W = 460;
const H = 300;
const LON_MIN = 5.55;
const LON_MAX = 10.85;
const LAT_MIN = 45.65;
const LAT_MAX = 47.95;

const CANTON_CODE: Record<string, string> = {
  geneve: 'GE',
  vaud: 'VD',
  valais: 'VS',
  berne: 'BE',
  fribourg: 'FR',
  neuchatel: 'NE',
  ticino: 'TI',
  zurich: 'ZH',
};

function labelPlacement(id: string, r: number): { dx: number; dy: number; anchor: 'start' | 'middle' | 'end' } {
  switch (id) {
    case 'geneve':
      return { dx: r + 5, dy: 5, anchor: 'start' };
    case 'vaud':
      return { dx: -(r + 5), dy: 4, anchor: 'end' };
    case 'neuchatel':
      return { dx: -6, dy: -(r + 6), anchor: 'end' };
    case 'fribourg':
      return { dx: 2, dy: r + 14, anchor: 'middle' };
    case 'berne':
      return { dx: r + 5, dy: -6, anchor: 'start' };
    case 'valais':
    case 'ticino':
      return { dx: 0, dy: r + 14, anchor: 'middle' };
    case 'zurich':
    default:
      return { dx: 0, dy: -(r + 6), anchor: 'middle' };
  }
}

function project(lon: number, lat: number): [number, number] {
  return [
    ((lon - LON_MIN) / (LON_MAX - LON_MIN)) * W,
    ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * H,
  ];
}

const outlinePath =
  'M' + OUTLINE.map(([lon, lat]) => project(lon, lat).map((v) => v.toFixed(1)).join(',')).join(' L') + ' Z';

// Nearest collected region for an exact point (admin hotspot labelling).
export function nearestRegion(lat: number, lon: number): string | null {
  let best: string | null = null;
  let bestD = Infinity;
  for (const [id, [clon, clat]] of Object.entries(CENTROIDS)) {
    const d = (lat - clat) ** 2 + (lon - clon) ** 2;
    if (d < bestD) { bestD = d; best = id; }
  }
  return best;
}

type MarkerKind = 'alert' | 'safe' | 'uncovered';

interface Marker {
  id: string;
  label: string;
  xy: [number, number];
  kind: MarkerKind;
  count: number;
  clusterCount: number;
}

export default function SwitzerlandMap({ lang, mapLabel, safeLabel, uncoveredLabel, counts, clusters, selected, onSelect, points, showCantonStates }: Props) {
  const safeText = safeLabel || 'No alerts';
  const uncoveredText = uncoveredLabel || 'Not covered';

  const coveredMarkers: Marker[] = REGIONS.map((r) => {
    const count = counts[r.id] || 0;
    const centroid = CENTROIDS[r.id];
    return {
      id: r.id,
      label: r.labels[lang],
      xy: centroid ? project(centroid[0], centroid[1]) : ([0, 0] as [number, number]),
      kind: (count > 0 ? 'alert' : 'safe') as MarkerKind,
      count,
      clusterCount: clusters?.[r.id] || 0,
    };
  }).filter((m) => CENTROIDS[m.id] && (showCantonStates || m.kind === 'alert' || counts[m.id]));

  const uncoveredMarkers: Marker[] = showCantonStates
    ? UNCOVERED_CANTONS
        .filter((c) => CENTROIDS[c.id])
        .map((c) => ({
          id: c.id,
          label: c.labels[lang],
          xy: project(CENTROIDS[c.id][0], CENTROIDS[c.id][1]),
          kind: 'uncovered' as const,
          count: 0,
          clusterCount: 0,
        }))
    : [];

  // Paint order: grey coverage dots under everything, green safe cantons,
  // red alert markers on top.
  const markers = [...uncoveredMarkers, ...coveredMarkers.filter((m) => m.kind === 'safe'), ...coveredMarkers.filter((m) => m.kind === 'alert')];

  const alertCounts = coveredMarkers.filter((m) => m.kind === 'alert').map((m) => m.count);
  const max = Math.max(1, ...alertCounts);
  const maxPoints = Math.max(1, ...(points || []).map((p) => p.count));
  const interactive = Boolean(onSelect);

  return (
    <div className="rounded-lg bg-white border border-taupe-light p-4">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={mapLabel || 'Map of Switzerland'}>
        <path d={outlinePath} fill="#ede1cd" stroke="#a3977f" strokeWidth="2" strokeLinejoin="round" />
        {points?.map((p, i) => {
          const xy = project(p.lon, p.lat);
          const r = 4 + (p.count / maxPoints) * 10;
          return (
            <g key={`pt-${i}`}>
              <circle cx={xy[0]} cy={xy[1]} r={r + 4} fill="rgba(205,0,70,0.14)" />
              <circle cx={xy[0]} cy={xy[1]} r={r} fill="#cd0046" stroke="#ffffff" strokeWidth="1.5" />
            </g>
          );
        })}
        {markers.map((m) => {
          if (m.kind === 'uncovered') {
            return (
              <g key={m.id} aria-hidden="true">
                <circle cx={m.xy[0]} cy={m.xy[1]} r={4.5} fill="#d6cebc" stroke="#ffffff" strokeWidth="1.5" />
                <title>{`${m.label} — ${uncoveredText}`}</title>
              </g>
            );
          }

          const dim = selected && selected !== m.id;
          const isAlert = m.kind === 'alert';
          const r = isAlert ? 8 + (m.count / max) * 14 : 7;
          const toggle = () => onSelect?.(selected === m.id ? null : m.id);
          const statusText = isAlert ? `${m.count}` : safeText;
          const code = CANTON_CODE[m.id] || m.label;
          const off = labelPlacement(m.id, r);
          return (
            <g
              key={m.id}
              opacity={dim ? 0.3 : 1}
              className={interactive ? 'swiss-marker cursor-pointer' : undefined}
              role={interactive ? 'button' : undefined}
              tabIndex={interactive ? 0 : undefined}
              aria-label={interactive ? `${m.label} — ${statusText}` : undefined}
              aria-pressed={interactive ? selected === m.id : undefined}
              onClick={interactive ? toggle : undefined}
              onKeyDown={interactive ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
              } : undefined}
            >
              {interactive && (
                <circle
                  cx={m.xy[0]} cy={m.xy[1]} r={r + 9}
                  fill="none" stroke="#1b4d47" strokeWidth="3"
                  className="swiss-marker-focus"
                />
              )}
              {isAlert && (
                <circle
                  cx={m.xy[0]} cy={m.xy[1]} r={r + 6}
                  fill="rgba(205,0,70,0.14)"
                  className={selected === m.id ? 'pulse-ring' : undefined}
                />
              )}
              <circle
                cx={m.xy[0]} cy={m.xy[1]} r={r}
                fill={isAlert ? (selected === m.id ? '#a8003a' : '#cd0046') : (selected === m.id ? '#3a5717' : '#567f22')}
                stroke={selected === m.id ? '#ffeb00' : '#ffffff'}
                strokeWidth={selected === m.id ? 3.5 : 2.5}
              />
              <text
                x={m.xy[0] + off.dx}
                y={m.xy[1] + off.dy}
                textAnchor={off.anchor}
                fontSize={isAlert ? 13 : 11}
                fontWeight="800"
                fill={isAlert ? '#a8003a' : '#3a5717'}
                stroke="#ffffff"
                strokeWidth="3.5"
                paintOrder="stroke"
              >
                {isAlert ? `${code} · ${m.count}` : code}
              </text>
              <title>{isAlert ? `${m.label} — ${m.clusterCount} · ${m.count}` : `${m.label} — ${safeText}`}</title>
            </g>
          );
        })}
        {!markers.length && !points?.length && (
          <text x={W / 2} y={H / 2} textAnchor="middle" fontSize="16" fontWeight="600" fill="#575757">
            CH
          </text>
        )}
      </svg>
    </div>
  );
}

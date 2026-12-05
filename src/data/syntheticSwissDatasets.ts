// Synthetic Swiss reference datasets — fully invented, no real PII (PRD FR-1.2/1.3/1.4).
// Used by the forensic engine offline; mirrored by the admin Data Workbench seeds.

export type Sector = 'telecom' | 'utility' | 'municipal' | 'insurance' | 'health' | 'general';

export interface SwissBiller {
  iid: string; // 5-digit SIX Institution ID (synthetic)
  name: string;
  sector: Sector;
  ibanPrefix: string; // expected IBAN head (CHxx + bank prefix)
  amountRange: [number, number]; // typical CHF range for routine bills
}

export interface ParkingZone {
  id: string;
  zone: string;
  region: string; // matches REGIONS ids
  lat: number;
  lon: number;
  geohash: string; // coarse (5-char) reference
  officialDomains: string[];
  hourlyRate: number;
}

// ~30 common Swiss billers/entities (synthetic IIDs and amount baselines).
export const SWISS_BILLERS: SwissBiller[] = [
  { iid: '09000', name: 'Swiss Utilities AG', sector: 'utility', ibanPrefix: 'CH92090', amountRange: [60, 450] },
  { iid: '09001', name: 'Ville de Lausanne', sector: 'municipal', ibanPrefix: 'CH32090', amountRange: [20, 300] },
  { iid: '09002', name: 'Telecom Plus Digital SA', sector: 'telecom', ibanPrefix: 'CH21007', amountRange: [40, 160] },
  { iid: '09003', name: 'Canton de Vaud Impôts', sector: 'general', ibanPrefix: 'CH56048', amountRange: [300, 4000] },
  { iid: '09004', name: 'Assura Santé', sector: 'health', ibanPrefix: 'CH48027', amountRange: [150, 900] },
  { iid: '09005', name: 'Stadt Zürich Services', sector: 'municipal', ibanPrefix: 'CH10001', amountRange: [30, 500] },
  { iid: '09006', name: 'SBB Customer Billing', sector: 'general', ibanPrefix: 'CH09000', amountRange: [30, 350] },
  { iid: '09007', name: 'Gemeinde Bern Finanzen', sector: 'municipal', ibanPrefix: 'CH23048', amountRange: [25, 400] },
  { iid: '09008', name: 'Helvetia Assurance Auto', sector: 'insurance', ibanPrefix: 'CH67085', amountRange: [200, 1400] },
  { iid: '09009', name: 'Groupe E Électricité', sector: 'utility', ibanPrefix: 'CH53095', amountRange: [50, 380] },
  { iid: '09010', name: 'SIG Genève Services', sector: 'utility', ibanPrefix: 'CH34002', amountRange: [45, 350] },
  { iid: '09011', name: 'TCS Membership', sector: 'general', ibanPrefix: 'CH89019', amountRange: [40, 180] },
  { iid: '09012', name: 'PostFinance Card Services', sector: 'general', ibanPrefix: 'CH01001', amountRange: [20, 250] },
  { iid: '09013', name: 'City Parking Genève', sector: 'municipal', ibanPrefix: 'CH17033', amountRange: [10, 120] },
  { iid: '09014', name: 'Swisscom Billing Center', sector: 'telecom', ibanPrefix: 'CH33001', amountRange: [50, 300] },
  { iid: '09015', name: 'Hôpital Cantonal Fribourg', sector: 'health', ibanPrefix: 'CH76067', amountRange: [100, 2500] },
  { iid: '09016', name: 'Kanton Luzern Steuern', sector: 'general', ibanPrefix: 'CH22077', amountRange: [300, 4500] },
  { iid: '09017', name: 'Rega Swiss Air Ambulance', sector: 'general', ibanPrefix: 'CH50099', amountRange: [30, 120] },
  { iid: '09018', name: 'Mutuelle Vaudoise', sector: 'insurance', ibanPrefix: 'CH61043', amountRange: [150, 1100] },
  { iid: '09019', name: 'Zurich Versicherung Prämie', sector: 'insurance', ibanPrefix: 'CH99012', amountRange: [180, 1300] },
  { iid: '09020', name: 'IRT Services Genève', sector: 'general', ibanPrefix: 'CH44066', amountRange: [35, 220] },
  { iid: '09021', name: 'BKW Energie Facture', sector: 'utility', ibanPrefix: 'CH29059', amountRange: [55, 420] },
  { iid: '09022', name: 'Commune de Prilly', sector: 'municipal', ibanPrefix: 'CH13088', amountRange: [15, 200] },
  { iid: '09023', name: 'Klinik St. Anna Luzern', sector: 'health', ibanPrefix: 'CH55023', amountRange: [120, 2200] },
  { iid: '09024', name: 'Touring Club Suisse Factures', sector: 'general', ibanPrefix: 'CH72001', amountRange: [40, 600] },
  { iid: '09025', name: 'Ticino Energia SpA', sector: 'utility', ibanPrefix: 'CH41077', amountRange: [50, 400] },
  { iid: '09026', name: 'Stadt Winterthur Dienste', sector: 'municipal', ibanPrefix: 'CH83034', amountRange: [25, 350] },
  { iid: '09027', name: 'Vitalpina Assurance Compl.', sector: 'insurance', ibanPrefix: 'CH12091', amountRange: [60, 400] },
  { iid: '09028', name: 'Orange Bleue Telecom CH', sector: 'telecom', ibanPrefix: 'CH66021', amountRange: [35, 150] },
  { iid: '09029', name: 'Meier Parking AG', sector: 'municipal', ibanPrefix: 'CH44300', amountRange: [10, 90] },
];

// Parking/payment zones (PRD FR-1.4) — coarse geohash references for GPS checks.
export const PARKING_ZONES: ParkingZone[] = [
  { id: 'lausanne-flon', zone: 'Lausanne Flon', region: 'vaud', lat: 46.5197, lon: 6.6323, geohash: 'u0k28', officialDomains: ['paybyphone.ch', 'parkingpay.ch'], hourlyRate: 3.5 },
  { id: 'lausanne-ouest', zone: 'Lausanne Ouest', region: 'vaud', lat: 46.5380, lon: 6.5900, geohash: 'u0k2c', officialDomains: ['paybyphone.ch', 'easypark.ch'], hourlyRate: 2.8 },
  { id: 'geneve-centre', zone: 'Genève Centre', region: 'geneve', lat: 46.2044, lon: 6.1432, geohash: 'u0hqj', officialDomains: ['parkingpay.ch', 'easypark.ch'], hourlyRate: 4.0 },
  { id: 'geneve-airport', zone: 'Genève Aéroport', region: 'geneve', lat: 46.2381, lon: 6.1089, geohash: 'u0hqm', officialDomains: ['easypark.ch'], hourlyRate: 5.0 },
  { id: 'zurich-hb', zone: 'Zürich HB', region: 'zurich', lat: 47.3779, lon: 8.5417, geohash: 'u0qj4', officialDomains: ['parkingpay.ch', 'sbb.ch'], hourlyRate: 5.5 },
  { id: 'bern-centre', zone: 'Bern Zentrum', region: 'berne', lat: 46.9480, lon: 7.4474, geohash: 'u0m2f', officialDomains: ['paybyphone.ch', 'sbb.ch'], hourlyRate: 3.2 },
  { id: 'basel-sbb', zone: 'Basel SBB', region: 'berne', lat: 47.5480, lon: 7.5886, geohash: 'u0mxu', officialDomains: ['parkingpay.ch'], hourlyRate: 3.0 },
  { id: 'fribourg-centre', zone: 'Fribourg Centre', region: 'fribourg', lat: 46.8065, lon: 7.1610, geohash: 'u0m7c', officialDomains: ['paybyphone.ch'], hourlyRate: 2.5 },
  { id: 'neuchatel-lac', zone: 'Neuchâtel Lac', region: 'neuchatel', lat: 46.9980, lon: 6.9310, geohash: 'u0kfd', officialDomains: ['easypark.ch'], hourlyRate: 2.4 },
  { id: 'sion-centre', zone: 'Sion Centre', region: 'valais', lat: 46.2331, lon: 7.3606, geohash: 'u0jzv', officialDomains: ['paybyphone.ch'], hourlyRate: 2.2 },
  { id: 'lugano-centre', zone: 'Lugano Centro', region: 'ticino', lat: 46.0037, lon: 8.9511, geohash: 'u0nk1', officialDomains: ['parkingpay.ch'], hourlyRate: 2.8 },
  { id: 'lucerne-hb', zone: 'Luzern HB', region: 'berne', lat: 47.0502, lon: 8.3093, geohash: 'u0mu0', officialDomains: ['parkingpay.ch', 'sbb.ch'], hourlyRate: 3.4 },
];

// Official Swiss payment/parking domains (PRD allowlist seed).
export const OFFICIAL_PAYMENT_DOMAINS = [
  'paybyphone.ch', 'parkingpay.ch', 'easypark.ch', 'twint.ch', 'post.ch', 'sbb.ch',
];

// Known Swiss brand/company domains for the offline PDF contact-domain
// lookalike check (issue #3). Complements OFFICIAL_PAYMENT_DOMAINS with major
// Swiss consumer brands; the last two are fictional demo-specimen brands
// (demo/README.md) so the demo PDFs exercise the lookalike path offline.
export const KNOWN_BRAND_DOMAINS = [
  ...OFFICIAL_PAYMENT_DOMAINS,
  ...PARKING_ZONES.flatMap((z) => z.officialDomains),
  'postfinance.ch', 'swisscom.ch', 'bluewin.ch', 'sunrise.ch', 'salt.ch',
  'ubs.com', 'raiffeisen.ch', 'migros.ch', 'coop.ch', 'digitec.ch', 'galaxus.ch',
  'tcs.ch', 'admin.ch',
  'mobileprovider.example', 'pay.parkleman.example',
];

// Amount z-score outlier check vs. the matched biller's sector/amount baseline (FR-1.3).
export function amountZScore(biller: SwissBiller, amount: number): number {
  const [lo, hi] = biller.amountRange;
  const mean = (lo + hi) / 2;
  const sd = Math.max((hi - lo) / 3.2, 1);
  return (amount - mean) / sd;
}

export function findBillerByIid(iid: string): SwissBiller | null {
  return SWISS_BILLERS.find((b) => b.iid === iid) || null;
}

export function findBillerByNameFragment(name: string): SwissBiller | null {
  const clean = name.toLowerCase().replace(/[^a-zà-ÿ ]/g, '').trim();
  if (!clean) return null;
  return SWISS_BILLERS.find((b) => {
    const bn = b.name.toLowerCase();
    const words = clean.split(/\s+/);
    return words.some((w) => w.length >= 4 && bn.includes(w));
  }) || null;
}

// Coarse geohash-ish match: distance in km between two coordinates.
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function findNearestZone(lat: number, lon: number): { zone: ParkingZone; distanceKm: number } | null {
  if (!PARKING_ZONES.length) return null;
  return PARKING_ZONES.map((z) => ({ zone: z, distanceKm: distanceKm(lat, lon, z.lat, z.lon) }))
    .sort((a, b) => a.distanceKm - b.distanceKm)[0];
}

// ~150 synthetic timestamped fraud events across channels/cantons (offline mirror
// of the DB seed). Used by the radar for trends when offline and by the workbench.
export interface SyntheticFraudEvent {
  kind: 'qr_bill' | 'parking_qr' | 'sms' | 'voice';
  region: string;
  artifactKey: string;
  daysAgo: number;
  risk: 'low' | 'uncertain' | 'high';
}

const CAMPAIGNS: Array<{ key: string; kind: SyntheticFraudEvent['kind']; region: string; risk: SyntheticFraudEvent['risk']; count: number }> = [
  { key: 'qr:CH4430000999123456789:MEIERPARKINGAG', kind: 'qr_bill', region: 'vaud', risk: 'high', count: 18 },
  { key: 'qr:CH9209000000912345678:SWISSUTILITESSA', kind: 'qr_bill', region: 'berne', risk: 'high', count: 16 },
  { key: 'qr:CH2100700011109998887:TELECOMPLUSDIGITAL', kind: 'qr_bill', region: 'zurich', risk: 'high', count: 14 },
  { key: 'qr:CH5604835012345678901:MAIRIEFACTURES', kind: 'qr_bill', region: 'geneve', risk: 'uncertain', count: 12 },
  { key: 'url:pay-lausanne-zonesecure.ch', kind: 'parking_qr', region: 'vaud', risk: 'high', count: 17 },
  { key: 'url:postfacture-paiementexpress.ch', kind: 'parking_qr', region: 'geneve', risk: 'high', count: 15 },
  { key: 'url:parkhere-zurichpay.ch', kind: 'parking_qr', region: 'zurich', risk: 'high', count: 13 },
  { key: 'url:twint-sicherheit-verifizieren.ch', kind: 'parking_qr', region: 'berne', risk: 'high', count: 11 },
  { key: 'msg:ch-3mobile-verify', kind: 'sms', region: 'ticino', risk: 'uncertain', count: 14 },
  { key: 'msg:customs-sms-refund', kind: 'sms', region: 'valais', risk: 'uncertain', count: 10 },
  { key: 'msg:vishing-bank-callback', kind: 'voice', region: 'fribourg', risk: 'high', count: 16 },
  { key: 'msg:vishing-police-fine', kind: 'voice', region: 'neuchatel', risk: 'high', count: 14 },
];

// Deterministic pseudo-random spread so the offline mirror is stable across reloads.
export const SYNTHETIC_FRAUD_EVENTS: SyntheticFraudEvent[] = CAMPAIGNS.flatMap((c, ci) =>
  Array.from({ length: c.count }, (_, i) => ({
    kind: c.kind,
    region: c.region,
    artifactKey: c.key,
    daysAgo: ((ci * 31 + i * 17) % 30) + 1,
    risk: c.risk,
  })),
);

// Initial temporary provider alerts (demo seeds — the admin console manages the live set).
export const DEMO_PROVIDER_ALERTS = [
  {
    provider_name: 'Parking Zone Lausanne Secure Pay',
    match_type: 'domain',
    match_value: 'pay-lausanne-zonesecure.ch',
    region: 'vaud',
    severity: 'high',
    reason: 'Signalements abus multiples sur ce domaine de paiement.',
    expires_at: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
    active: true,
  },
  {
    provider_name: 'Twint Vérification (campagne phishing)',
    match_type: 'domain',
    match_value: 'twint-sicherheit-verifizieren.ch',
    region: null,
    severity: 'warning',
    reason: 'Campagne de fausses vérifications Twint par QR.',
    expires_at: new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString(),
    active: true,
  },
];

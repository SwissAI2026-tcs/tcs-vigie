// Forensic & risk analysis engine (PRD FR-1.2 — FR-1.4, FR-2.2).
// Fully client-side and deterministic so it works offline in < 300 ms.
import { PARKING_ZONES, OFFICIAL_PAYMENT_DOMAINS, amountZScore, findBillerByNameFragment, findNearestZone } from '../data/syntheticSwissDatasets';
import { resolveBankByIid } from '../data/swissBanks';
import type { QrBillResult } from '../lib/qrBill';
import type { UrlCheckResult } from '../lib/urlCheck';
import { checkContactDomains } from '../lib/pdfSignals';

export type ForensicSeverity = 'high' | 'medium' | 'low' | 'good';

export interface ForensicFlag {
  id: string;
  severity: ForensicSeverity;
  detail?: string; // non-PII technical detail (entropy, distance, biller name)
}

export interface ForensicResult {
  flags: ForensicFlag[];
  matchedBiller: string | null;
  providerAlertMatches: number; // filled by caller from the active provider-alert list
}

// ---- QR-bill forensics -------------------------------------------------

// SIX IID lookup + biller amount baseline (FR-1.2, FR-1.3).
export function analyzeQrBillForensics(bill: QrBillResult): ForensicFlag[] {
  const flags: ForensicFlag[] = [];
  const { iban, creditorName, amount } = bill.fields;

  // 5-digit IID = bank prefix portion (positions 4-8 of the IBAN body).
  const iid = iban.slice(4, 9);
  const byName = findBillerByNameFragment(creditorName);

  // IID lookup covers CH and LI IBANs; concatenated (merged-bank) IIDs are
  // followed to the successor institution by resolveBankByIid.
  if (bill.fields.ibanValid && (iban.startsWith('CH') || iban.startsWith('LI'))) {
    const bank = /^\d+$/.test(iid) ? resolveBankByIid(iid) : null;
    if (bank) {
      flags.push({ id: 'bank_registered', severity: 'good', detail: bank.name });
    } else {
      flags.push({ id: 'iid_unknown', severity: 'medium', detail: iid });
    }
  }

  if (byName && amount !== null && amount > 0) {
    const z = amountZScore(byName, amount);
    if (z > 3.2) flags.push({ id: 'amount_outlier', severity: 'medium', detail: `${z.toFixed(1)}σ` });
  }

  // QR-IBAN paired with a foreign or unexpected country code.
  if (bill.fields.isQrIban && bill.fields.creditorCountry && bill.fields.creditorCountry !== 'CH' && bill.fields.creditorCountry !== 'LI') {
    flags.push({ id: 'qrr_country_mismatch', severity: 'medium', detail: bill.fields.creditorCountry });
  }

  return flags;
}

// ---- URL / parking quishing forensics ----------------------------------

export function shannonEntropy(text: string): number {
  if (!text.length) return 0;
  const freq = new Map<string, number>();
  for (const ch of text) freq.set(ch, (freq.get(ch) || 0) + 1);
  let h = 0;
  for (const count of freq.values()) {
    const p = count / text.length;
    h -= p * Math.log2(p);
  }
  return h;
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

function normalizedSimilarity(a: string, b: string): number {
  const max = Math.max(a.length, b.length);
  return max === 0 ? 1 : 1 - levenshtein(a, b) / max;
}

// Strip common confusable homoglyphs to their ASCII lookalike before comparing.
function foldHomoglyphs(text: string): string {
  return text
    .replace(/0/g, 'o').replace(/1/g, 'l').replace(/5/g, 's')
    .replace(/rn/g, 'm').replace(/\u0456/g, 'i').replace(/\u0430/g, 'a')
    .replace(/\u0435/g, 'e').replace(/\u0441/g, 'c').replace(/\u0440/g, 'p')
    .replace(/\u0445/g, 'x').replace(/\u0443/g, 'y');
}

export interface UrlForensicsInput {
  url: UrlCheckResult;
  gps?: { lat: number; lon: number } | null;
  isParkingish: boolean;
}

export function analyzeUrlForensics(input: UrlForensicsInput): ForensicFlag[] {
  const flags: ForensicFlag[] = [];
  const { url, gps, isParkingish } = input;
  const host = url.rootDomain || '';

  // Shannon entropy of the full host + path (random-looking unknown domains).
  // Skip for allowlisted domains because legitimate TWINT / parking QR URLs
  // carry opaque session/paylink tokens in their path or query string.
  if (!url.onAllowlist) {
    const entropy = shannonEntropy(host + (url.url.split(host)[1] || ''));
    if (entropy > 4.2) {
      flags.push({ id: 'entropy_high', severity: 'medium', detail: entropy.toFixed(2) });
    }
  }

  // Punycode / homoglyph detection.
  if (host.includes('xn--')) {
    flags.push({ id: 'homoglyph', severity: 'high' });
  }
  if (!url.onAllowlist) {
    const folded = foldHomoglyphs(host);
    const official = [...OFFICIAL_PAYMENT_DOMAINS, ...PARKING_ZONES.flatMap((z) => z.officialDomains)];
    const close = official.find((d) => {
      const sim = normalizedSimilarity(folded, d);
      return sim >= 0.75 && sim < 1;
    });
    if (close) flags.push({ id: 'domain_similarity', severity: 'high', detail: close });
  }

  // Coarse GPS / parking-zone comparison (FR-1.4): the claimed operator domain
  // must match the zone the user is physically in.
  if (gps && isParkingish) {
    const near = findNearestZone(gps.lat, gps.lon);
    if (near && near.distanceKm <= 15 && !near.zone.officialDomains.includes(host)) {
      flags.push({ id: 'zone_mismatch', severity: 'medium', detail: `${near.distanceKm.toFixed(1)}km` });
    } else if (near && near.distanceKm <= 15 && near.zone.officialDomains.includes(host) && url.onAllowlist) {
      flags.push({ id: 'zone_match', severity: 'good', detail: near.zone.zone });
    }
  }

  return flags;
}

// ---- Text / voicemail persuasion signals (FR-2.2 coercion extraction) ----

const URGENCY_MARKERS = [
  /urgent/i, /imm[ée]diat/i, /sofort/i, /immediate/i, /within\s?\d{1,2}\s?(h|hours|heures|stunden)/i,
  /last\s?(chance|warning)/i, /derni[èe]re\s?(chance|alerte)/i, /letzte\s?mahnung/i,
  /expire/i, /abgelaufen/i, /expir[ée]/i, /suspend/i, /bloqu[ée]/i, /gesperrt/i,
  /final\s?(notice|reminder)/i, /action\s?requise/i, /sofortige\s?action/i,
];

const PAYMENT_PRESSURE_MARKERS = [
  /pay(?:ez|ment)?\s?(now|immediately|today)/i, /paiement\s?(immédiat|maintenant)/i,
  /bezahl(?:en)?\s?sie\s?jetzt/i, /fine/i, /amende/i, /busse/i, /penalty/i,
  /facture\s?impay[ée]e/i, /unpaid\s?invoice/i, /mahnung/i,
  /gift\s?card/i, /carte\s?cadeau/i, / prepaid\s?card/i,
  /revok[ei]/i, /r[ée]activer/i, /verif(?:y|izieren)/i,
];

export function analyzeTextPersuasion(text: string): ForensicFlag[] {
  const flags: ForensicFlag[] = [];
  let urgency = 0;
  for (const re of URGENCY_MARKERS) if (re.test(text)) urgency++;
  if (urgency >= 2) flags.push({ id: 'text_urgency', severity: 'high' });
  else if (urgency === 1) flags.push({ id: 'text_urgency', severity: 'low' });

  let pressure = 0;
  for (const re of PAYMENT_PRESSURE_MARKERS) if (re.test(text)) pressure++;
  if (pressure >= 2) flags.push({ id: 'text_payment_pressure', severity: 'high' });
  else if (pressure === 1) flags.push({ id: 'text_payment_pressure', severity: 'medium' });

  return flags;
}

// Sender-vs-link mismatch (PRD: "Claimed sender vs. link domain mismatch"):
// an SMS/letter claiming to be Post/SBB/TWINT/bank but linking elsewhere.
const CLAIMED_BRANDS: { pattern: RegExp; domains: string[] }[] = [
  { pattern: /la\s?poste|poste\s?ch|swiss\s?post|die\s?post|posta\b/i, domains: ['post.ch'] },
  { pattern: /\bsbb\b|cff\b|ffs\b/i, domains: ['sbb.ch'] },
  { pattern: /\btwint\b/i, domains: ['twint.ch'] },
  { pattern: /postfinance/i, domains: ['postfinance.ch'] },
  { pattern: /\bubs\b/i, domains: ['ubs.com'] },
  { pattern: /raiffeisen/i, domains: ['raiffeisen.ch'] },
];

export function analyzeSenderDomainMismatch(text: string, rootDomain: string | null): ForensicFlag | null {
  if (!rootDomain) return null;
  const domain = rootDomain.toLowerCase();
  for (const brand of CLAIMED_BRANDS) {
    if (brand.pattern.test(text) && !brand.domains.some((d) => domain === d || domain.endsWith(`.${d}`))) {
      return { id: 'sender_domain_mismatch', severity: 'high' };
    }
  }
  return null;
}

// PDF contact-domain forensics (issue #3): domains found in the document's
// text are checked offline against active provider alerts (exact scam-feed
// match = high) and known Swiss brand domains (lookalike = medium).
export function analyzeContactDomainFlags(
  domains: readonly string[],
  alerts: readonly { match_type: string; match_value: string }[],
): ForensicFlag[] {
  const { scam, lookalike } = checkContactDomains(domains, alerts);
  const flags: ForensicFlag[] = [];
  for (const domain of scam) flags.push({ id: 'contact_domain_scam', severity: 'high', detail: domain });
  for (const domain of lookalike) flags.push({ id: 'contact_domain_lookalike', severity: 'medium', detail: domain });
  return flags;
}

// ---- Combined forensic entry point --------------------------------------

export interface ForensicInput {
  kind: 'qr_bill' | 'parking_url' | 'url' | 'sms' | 'voice' | 'text';
  qrBill?: QrBillResult | null;
  url?: UrlCheckResult | null;
  raw?: string;
  gps?: { lat: number; lon: number } | null;
  isParkingish?: boolean;
}

export function runForensics(input: ForensicInput): ForensicResult {
  let flags: ForensicFlag[] = [];
  let matchedBiller: string | null = null;

  if (input.kind === 'qr_bill' && input.qrBill) {
    flags = analyzeQrBillForensics(input.qrBill);
    matchedBiller = findBillerByNameFragment(input.qrBill.fields.creditorName)?.name || null;
  } else if ((input.kind === 'url' || input.kind === 'parking_url') && input.url) {
    flags = analyzeUrlForensics({ url: input.url, gps: input.gps || null, isParkingish: !!input.isParkingish });
  } else if (input.raw) {
    flags = analyzeTextPersuasion(input.raw);
    const mismatch = analyzeSenderDomainMismatch(input.raw, input.url?.rootDomain || null);
    if (mismatch) flags.push(mismatch);
  }

  return { flags, matchedBiller, providerAlertMatches: 0 };
}

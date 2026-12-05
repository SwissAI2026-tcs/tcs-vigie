// Local PDF integrity & contact-domain signals (issue #3) — pure functions,
// no DOM/storage/network, so the same checks run in the browser and in the
// Node test runner. Ported from the qrcatch reference implementation.
import { KNOWN_BRAND_DOMAINS } from '../data/syntheticSwissDatasets';

export interface PdfInfoLike {
  CreationDate?: unknown;
  ModDate?: unknown;
  Producer?: unknown;
  Keywords?: unknown;
  Custom?: unknown;
  Specimen?: unknown;
  [key: string]: unknown;
}

/** XMP metadata as raw XML string or as pdf.js Metadata#getAll() map. */
export type XmpSource = string | Record<string, unknown> | null | undefined;

export const EDIT_DATE_THRESHOLD_MS = 60 * 60 * 1000;

function textValue(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string').join('; ').trim();
  }
  return '';
}

function normaliseSpace(value: string): string {
  // eslint-disable-next-line no-control-regex -- stripping C0 controls is intentional
  return value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/** Read a simple XML element by local name, ignoring its namespace prefix. */
function xmpTagText(xmp: string, localName: string): string {
  const pattern = new RegExp(
    `<(?:[A-Za-z_][\\w.-]*:)?${localName}\\b[^>]*>([\\s\\S]*?)</(?:[A-Za-z_][\\w.-]*:)?${localName}>`,
    'i',
  );
  const match = pattern.exec(xmp);
  return match ? decodeXmlEntities(match[1].trim()) : '';
}

/**
 * XMP value lookup by local name ('Producer', 'Keywords', ...). Accepts raw
 * XMP XML or the map returned by pdf.js Metadata#getAll() (keys like
 * 'pdf:producer', 'xmp:modifydate').
 */
export function xmpText(xmp: XmpSource, localName: string): string {
  if (!xmp) return '';
  if (typeof xmp === 'string') return xmpTagText(xmp, localName);
  const target = localName.toLowerCase();
  for (const [key, value] of Object.entries(xmp)) {
    const lowered = key.toLowerCase();
    const local = lowered.includes(':') ? lowered.slice(lowered.lastIndexOf(':') + 1) : lowered;
    if (local !== target) continue;
    if (Array.isArray(value)) {
      return value.filter((item): item is string => typeof item === 'string').join('; ').trim();
    }
    return typeof value === 'string' ? value.trim() : String(value ?? '').trim();
  }
  return '';
}

function customValue(info: PdfInfoLike | null | undefined, key: string): unknown {
  if (!info) return undefined;
  const direct = info[key];
  if (direct !== undefined) return direct;
  const custom = info.Custom;
  if (custom instanceof Map) return custom.get(key);
  if (custom && typeof custom === 'object') {
    return (custom as Record<string, unknown>)[key];
  }
  return undefined;
}

function isTrueValue(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value !== 'string') return false;
  return ['true', 'yes', '1'].includes(value.trim().toLowerCase());
}

/** Count the PDF's saved revisions by their end-of-file markers. */
export function countPdfRevisions(bytes: Uint8Array): number {
  const marker = [0x25, 0x25, 0x45, 0x4f, 0x46]; // %%EOF
  let count = 0;
  for (let i = 0; i <= bytes.length - marker.length; i += 1) {
    let matches = true;
    for (let j = 0; j < marker.length; j += 1) {
      if (bytes[i + j] !== marker[j]) {
        matches = false;
        break;
      }
    }
    if (matches) count += 1;
  }
  return count;
}

/**
 * Parse a PDF date (`D:YYYYMMDDHHmmSS+HH'mm'`) or an ISO date into epoch ms.
 * The timezone offset is honoured (the old check ignored it). Missing or
 * malformed values return null and are never suspicious.
 */
export function parsePdfDate(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const source = value.trim();
  if (!source) return null;

  const pdf = /^D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?(Z|[+-])?(\d{2})?'?(\d{2})?'?/.exec(source);
  if (pdf) {
    const year = Number(pdf[1]);
    const month = pdf[2] ? Number(pdf[2]) : 1;
    const day = pdf[3] ? Number(pdf[3]) : 1;
    const hour = pdf[4] ? Number(pdf[4]) : 0;
    const minute = pdf[5] ? Number(pdf[5]) : 0;
    const second = pdf[6] ? Number(pdf[6]) : 0;
    if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
      return null;
    }
    let timestamp = Date.UTC(year, month - 1, day, hour, minute, second);
    const sign = pdf[7];
    if (sign === '+' || sign === '-') {
      const offsetHours = pdf[8] ? Number(pdf[8]) : 0;
      const offsetMinutes = pdf[9] ? Number(pdf[9]) : 0;
      if (offsetHours > 23 || offsetMinutes > 59) return null;
      const offset = (offsetHours * 60 + offsetMinutes) * 60_000;
      timestamp -= sign === '+' ? offset : -offset;
    }
    return Number.isFinite(timestamp) ? timestamp : null;
  }

  const parsed = Date.parse(source);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Neutral demo-specimen mark: never changes the verdict, only shown as a badge. */
export function hasSpecimenMark(info: PdfInfoLike | null | undefined, xmp: XmpSource): boolean {
  if (isTrueValue(customValue(info, 'Specimen'))) return true;
  const keywords = [textValue(info?.Keywords), xmpText(xmp, 'Keywords')]
    .filter(Boolean)
    .join('; ');
  return /\bSPECIMEN\b/i.test(keywords);
}

/**
 * Edit/tamper evidence flag ids, in stable order. Comparing the Info-dict
 * Producer against the XMP Producer catches post-creation edits that rewrite
 * only one metadata block, without flagging legitimate enterprise producers.
 */
export function pdfEditFlagIds(info: PdfInfoLike | null | undefined, xmp: XmpSource, revisionCount: number): string[] {
  const ids: string[] = [];
  if (revisionCount > 1) ids.push('pdf_eof_revisions');

  const created = parsePdfDate(info?.CreationDate);
  const modified = parsePdfDate(info?.ModDate);
  if (created !== null && modified !== null && modified - created >= EDIT_DATE_THRESHOLD_MS) {
    ids.push('modified_after_creation'); // id kept for compatibility
  }

  const infoProducer = normaliseSpace(textValue(info?.Producer));
  const xmpProducer = normaliseSpace(xmpText(xmp, 'Producer'));
  if (infoProducer && xmpProducer && infoProducer.toLowerCase() !== xmpProducer.toLowerCase()) {
    ids.push('pdf_producer_mismatch');
  }

  return ids;
}

// ---- Contact-domain forensics -------------------------------------------

const EMAIL_PATTERN =
  /[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63})/gi;
const URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s<>"'`]+/gi;

function hostFromUrl(raw: string): string | null {
  let value = raw.trim().replace(/[),.;:!?]+$/g, '');
  if (!value) return null;
  if (/^www\./i.test(value)) value = `https://${value}`;
  try {
    const host = new URL(value).hostname.toLowerCase().replace(/\.+$/, '');
    return host.includes('.') ? host : null;
  } catch {
    return null;
  }
}

/** Domains of email addresses and web links in PDF text, in first-seen order. */
export function extractContactDomains(text: string): string[] {
  const source = String(text ?? '');
  const domains: string[] = [];
  const seen = new Set<string>();

  function add(domain: string): void {
    const normalised = domain.trim().toLowerCase().replace(/^\.+|\.+$/g, '');
    if (!normalised || !normalised.includes('.')) return;
    if (seen.has(normalised)) return;
    seen.add(normalised);
    domains.push(normalised);
  }

  for (const match of source.matchAll(EMAIL_PATTERN)) {
    add(match[1]);
  }
  for (const match of source.matchAll(URL_PATTERN)) {
    const host = hostFromUrl(match[0]);
    if (host) add(host);
  }

  return domains;
}

function normaliseDomain(value: string): string {
  return String(value).trim().toLowerCase().replace(/\.+$/, '');
}

/** Exact domain or subdomain match. */
export function hostnameMatches(hostname: string, entry: string): boolean {
  const host = normaliseDomain(hostname);
  const domain = normaliseDomain(entry);
  if (!host || !domain) return false;
  return host === domain || host.endsWith(`.${domain}`);
}

// Confusable folding + Damerau-Levenshtein for lookalike detection
// (mirrors forensicAnalyzer's homoglyph folding, extended per qrcatch).
function lookalikeFold(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/rn/g, 'm')
    .replace(/vv/g, 'w')
    .replace(/0/g, 'o')
    .replace(/1/g, 'l')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/8/g, 'b')
    .replace(/9/g, 'g');
}

function damerauLevenshtein(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
      }
    }
  }
  return rows[a.length][b.length];
}

const GENERIC_DOMAIN_LABELS = new Set([
  'www', 'pay', 'payment', 'payments', 'login', 'app', 'my', 'portal', 'secure',
  'online', 'billing', 'invoice', 'checkout', 'shop', 'co', 'com', 'net', 'org',
  'gov', 'edu', 'ac', 'example', 'ch',
]);

function knownCompanyLabels(brandDomains: readonly string[]): string[] {
  const labels: string[] = [];
  for (const domain of brandDomains) {
    const host = normaliseDomain(domain).replace(/^www\./, '');
    const parts = host.split('.');
    for (const label of parts.slice(0, -1)) {
      if (!label || GENERIC_DOMAIN_LABELS.has(label)) continue;
      labels.push(label);
      const compact = label.replace(/[^a-z0-9]/g, '');
      if (compact && compact !== label && compact.length >= 3) labels.push(compact);
    }
  }
  return labels;
}

function suspectDomainLabels(hostname: string): string[] {
  const host = normaliseDomain(hostname).replace(/^www\./, '');
  const labels: string[] = [];
  for (const label of host.split('.')) {
    if (!label) continue;
    labels.push(label);
    const compact = label.replace(/[^a-z0-9]/g, '');
    if (compact && compact !== label) labels.push(compact);
    for (const word of label.split(/[^a-z0-9]+/)) {
      if (word) labels.push(word);
    }
  }
  return labels;
}

function isCloseCompanyLabel(suspect: string, known: string): boolean {
  const a = lookalikeFold(suspect).replace(/[^a-z0-9]/g, '');
  const b = lookalikeFold(known).replace(/[^a-z0-9]/g, '');
  if (!a || !b) return false;
  if (a === b) return true;
  if (b.length >= 4 && a.includes(b)) return true;
  return damerauLevenshtein(a, b) <= (b.length >= 4 ? 1 : 0);
}

function looksLikeKnownBrand(hostname: string, brandDomains: readonly string[]): boolean {
  const host = normaliseDomain(hostname);
  if (!host) return false;
  if (brandDomains.some((domain) => hostnameMatches(host, domain))) return false;

  const knownLabels = knownCompanyLabels(brandDomains);
  if (!knownLabels.length) return false;
  const suspectLabels = suspectDomainLabels(host);
  return knownLabels.some((known) => suspectLabels.some((suspect) => isCloseCompanyLabel(suspect, known)));
}

export interface ContactDomainAlert {
  match_type: string;
  match_value: string;
}

export interface ContactDomainMatches {
  /** Domains exactly matching an active provider alert (scam feed). */
  scam: string[];
  /** Domains imitating a known Swiss brand. */
  lookalike: string[];
}

/**
 * Check PDF contact domains offline: exact match against active provider
 * alerts (domain match_type) = scam; lookalike of a known Swiss brand domain
 * = medium signal.
 */
export function checkContactDomains(
  domains: readonly string[],
  alerts: readonly ContactDomainAlert[],
  brandDomains: readonly string[] = KNOWN_BRAND_DOMAINS,
): ContactDomainMatches {
  const flagged = alerts.filter((a) => a.match_type === 'domain').map((a) => a.match_value);
  const scam: string[] = [];
  const lookalike: string[] = [];

  for (const domain of domains) {
    const host = normaliseDomain(domain);
    if (!host) continue;
    if (flagged.some((entry) => hostnameMatches(host, entry))) {
      if (!scam.includes(host)) scam.push(host);
      continue;
    }
    if (looksLikeKnownBrand(host, brandDomains) && !lookalike.includes(host)) {
      lookalike.push(host);
    }
  }

  return { scam, lookalike };
}

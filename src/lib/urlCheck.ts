// Swiss parking / payment operator allowlist for offline quishing checks.
const ALLOWED_ROOT_DOMAINS = new Set([
  'parkingpay.ch',
  'paybyphone.ch',
  'parknow.ch',
  'twint.ch',
  'swissparking.ch',
  'indigo-parking.ch',
  'apcoa.ch',
  'parku.ch',
  'easypark.ch',
  'sbb.ch',
  'tcs.ch',
  'post.ch',
  'admin.ch',
  'swisscom.ch',
  'bluewin.ch',
  'postfinance.ch',
  'raiffeisen.ch',
  'ubs.com',
  'schoeller.ch',
  'circuitneo.ch',
  'helvetic-motion.ch',
  'parkcard.ch',
  'digitalparking.ch',
]);

const BRAND_KEYWORDS = ['parking', 'park', 'pay', 'twint', 'sbb', 'post', 'tcs', 'amende', 'busse', 'fine', 'parkhaeus'];

export interface UrlCheckResult {
  kind: 'url';
  url: string;
  rootDomain: string | null;
  isHttps: boolean;
  onAllowlist: boolean;
  looksLikeBrand: boolean;
  isShortener: boolean;
  flags: { id: string; severity: 'high' | 'medium' | 'low' }[];
}

const SHORTENERS = new Set([
  'bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'cutt.ly', 'shorturl.at', 'rebrand.ly', 'is.gd', 'buff.ly',
]);

function normalizeHost(host: string): string {
  return host.toLowerCase().replace(/^www\./, '');
}

function rootOf(host: string): string {
  const parts = host.split('.');
  if (parts.length <= 2) return parts.join('.');
  const twoLevelTlds = new Set(['co.uk', 'co.ch', 'com.ch', 'net.ch', 'org.ch']);
  const lastTwo = parts.slice(-2).join('.');
  if (twoLevelTlds.has(lastTwo) && parts.length >= 3) return parts.slice(-3).join('.');
  return lastTwo;
}

export function checkUrl(input: string): UrlCheckResult {
  const trimmed = input.trim();
  let url: URL | null = null;
  try {
    url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : 'http://' + trimmed);
  } catch {
    // fall through
  }

  const flags: UrlCheckResult['flags'] = [];
  if (!url || !url.hostname.includes('.')) {
    return {
      kind: 'url',
      url: trimmed,
      rootDomain: null,
      isHttps: false,
      onAllowlist: false,
      looksLikeBrand: false,
      isShortener: false,
      flags: [{ id: 'url_invalid', severity: 'high' }],
    };
  }

  const host = normalizeHost(url.hostname);
  const rootDomain = rootOf(host);
  const isHttps = url.protocol === 'https:';
  const onAllowlist = ALLOWED_ROOT_DOMAINS.has(rootDomain);
  const isShortener = SHORTENERS.has(rootDomain);
  const looksLikeBrand = BRAND_KEYWORDS.some((kw) => host.includes(kw)) && !onAllowlist;

  if (!onAllowlist) flags.push({ id: 'domain_unknown', severity: 'high' });
  if (looksLikeBrand) flags.push({ id: 'brand_lookalike', severity: 'high' });
  if (!isHttps) flags.push({ id: 'no_https', severity: 'medium' });
  if (isShortener) flags.push({ id: 'shortener', severity: 'medium' });
  if (isHttps && onAllowlist && !flags.length) {
    // no flags — trusted destination
  }
  if (url.port && url.port !== '443' && url.port !== '80') {
    flags.push({ id: 'odd_port', severity: 'medium' });
  }

  return {
    kind: 'url',
    url: trimmed,
    rootDomain,
    isHttps,
    onAllowlist,
    looksLikeBrand,
    isShortener,
    flags,
  };
}

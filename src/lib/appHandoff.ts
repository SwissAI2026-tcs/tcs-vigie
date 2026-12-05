import type { DecodedPayload } from './decode';
import type { RiskResult } from './risk';

export type AppCategory = 'payment' | 'parking';

export interface AppHandoffProvider {
  rootDomain: string;
  appName: string;
  category: AppCategory;
}

export interface AppHandoffTarget {
  provider: AppHandoffProvider;
  href: string;
  hostname: string;
}

export const APP_HANDOFF_PROVIDERS: Readonly<Record<string, AppHandoffProvider>> = {
  // Payment / banking
  'twint.ch': { rootDomain: 'twint.ch', appName: 'TWINT', category: 'payment' },
  'postfinance.ch': { rootDomain: 'postfinance.ch', appName: 'PostFinance', category: 'payment' },
  'raiffeisen.ch': { rootDomain: 'raiffeisen.ch', appName: 'Raiffeisen', category: 'payment' },
  'ubs.com': { rootDomain: 'ubs.com', appName: 'UBS', category: 'payment' },

  // Parking / mobility
  'parkingpay.ch': { rootDomain: 'parkingpay.ch', appName: 'Parkingpay', category: 'parking' },
  'paybyphone.ch': { rootDomain: 'paybyphone.ch', appName: 'PayByPhone', category: 'parking' },
  'easypark.ch': { rootDomain: 'easypark.ch', appName: 'EasyPark', category: 'parking' },
  'parknow.ch': { rootDomain: 'parknow.ch', appName: 'ParkNow', category: 'parking' },
  'parku.ch': { rootDomain: 'parku.ch', appName: 'ParkU', category: 'parking' },
  'swissparking.ch': { rootDomain: 'swissparking.ch', appName: 'SwissParking', category: 'parking' },
  'indigo-parking.ch': { rootDomain: 'indigo-parking.ch', appName: 'Indigo', category: 'parking' },
  'apcoa.ch': { rootDomain: 'apcoa.ch', appName: 'APCOA', category: 'parking' },
  'parkcard.ch': { rootDomain: 'parkcard.ch', appName: 'ParkCard', category: 'parking' },
  'digitalparking.ch': { rootDomain: 'digitalparking.ch', appName: 'Digitalparking', category: 'parking' },
  'sbb.ch': { rootDomain: 'sbb.ch', appName: 'SBB', category: 'parking' },
  'tcs.ch': { rootDomain: 'tcs.ch', appName: 'TCS', category: 'parking' },
  'schoeller.ch': { rootDomain: 'schoeller.ch', appName: 'Schoeller', category: 'parking' },
  'circuitneo.ch': { rootDomain: 'circuitneo.ch', appName: 'CircuitNeo', category: 'parking' },
  'helvetic-motion.ch': { rootDomain: 'helvetic-motion.ch', appName: 'Helvetic Motion', category: 'parking' },
};

/** Resolve an allowlisted payment or parking root domain to its app provider metadata. */
export function findAppHandoffProvider(rootDomain: string | null | undefined): AppHandoffProvider | null {
  if (!rootDomain) return null;
  const key = rootDomain.toLowerCase();
  return APP_HANDOFF_PROVIDERS[key] ?? null;
}

/**
 * Return a verified HTTPS app handoff target only when the scan is low risk,
 * free of medium/high warning reasons, and matches a pure allowlisted payment/parking URL.
 */
export function resolveAppHandoff(payload: DecodedPayload, risk: RiskResult): AppHandoffTarget | null {
  if (risk.tier !== 'low') return null;
  if (risk.reasons.some((r) => r.severity === 'high' || r.severity === 'medium')) return null;

  const { url } = payload;
  if (!url || !url.onAllowlist || !url.isHttps || url.isShortener) return null;
  if ((payload.kind !== 'url' && payload.kind !== 'parking_url') || payload.raw.trim() !== url.url.trim()) {
    return null;
  }

  const provider = findAppHandoffProvider(url.rootDomain);
  if (!provider) return null;

  let parsed: URL;
  try {
    parsed = new URL(url.url.trim());
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  if (parsed.port !== '' && parsed.port !== '443') return null;

  const hostname = parsed.hostname.toLowerCase();
  if (hostname !== provider.rootDomain && !hostname.endsWith(`.${provider.rootDomain}`)) {
    return null;
  }

  return {
    provider,
    href: parsed.href,
    hostname,
  };
}

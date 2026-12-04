import type { Lang } from './i18n';

export type ArtifactKind = 'qr_bill' | 'parking_url' | 'url' | 'sms' | 'voice' | 'text';

export interface RadarArtifact {
  kind: ArtifactKind;
  // Anonymized artifact key: never contains raw PII.
  artifactKey: string;
  rootDomain: string | null;
}

function normalizeName(name: string): string {
  return name
    .toUpperCase()
    .replace(/AG$|GMBH$|SA$|SARL$|SàRL$|LLC$|LTD$/g, '')
    .replace(/[^A-Z0-9]/g, '')
    .trim();
}

export function buildRadarArtifact(input: {
  kind: ArtifactKind;
  iban?: string;
  creditorName?: string;
  url?: string;
  rootDomain?: string | null;
  parkingZone?: string;
}): RadarArtifact {
  if (input.kind === 'qr_bill' && input.iban) {
    return {
      kind: input.kind,
      // Anonymized artifact = hashed creditor identity (IBAN + normalized name),
      // never the full bill — whole-bill hashes would stay pseudonymized.
      artifactKey: `qr:${normalizeName(input.iban)}:${normalizeName(input.creditorName || '')}`,
      rootDomain: null,
    };
  }
  if (input.kind === 'parking_url' || input.kind === 'url') {
    return {
      kind: input.kind,
      artifactKey: `url:${input.rootDomain || input.url || 'unknown'}`,
      rootDomain: input.rootDomain || null,
    };
  }
  if (input.kind === 'sms' || input.kind === 'voice' || input.kind === 'text') {
    return {
      kind: input.kind,
      artifactKey: `msg:${input.rootDomain || 'unknown'}`,
      rootDomain: input.rootDomain || null,
    };
  }
  return { kind: input.kind, artifactKey: 'unknown', rootDomain: null };
}

// Message-template skeleton for clustering scam variants: lowercase, URLs and
// phone numbers removed, digits collapsed to a placeholder, punctuation
// stripped. Reports with the same skeleton share one template hash, so
// re-worded variants of the same scam cluster together.
export function normalizeTemplateKey(text: string): string {
  const skeleton = text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\b[\+0][\d\s\.\-\(\)]{7,}\d\b/g, ' ')
    .replace(/\d+/g, '#')
    .replace(/[^a-z#\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return skeleton.slice(0, 300);
}

const REGIONS = [
  { id: 'vaud', labels: { fr: 'Vaud', de: 'Waadt', it: 'Vaud', en: 'Vaud', es: 'Vaud', rm: 'Vad' } },
  { id: 'geneve', labels: { fr: 'Genève', de: 'Genf', it: 'Ginevra', en: 'Geneva', es: 'Ginebra', rm: 'Genevra' } },
  { id: 'berne', labels: { fr: 'Berne', de: 'Bern', it: 'Berna', en: 'Bern', es: 'Berna', rm: 'Berna' } },
  { id: 'zurich', labels: { fr: 'Zurich', de: 'Zürich', it: 'Zurigo', en: 'Zurich', es: 'Zúrich', rm: 'Turitg' } },
  { id: 'fribourg', labels: { fr: 'Fribourg', de: 'Freiburg', it: 'Friburgo', en: 'Fribourg', es: 'Friburgo', rm: 'Friburg' } },
  { id: 'valais', labels: { fr: 'Valais', de: 'Wallis', it: 'Vallese', en: 'Valais', es: 'Valais', rm: 'Vallais' } },
  { id: 'neuchatel', labels: { fr: 'Neuchâtel', de: 'Neuenburg', it: 'Neuchâtel', en: 'Neuchâtel', es: 'Neuchâtel', rm: 'Neuchâtel' } },
  { id: 'ticino', labels: { fr: 'Ticino', de: 'Tessin', it: 'Ticino', en: 'Ticino', es: 'Tesino', rm: 'Tessin' } },
] as const;

export { REGIONS };

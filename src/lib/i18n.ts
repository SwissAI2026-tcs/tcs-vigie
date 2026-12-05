import { fr } from './locales/fr';
import { de } from './locales/de';
import { it } from './locales/it';
import { en } from './locales/en';
import { es } from './locales/es';
import { rm } from './locales/rm';
import type { Dict } from './locales/types';

export type Lang = 'fr' | 'de' | 'it' | 'en' | 'es' | 'rm';
export type { Dict };

export const LANGS: { id: Lang; label: string; voice: string }[] = [
  { id: 'fr', label: 'Français', voice: 'fr-CH' },
  { id: 'de', label: 'Deutsch', voice: 'de-CH' },
  { id: 'it', label: 'Italiano', voice: 'it-CH' },
  { id: 'en', label: 'English', voice: 'en-GB' },
  { id: 'es', label: 'Español', voice: 'es-ES' },
  { id: 'rm', label: 'Rumantsch', voice: 'de-CH' },
];

export const dict: Record<Lang, Dict> = { fr, de, it, en, es, rm };
export const LANG_IDS: Lang[] = ['fr', 'de', 'it', 'en', 'es', 'rm'];

// Maps a browser language tag (e.g. "fr-CH", "de-DE", "en-US") to a supported
// language. "gsw" (Schwizerdütsch) maps to German; Romansh tags (rm) map to
// Romansh. Falls back to French when no prefix matches.
export function detectLang(): Lang {
  if (typeof navigator === 'undefined') return 'fr';
  const candidates = [...navigator.languages || [], navigator.language].filter(Boolean) as string[];
  for (const tag of candidates) {
    const base = tag.toLowerCase().split('-')[0];
    if (base === 'fr' || base === 'de' || base === 'it' || base === 'en' || base === 'es' || base === 'rm') return base;
  }
  return 'fr';
}

// Formats a consent decidedAt 'YYYY-MM-DD' string in the active language.
// Parsed as local midnight so the day never shifts across timezones.
export function formatConsentDate(decidedAt: string, lang: Lang): string {
  try {
    return new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric' })
      .format(new Date(`${decidedAt}T00:00:00`));
  } catch {
    return decidedAt;
  }
}

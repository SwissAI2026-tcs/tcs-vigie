// Issue #7: freshness helpers for the offline threat snapshot, ported from
// qrcatch (src/lib/feedDate.ts). `savedAt`/`generatedAt` may be epoch ms or an
// ISO string depending on the caller.

function toTime(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const t = typeof value === 'number' ? value : Date.parse(value);
  return Number.isFinite(t) ? t : null;
}

/** "2 days ago" / "in 3 days" style label, localized via Intl.RelativeTimeFormat. */
export function relativeFeedDate(
  value: number | string,
  language: string,
  now = new Date(),
): string {
  const time = toTime(value);
  if (time === null) return '';
  const days = Math.round((time - now.getTime()) / (24 * 60 * 60 * 1000));
  const formatter = new Intl.RelativeTimeFormat(language, { numeric: 'auto' });
  return formatter.format(days, 'day');
}

/**
 * Localized "Threat lists updated {when}" label. Returns '' when there is no
 * snapshot so callers can simply not render anything.
 */
export function threatListsUpdatedLabel(
  savedAt: number | string | null,
  language: string,
  tr: (key: string) => string,
): string {
  if (toTime(savedAt) === null) return '';
  const when = relativeFeedDate(savedAt as number | string, language);
  if (!when) return '';
  return tr('threatListsUpdated').replace('{when}', when);
}

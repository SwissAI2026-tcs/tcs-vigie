/**
 * Local practice/gym progress: points, weekly streak, levels and badges.
 *
 * Everything here is stored only on the device (localStorage). Check
 * deduplication uses a one-way FNV-1a fingerprint of artifact fields
 * (kind + IBAN / root domain); bill content and PII are never stored.
 * Ported from qrcatch progress.js.
 */

export const PROGRESS_STORAGE_KEY = 'tcs-vigie.progress.v1';
export const CHECK_POINTS = 10;
export const GYM_POINTS = 20;
export const MAX_SCORED_CHECKS_PER_DAY = 5;
export const MAX_SEEN_CHECKS = 5000;
export const MAX_ACTIVITY_WEEKS = 60;

export const LEVELS = [
  { id: 'bronze', minPoints: 0 },
  { id: 'silver', minPoints: 200 },
  { id: 'gold', minPoints: 500 },
] as const;

export type LevelId = (typeof LEVELS)[number]['id'];

export const BADGES = [
  'first-check',
  'first-parking-qr',
  'first-pdf',
  'three-fakes',
  'four-week-streak',
] as const;

export type BadgeId = (typeof BADGES)[number];

export interface Progress {
  points: number;
  seenChecks: string[];
  scoredDay: string;
  scoredCount: number;
  correctAnswers: number;
  activityWeeks: string[];
  badges: BadgeId[];
}

export interface ScanResult {
  progress: Progress;
  scored: boolean;
  pointsAwarded: number;
  newBadges: BadgeId[];
  streak: number;
}

export interface GymResult {
  progress: Progress;
  pointsAwarded: number;
  newBadges: BadgeId[];
}

export function defaultProgress(): Progress {
  return {
    points: 0,
    seenChecks: [],
    scoredDay: '',
    scoredCount: 0,
    correctAnswers: 0,
    activityWeeks: [],
    badges: [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function wholeNumber(value: unknown, min: number, max: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : min;
  return Math.min(Math.max(n, min), max);
}

function validWeek(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-W\d{2}$/.test(value);
}

export function normalizeProgress(value: unknown): Progress {
  if (!isRecord(value)) return defaultProgress();

  const seenChecks = Array.isArray(value.seenChecks)
    ? value.seenChecks
        .filter((entry): entry is string => typeof entry === 'string' && /^[0-9a-f]{8,64}$/.test(entry))
        .slice(-MAX_SEEN_CHECKS)
    : [];

  const activityWeeks = Array.isArray(value.activityWeeks)
    ? [...new Set(value.activityWeeks.filter(validWeek))].slice(-MAX_ACTIVITY_WEEKS)
    : [];

  const badges = Array.isArray(value.badges)
    ? ([...new Set(value.badges.filter((b): b is BadgeId => typeof b === 'string' && (BADGES as readonly string[]).includes(b)))] as BadgeId[])
    : [];

  return {
    points: wholeNumber(value.points, 0, Number.MAX_SAFE_INTEGER),
    seenChecks,
    scoredDay:
      typeof value.scoredDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.scoredDay)
        ? value.scoredDay
        : '',
    scoredCount: wholeNumber(value.scoredCount, 0, MAX_SCORED_CHECKS_PER_DAY),
    correctAnswers: wholeNumber(value.correctAnswers, 0, Number.MAX_SAFE_INTEGER),
    activityWeeks,
    badges,
  };
}

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return defaultProgress();
    return normalizeProgress(JSON.parse(raw));
  } catch {
    return defaultProgress();
  }
}

export function getProgress(): Progress {
  return loadProgress();
}

export function saveProgress(progress: Progress): void {
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(normalizeProgress(progress)));
  } catch {
    // Blocked or full local storage must not stop the app.
  }
}

export function levelForPoints(points: number): LevelId {
  const value = wholeNumber(points, 0, Number.MAX_SAFE_INTEGER);
  let level: LevelId = LEVELS[0].id;
  for (const entry of LEVELS) {
    if (value >= entry.minPoints) level = entry.id;
  }
  return level;
}

export interface LevelDetails {
  id: LevelId;
  minPoints: number;
  nextId: LevelId | null;
  nextMinPoints: number | null;
  progress: number;
}

export function levelDetails(points: number): LevelDetails {
  const value = wholeNumber(points, 0, Number.MAX_SAFE_INTEGER);
  let index = 0;
  for (let i = 0; i < LEVELS.length; i += 1) {
    if (value >= LEVELS[i].minPoints) index = i;
  }
  const current = LEVELS[index];
  const next = LEVELS[index + 1] ?? null;
  const ratio = next ? (value - current.minPoints) / (next.minPoints - current.minPoints) : 1;
  return {
    id: current.id,
    minPoints: current.minPoints,
    nextId: next ? next.id : null,
    nextMinPoints: next ? next.minPoints : null,
    progress: Math.max(0, Math.min(1, ratio)),
  };
}

export function flameSize(streak: number): number {
  const value = wholeNumber(streak, 0, Number.MAX_SAFE_INTEGER);
  return 28 + Math.min(value, 8) * 3;
}

export function dayKey(date: Date = new Date()): string {
  const value = date instanceof Date ? date : new Date(date);
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function weekKey(date: Date = new Date()): string {
  const value = date instanceof Date ? new Date(date.getTime()) : new Date(date);
  const utc = new Date(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()));
  const weekday = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - weekday);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

function addDays(date: Date, days: number): Date {
  const value = new Date(date.getTime());
  value.setDate(value.getDate() + days);
  return value;
}

export function streakWeeks(weeks: string[], now: Date = new Date()): number {
  const set = new Set(Array.isArray(weeks) ? weeks : []);
  const current = weekKey(now);
  const previousDate = addDays(now, -7);
  const previous = weekKey(previousDate);

  let cursor: Date | null = null;
  if (set.has(current)) cursor = new Date(now.getTime());
  else if (set.has(previous)) cursor = previousDate;

  let count = 0;
  while (cursor && set.has(weekKey(cursor))) {
    count += 1;
    cursor = addDays(cursor, -7);
  }
  return count;
}

function hash32(text: string, seed: number): number {
  let hash = seed >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/**
 * A stable, one-way FNV-1a fingerprint for a scanned artifact. It is
 * deliberately not reversible and is the only thing stored for dedup.
 */
export function fingerprint(parts: string[]): string {
  const text = parts
    .map((part) => String(part ?? '').trim().toLowerCase())
    .join('');
  const first = hash32(text, 0x811c9dc5);
  const second = hash32(text, 0x9e3779b9);
  return (
    first.toString(16).padStart(8, '0') +
    second.toString(16).padStart(8, '0')
  );
}

function addBadges(progress: Progress, ids: BadgeId[]): { progress: Progress; added: BadgeId[] } {
  const added = ids.filter((id) => !progress.badges.includes(id));
  if (!added.length) return { progress, added: [] };
  return { progress: { ...progress, badges: [...progress.badges, ...added] }, added };
}

function touchActivityWeek(progress: Progress, now: Date): Progress {
  const week = weekKey(now);
  const activityWeeks = progress.activityWeeks.includes(week)
    ? progress.activityWeeks
    : [...progress.activityWeeks, week].slice(-MAX_ACTIVITY_WEEKS);
  return { ...progress, activityWeeks };
}

/**
 * Silent scoring for a completed scan. Awards +10 points for a unique
 * artifact fingerprint, deduplicated per day (max 5 scored checks/day) and
 * across all time via seenChecks. `kind` drives kind-specific badges:
 * 'parking_url' → first-parking-qr, 'pdf' → first-pdf.
 */
export function recordScan(parts: string[], kind?: string, now: Date = new Date()): ScanResult {
  let next = normalizeProgress(loadProgress());
  const today = dayKey(now);
  if (next.scoredDay !== today) {
    next = { ...next, scoredDay: today, scoredCount: 0 };
  }

  const checkId = fingerprint(parts);
  const isNew = !next.seenChecks.includes(checkId);
  let scored = false;
  let pointsAwarded = 0;

  if (isNew && next.scoredCount < MAX_SCORED_CHECKS_PER_DAY) {
    scored = true;
    pointsAwarded = CHECK_POINTS;
    next = {
      ...next,
      points: next.points + CHECK_POINTS,
      seenChecks: [...next.seenChecks, checkId].slice(-MAX_SEEN_CHECKS),
      scoredCount: next.scoredCount + 1,
    };
  }

  next = touchActivityWeek(next, now);

  const badgeIds: BadgeId[] = ['first-check'];
  if (kind === 'parking_url' || kind === 'parking') badgeIds.push('first-parking-qr');
  if (kind === 'pdf') badgeIds.push('first-pdf');
  if (streakWeeks(next.activityWeeks, now) >= 4) badgeIds.push('four-week-streak');
  const badges = addBadges(next, badgeIds);
  next = badges.progress;

  saveProgress(next);
  return {
    progress: next,
    scored,
    pointsAwarded,
    newBadges: badges.added,
    streak: streakWeeks(next.activityWeeks, now),
  };
}

/** +20 points for a correct Scam Gym answer; 'three-fakes' at 3 correct. */
export function recordGymAnswer(correct: boolean): GymResult {
  let next = normalizeProgress(loadProgress());
  if (!correct) {
    saveProgress(next);
    return { progress: next, pointsAwarded: 0, newBadges: [] };
  }

  next = {
    ...next,
    points: next.points + GYM_POINTS,
    correctAnswers: next.correctAnswers + 1,
  };
  const badges = addBadges(next, next.correctAnswers >= 3 ? ['three-fakes'] : []);
  next = badges.progress;
  saveProgress(next);
  return { progress: next, pointsAwarded: GYM_POINTS, newBadges: badges.added };
}

/**
 * Marks a completed gym session as weekly activity (guilt-free streak: any
 * completed drill counts, missed weeks simply break the chain — no penalty).
 */
export function completeGym(now: Date = new Date()): { progress: Progress; newBadges: BadgeId[]; streak: number } {
  let next = touchActivityWeek(normalizeProgress(loadProgress()), now);
  const streak = streakWeeks(next.activityWeeks, now);
  const badges = addBadges(next, streak >= 4 ? ['four-week-streak'] : []);
  next = badges.progress;
  saveProgress(next);
  return { progress: next, newBadges: badges.added, streak };
}

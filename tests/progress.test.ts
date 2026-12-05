import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installMemoryStorage } from './helpers';
import {
  BADGES,
  CHECK_POINTS,
  GYM_POINTS,
  MAX_SCORED_CHECKS_PER_DAY,
  PROGRESS_STORAGE_KEY,
  completeGym,
  dayKey,
  defaultProgress,
  fingerprint,
  flameSize,
  levelDetails,
  levelForPoints,
  loadProgress,
  normalizeProgress,
  recordGymAnswer,
  recordScan,
  saveProgress,
  streakWeeks,
  weekKey,
} from '../src/lib/progress';

const DAY = new Date(2026, 11, 2, 12, 0, 0); // 2026-12-02 local
const NEXT_DAY = new Date(2026, 11, 3, 12, 0, 0);

function daysBefore(date: Date, days: number): Date {
  const value = new Date(date.getTime());
  value.setDate(value.getDate() - days);
  return value;
}

function weeksBefore(date: Date, weeks: number): Date {
  return daysBefore(date, weeks * 7);
}

describe('progress storage', () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = installMemoryStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('defaults to empty progress when nothing is stored or JSON is broken', () => {
    expect(loadProgress()).toEqual(defaultProgress());
    store.set(PROGRESS_STORAGE_KEY, '{not json');
    expect(loadProgress()).toEqual(defaultProgress());
  });

  it('saves and reloads progress through localStorage', () => {
    const progress = recordGymAnswer(true).progress;
    saveProgress(progress);
    const loaded = loadProgress();
    expect(loaded.points).toBe(GYM_POINTS);
    expect(loaded.correctAnswers).toBe(1);
    expect(store.has(PROGRESS_STORAGE_KEY)).toBe(true);
  });
});

describe('normalizeProgress', () => {
  it('rejects non-objects and sanitises fields', () => {
    expect(normalizeProgress(null)).toEqual(defaultProgress());
    expect(normalizeProgress('x')).toEqual(defaultProgress());
    expect(normalizeProgress(42)).toEqual(defaultProgress());

    const normalised = normalizeProgress({
      points: -5,
      seenChecks: ['not-a-hash', '0123456789abcdef', '0123456789ABCDEF'],
      scoredDay: 'not-a-day',
      scoredCount: 99,
      correctAnswers: -3,
      activityWeeks: ['2026-W01', '2026-W01', 'bad', '2026-W02'],
      badges: ['first-pdf', 'nope', 'first-pdf'],
    });
    expect(normalised.points).toBe(0);
    expect(normalised.seenChecks).toEqual(['0123456789abcdef']);
    expect(normalised.scoredDay).toBe('');
    expect(normalised.scoredCount).toBe(MAX_SCORED_CHECKS_PER_DAY);
    expect(normalised.correctAnswers).toBe(0);
    expect(normalised.activityWeeks).toEqual(['2026-W01', '2026-W02']);
    expect(normalised.badges).toEqual(['first-pdf']);
  });
});

describe('fingerprint', () => {
  it('is stable, case/whitespace-insensitive, 16 hex chars, input-hidden', () => {
    const first = fingerprint(['CH9300762011623852957', 'Alpenstrom AG']);
    const same = fingerprint(['ch9300762011623852957 ', ' alpenstrom ag']);
    const other = fingerprint(['CH9300762011623852958', 'Alpenstrom AG']);
    expect(first).toBe(same);
    expect(first).not.toBe(other);
    expect(first).toMatch(/^[0-9a-f]{16}$/);
    expect(first).not.toContain('CH93');
  });
});

describe('dayKey / weekKey / streakWeeks', () => {
  it('formats local day keys and ISO week keys', () => {
    expect(dayKey(new Date(2026, 11, 5, 23, 59))).toBe('2026-12-05');
    expect(weekKey(new Date(2024, 0, 1))).toBe('2024-W01');
    expect(weekKey(new Date(2024, 11, 30))).toBe('2025-W01');
    expect(weekKey(DAY)).not.toBe(weekKey(weeksBefore(DAY, 1)));
  });

  it('counts consecutive weeks ending this or last week', () => {
    const weeks = [
      weekKey(weeksBefore(DAY, 3)),
      weekKey(weeksBefore(DAY, 2)),
      weekKey(weeksBefore(DAY, 1)),
    ];
    expect(streakWeeks(weeks, DAY)).toBe(3);

    const nextWeek = new Date(DAY.getTime());
    nextWeek.setDate(nextWeek.getDate() + 7);
    expect(streakWeeks(weeks, nextWeek)).toBe(0);
  });

  it('a missed week resets the streak quietly', () => {
    const weeks = [
      weekKey(weeksBefore(DAY, 4)),
      weekKey(weeksBefore(DAY, 3)),
      weekKey(weeksBefore(DAY, 2)),
    ];
    expect(streakWeeks(weeks, DAY)).toBe(0);
    expect(streakWeeks([], DAY)).toBe(0);
    expect(streakWeeks('junk' as unknown as string[], DAY)).toBe(0);
  });
});

describe('levels', () => {
  it('maps points to Bronze/Silver/Gold tiers', () => {
    expect(levelForPoints(0)).toBe('bronze');
    expect(levelForPoints(199)).toBe('bronze');
    expect(levelForPoints(200)).toBe('silver');
    expect(levelForPoints(499)).toBe('silver');
    expect(levelForPoints(500)).toBe('gold');
    expect(levelForPoints(5000)).toBe('gold');
  });

  it('computes level progress toward the next tier', () => {
    expect(levelDetails(0)).toEqual({
      id: 'bronze',
      minPoints: 0,
      nextId: 'silver',
      nextMinPoints: 200,
      progress: 0,
    });
    expect(levelDetails(100).progress).toBe(0.5);
    expect(levelDetails(200).progress).toBe(0);
    expect(levelDetails(350).progress).toBe(0.5);
    expect(levelDetails(500).progress).toBe(1);
    expect(levelDetails(500).nextId).toBeNull();
  });
});

describe('flameSize', () => {
  it('grows with the streak and caps at 8 weeks', () => {
    expect(flameSize(0)).toBe(28);
    expect(flameSize(4)).toBe(40);
    expect(flameSize(8)).toBe(52);
    expect(flameSize(100)).toBe(flameSize(8));
    expect(flameSize(4)).toBeGreaterThan(flameSize(1));
  });
});

describe('recordScan — quiet check points', () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = installMemoryStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('a new artifact scores +10 once; rescan scores nothing', () => {
    const parts = ['CH9300762011623852957', 'Alpenstrom AG', '128.50', 'CHF'];
    const first = recordScan(parts, 'qr_bill', DAY);
    expect(first.scored).toBe(true);
    expect(first.pointsAwarded).toBe(CHECK_POINTS);
    expect(first.progress.points).toBe(10);
    expect(first.progress.seenChecks).toHaveLength(1);
    expect(first.newBadges).toContain('first-check');

    const again = recordScan(parts, 'qr_bill', DAY);
    expect(again.scored).toBe(false);
    expect(again.pointsAwarded).toBe(0);
    expect(again.progress.points).toBe(10);
    expect(again.progress.seenChecks).toHaveLength(1);
  });

  it('caps at 5 scored checks per day; capped artifact can score next day', () => {
    let progress = defaultProgress();
    for (let i = 0; i < MAX_SCORED_CHECKS_PER_DAY; i += 1) {
      const result = recordScan([`bill-${i}`], 'qr_bill', DAY);
      expect(result.scored, `bill ${i}`).toBe(true);
      progress = result.progress;
    }
    expect(progress.points).toBe(50);

    const sixth = recordScan(['bill-5'], 'qr_bill', DAY);
    expect(sixth.scored).toBe(false);
    expect(sixth.progress.points).toBe(50);
    expect(sixth.progress.seenChecks).not.toContain(fingerprint(['bill-5']));

    const nextDay = recordScan(['bill-5'], 'qr_bill', NEXT_DAY);
    expect(nextDay.scored).toBe(true);
    expect(nextDay.progress.points).toBe(60);
  });

  it('kind drives first-parking-qr and first-pdf badges', () => {
    const parking = recordScan(['parkieren.example'], 'parking_url', DAY);
    expect(parking.progress.badges).toContain('first-parking-qr');
    expect(parking.newBadges).toContain('first-parking-qr');

    vi.unstubAllGlobals();
    store = installMemoryStorage();
    const pdf = recordScan(['doc.pdf'], 'pdf', DAY);
    expect(pdf.progress.badges).toContain('first-pdf');

    vi.unstubAllGlobals();
    store = installMemoryStorage();
    const plain = recordScan(['plain'], 'url', DAY);
    expect(plain.progress.badges).not.toContain('first-parking-qr');
    expect(plain.progress.badges).not.toContain('first-pdf');
  });

  it('never stores bill content — only fingerprints', () => {
    recordScan(['CH9300762011623852957', 'Alpenstrom AG', '128.50', 'CHF'], 'qr_bill', DAY);
    const stored = store.get(PROGRESS_STORAGE_KEY) ?? '';
    for (const value of ['CH9300762011623852957', 'Alpenstrom', '128.50', 'CHF']) {
      expect(stored).not.toContain(value);
    }
    expect(stored).toContain('seenChecks');
  });

  it('a scan marks the current activity week', () => {
    const result = recordScan(['bill'], 'qr_bill', DAY);
    expect(result.progress.activityWeeks).toEqual([weekKey(DAY)]);
  });
});

describe('recordGymAnswer', () => {
  beforeEach(() => {
    installMemoryStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('awards +20 for a correct answer and nothing for a wrong one', () => {
    const correct = recordGymAnswer(true);
    expect(correct.pointsAwarded).toBe(GYM_POINTS);
    expect(correct.progress.points).toBe(20);
    expect(correct.progress.correctAnswers).toBe(1);

    const wrong = recordGymAnswer(false);
    expect(wrong.pointsAwarded).toBe(0);
    expect(wrong.progress.points).toBe(20);
    expect(wrong.progress.correctAnswers).toBe(1);
  });

  it('unlocks three-fakes at 3 correct answers, once', () => {
    recordGymAnswer(true);
    recordGymAnswer(true);
    expect(loadProgress().badges).not.toContain('three-fakes');

    const third = recordGymAnswer(true);
    expect(third.progress.points).toBe(60);
    expect(third.newBadges).toEqual(['three-fakes']);

    const fourth = recordGymAnswer(true);
    expect(fourth.newBadges).toEqual([]);
    expect(fourth.progress.badges.filter((b) => b === 'three-fakes')).toHaveLength(1);
  });
});

describe('completeGym — weekly streak', () => {
  beforeEach(() => {
    installMemoryStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('marks the week and awards the four-week-streak badge at streak 4', () => {
    const seeded: ReturnType<typeof defaultProgress> = {
      ...defaultProgress(),
      activityWeeks: [
        weekKey(weeksBefore(DAY, 3)),
        weekKey(weeksBefore(DAY, 2)),
        weekKey(weeksBefore(DAY, 1)),
      ],
    };
    saveProgress(seeded);

    const result = completeGym(DAY);
    expect(result.streak).toBe(4);
    expect(result.newBadges).toContain('four-week-streak');
    expect(result.progress.badges).toContain('four-week-streak');
    expect(result.progress.points).toBe(0);
  });

  it('a fresh gym session starts a streak of 1', () => {
    const result = completeGym(DAY);
    expect(result.streak).toBe(1);
    expect(result.newBadges).toEqual([]);
    expect(result.progress.activityWeeks).toEqual([weekKey(DAY)]);
  });
});

describe('BADGES catalogue', () => {
  it('lists all five badges in order', () => {
    expect(BADGES).toEqual([
      'first-check',
      'first-parking-qr',
      'first-pdf',
      'three-fakes',
      'four-week-streak',
    ]);
  });
});

import { describe, expect, it } from 'vitest';
import { relativeFeedDate, threatListsUpdatedLabel } from '../src/lib/feedDate';

const NOW = new Date('2026-12-05T12:00:00Z');
const tr = (key: string) => (key === 'threatListsUpdated' ? 'Threat lists updated {when}.' : key);

describe('relativeFeedDate', () => {
  it('renders past and future dates relative to now', () => {
    expect(relativeFeedDate('2026-12-03T12:00:00Z', 'en', NOW)).toBe('2 days ago');
    expect(relativeFeedDate('2026-12-08T12:00:00Z', 'en', NOW)).toBe('in 3 days');
    expect(relativeFeedDate(NOW.getTime(), 'en', NOW)).toBe('today');
  });

  it('accepts epoch ms and ISO strings, returns "" for invalid input', () => {
    expect(relativeFeedDate(NOW.getTime() - 86400000, 'en', NOW)).toBe('yesterday');
    expect(relativeFeedDate('garbage', 'en', NOW)).toBe('');
  });
});

describe('threatListsUpdatedLabel', () => {
  it('interpolates the relative date into the translated template', () => {
    const label = threatListsUpdatedLabel('2026-12-03T12:00:00Z', 'en', tr);
    expect(label).toMatch(/^Threat lists updated .+\.$/);
    expect(label).not.toContain('{when}');
  });

  it('returns empty string when there is no snapshot', () => {
    expect(threatListsUpdatedLabel(null, 'en', tr)).toBe('');
    expect(threatListsUpdatedLabel('garbage', 'en', tr)).toBe('');
  });
});

import { describe, expect, it } from 'vitest';
import { findSwissBankByIid, resolveBankByIid } from '../src/data/swissBanks';

// NOTE: swissBanks.ts imports data/bankmaster_V3.csv via Vite's `?raw`
// suffix. Vitest handles `?raw` natively through the Vite pipeline, so the
// full Bankmaster dataset is exercised here against the real CSV.

describe('swissBanks — Bankmaster CSV (?raw import)', () => {
  it('resolves PostFinance by QR-IID 30000', () => {
    const bank = findSwissBankByIid('30000');
    expect(bank).not.toBeNull();
    expect(bank!.name).toContain('PostFinance');
  });

  it('pads short IIDs before lookup', () => {
    const bank = findSwissBankByIid('100');
    expect(bank).not.toBeNull();
    expect(bank!.iid).toBe('00100');
    expect(bank!.name).toContain('Nationalbank');
  });

  it('follows concatenated IIDs to the successor bank', () => {
    // Credit Suisse 4835 was merged into UBS (IID 230).
    const resolved = resolveBankByIid('4835');
    expect(resolved).not.toBeNull();
    expect(resolved!.name).toContain('UBS');
    expect(findSwissBankByIid('04835')!.name).toContain('UBS');
  });

  it('resolves Liechtenstein bank IIDs', () => {
    const resolved = resolveBankByIid('30172');
    expect(resolved).not.toBeNull();
    expect(resolved!.name).toContain('Landesbank');
  });

  it('returns null for unknown or malformed IIDs', () => {
    expect(findSwissBankByIid('00001')).toBeNull();
    expect(findSwissBankByIid('abc')).toBeNull();
    expect(findSwissBankByIid('123456')).toBeNull();
    expect(findSwissBankByIid('')).toBeNull();
    expect(resolveBankByIid('abc')).toBeNull();
  });
});

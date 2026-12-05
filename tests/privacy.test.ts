import { describe, expect, it } from 'vitest';
import { buildRadarArtifact, normalizeTemplateKey } from '../src/lib/privacy';

describe('buildRadarArtifact', () => {
  it('builds a qr_bill artifact key from IBAN + normalized creditor name', () => {
    const artifact = buildRadarArtifact({
      kind: 'qr_bill',
      iban: 'CH9300762011623852957',
      creditorName: 'Alpenstrom AG',
    });
    expect(artifact.kind).toBe('qr_bill');
    expect(artifact.artifactKey).toMatch(/^qr:CH9300762011623852957:ALPENSTROM$/);
    expect(artifact.rootDomain).toBeNull();
  });

  it('strips legal-form suffixes and punctuation from names', () => {
    const a = buildRadarArtifact({ kind: 'qr_bill', iban: 'CH123', creditorName: 'Muster AG' });
    const b = buildRadarArtifact({ kind: 'qr_bill', iban: 'CH123', creditorName: 'Muster GMBH' });
    expect(a.artifactKey).toBe(b.artifactKey);
  });

  it('builds url artifacts keyed on the root domain', () => {
    const artifact = buildRadarArtifact({
      kind: 'parking_url',
      url: 'https://pay.parknow.ch/zone1',
      rootDomain: 'parknow.ch',
    });
    expect(artifact.artifactKey).toBe('url:parknow.ch');
    expect(artifact.rootDomain).toBe('parknow.ch');
  });

  it('falls back to the raw url when no rootDomain is known', () => {
    const artifact = buildRadarArtifact({ kind: 'url', url: 'notaurl' });
    expect(artifact.artifactKey).toBe('url:notaurl');
    expect(artifact.rootDomain).toBeNull();
  });

  it('keys sms/voice/text artifacts on the embedded domain or unknown', () => {
    expect(buildRadarArtifact({ kind: 'sms', rootDomain: 'example.com' }).artifactKey).toBe(
      'msg:example.com',
    );
    expect(buildRadarArtifact({ kind: 'voice' }).artifactKey).toBe('msg:unknown');
    expect(buildRadarArtifact({ kind: 'text', rootDomain: null }).artifactKey).toBe('msg:unknown');
  });
});

describe('normalizeTemplateKey', () => {
  it('removes URLs, phone numbers and digits for clustering', () => {
    const key = normalizeTemplateKey(
      'Zahlen Sie 50.00 CHF bis 12.12. auf https://pay.example.ch/x oder 079 123 45 67',
    );
    expect(key).not.toContain('http');
    expect(key).not.toContain('example.ch');
    expect(key).not.toMatch(/\d/);
    expect(key.length).toBeGreaterThan(0);
  });

  it('produces the same skeleton for re-worded variants with different numbers', () => {
    const a = normalizeTemplateKey('Busse 80 CHF auf https://a.ch/1');
    const b = normalizeTemplateKey('Busse 120 CHF auf https://b.ch/2');
    // URLs removed entirely; digits collapse to '#'.
    expect(a).toBe(b);
  });

  it('truncates at 300 chars', () => {
    const key = normalizeTemplateKey('a'.repeat(500));
    expect(key.length).toBeLessThanOrEqual(300);
  });
});

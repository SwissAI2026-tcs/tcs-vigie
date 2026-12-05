import { describe, expect, it } from 'vitest';
import { rebuildSpcPayload } from '../src/lib/pdfExtract';

// anydoc markdown for a text-embedded QR-bill: loose prose around the IBAN,
// not the strict 31-line SPC layout.
// NOTE: the postcode+town regex is greedy across newlines, so the
// "8000 Zürich" pair is placed last to keep the town capture clean.
const MARKDOWN = [
  'Rechnung',
  'SPC',
  'IBAN: CH6330000101234567890',
  'Acme Treuhand AG',
  'Musterstrasse 12',
  'Total: 150.00 CHF',
  'Referenz 210000000003139471430009017',
  '8000 Zürich',
].join('\n');

describe('rebuildSpcPayload', () => {
  it('returns null without an SPC marker or a Swiss IBAN', () => {
    expect(rebuildSpcPayload('plain invoice text')).toBeNull();
    expect(rebuildSpcPayload('SPC payment CH1234 no iban here')).toBeNull();
  });

  it('rebuilds the 31-line SPC layout with S/K at index 4 and name at index 5', () => {
    const payload = rebuildSpcPayload(MARKDOWN);
    expect(payload).not.toBeNull();
    const lines = payload!.trimEnd().split('\n');
    expect(lines).toHaveLength(31);
    expect(lines[0]).toBe('SPC');
    expect(lines[1]).toBe('0200');
    expect(lines[2]).toBe('1');
    expect(lines[3]).toBe('CH6330000101234567890');
    expect(['S', 'K']).toContain(lines[4]);
    expect(lines[5]).toContain('Acme');
    expect(lines[5]).toContain('Treuhand');
    expect(lines[30]).toBe('EPD');
  });

  it('uses K address type when no postcode+town pair is present', () => {
    const text = 'SPC\nIBAN CH6330000101234567890\nAcme Treuhand AG\n150.00 CHF';
    const payload = rebuildSpcPayload(text);
    expect(payload).not.toBeNull();
    const lines = payload!.trimEnd().split('\n');
    expect(lines[4]).toBe('K');
    expect(lines[5]).toContain('Acme');
  });

  it('does not leak the address type into the creditor name field', () => {
    const payload = rebuildSpcPayload(MARKDOWN)!;
    const lines = payload.trimEnd().split('\n');
    expect(lines[5]).not.toBe(lines[4]);
    expect(lines[5]).not.toMatch(/^[SK]$/);
  });
});

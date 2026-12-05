import { describe, expect, it } from 'vitest';
import { decodePayload } from '../src/lib/decode';

// Minimal valid SPC payload (same fixture style as qrBill.test.ts).
const QR_IBAN = 'CH6330000101234567890';
const QRR = '210000000003139471430009017';

function validBill(): string {
  const arr = new Array<string>(31).fill('');
  arr[0] = 'SPC';
  arr[1] = '0200';
  arr[2] = '1';
  arr[3] = QR_IBAN;
  arr[4] = 'S';
  arr[5] = 'Acme Treuhand AG';
  arr[18] = '150.00';
  arr[19] = 'CHF';
  arr[27] = 'QRR';
  arr[28] = QRR;
  arr[30] = 'EPD';
  return arr.join('\n') + '\n';
}

describe('decodePayload', () => {
  it('returns null for empty/whitespace input', () => {
    expect(decodePayload('')).toBeNull();
    expect(decodePayload('   \n\t  ')).toBeNull();
  });

  it('classifies a Swiss QR bill as qr_bill', () => {
    const result = decodePayload(validBill());
    expect(result).not.toBeNull();
    expect(result!.kind).toBe('qr_bill');
    expect(result!.qrBill).not.toBeNull();
    expect(result!.url).toBeNull();
  });

  it('classifies a bare domain as url', () => {
    const result = decodePayload('example.com/some/page');
    expect(result!.kind).toBe('url');
    expect(result!.url!.rootDomain).toBe('example.com');
    expect(result!.qrBill).toBeNull();
  });

  it('classifies parking-ish URLs as parking_url', () => {
    const result = decodePayload('https://www.parknow.ch/zone-123');
    expect(result!.kind).toBe('parking_url');
    expect(result!.url!.rootDomain).toBe('parknow.ch');
    expect(result!.url!.onAllowlist).toBe(true);
  });

  it('keeps embedded links in SMS-like text and still checks the URL', () => {
    const result = decodePayload('Achtung Busse! Zahlen Sie unter https://pay.example-fine.ch/123');
    expect(result!.kind).toBe('parking_url'); // 'Busse' matches parkingish
    expect(result!.url).not.toBeNull();
    expect(result!.url!.rootDomain).toBe('example-fine.ch');
    expect(result!.raw).toContain('Achtung Busse!');
  });

  it('neutral embedded URL in text stays kind text', () => {
    const result = decodePayload('Klicken Sie hier: https://example.com/info für Details');
    expect(result!.kind).toBe('text');
    expect(result!.url!.rootDomain).toBe('example.com');
  });

  it('plain text without links is kind text with no checks', () => {
    const result = decodePayload('Hallo, das ist nur ein Text.');
    expect(result!.kind).toBe('text');
    expect(result!.url).toBeNull();
    expect(result!.qrBill).toBeNull();
  });

  it('trims surrounding whitespace before classifying', () => {
    const result = decodePayload(`  ${validBill()}  `);
    expect(result!.kind).toBe('qr_bill');
    expect(result!.raw.startsWith('SPC')).toBe(true);
  });
});

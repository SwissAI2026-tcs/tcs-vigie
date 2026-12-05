import { describe, expect, it } from 'vitest';
import {
  creditorReferenceOk,
  ibanCheckDigitsOk,
  parseQrBill,
  qrReferenceCheckDigit,
  qrReferenceOk,
} from '../src/lib/qrBill';

// Valid CH QR-IBAN (IID 30000, mod-97 verified — brute-forced check digits).
const QR_IBAN = 'CH6330000101234567890';
// Valid CH IBAN on a non-QR IID range (00100).
const NORMAL_IBAN = 'CH6500100101234567890';
// Valid QRR (27-digit payment reference, mod-10 recursive check digit).
const QRR = '210000000003139471430009017';
// Valid SCOR creditor reference (RF + mod-97 check digits).
const SCOR = 'RF2012345678901234567890';

// Builds a 31-line SPC payload (SIX IG QR-bill v2.4 layout) with overrides.
function spc(lines: Partial<Record<number, string>> = {}): string {
  const arr = new Array<string>(31).fill('');
  arr[0] = 'SPC';
  arr[1] = '0200';
  arr[2] = '1';
  arr[30] = 'EPD';
  for (const [i, v] of Object.entries(lines)) arr[Number(i)] = v;
  return arr.join('\n') + '\n';
}

// Baseline: fully valid S-address QR-bill (QR-IBAN + QRR).
function validBill(overrides: Partial<Record<number, string>> = {}): string {
  return spc({
    3: QR_IBAN,
    4: 'S',
    5: 'Acme Treuhand AG',
    6: 'Musterstrasse',
    7: '12',
    8: '8000',
    9: 'Zürich',
    10: 'CH',
    18: '150.00',
    19: 'CHF',
    27: 'QRR',
    28: QRR,
    ...overrides,
  });
}

const flagIds = (raw: string) => {
  const bill = parseQrBill(raw);
  expect(bill).not.toBeNull();
  return bill!.flags.map((f) => f.id);
};

describe('checksum helpers', () => {
  it('accepts valid IBANs and rejects bad mod-97', () => {
    expect(ibanCheckDigitsOk(QR_IBAN)).toBe(true);
    expect(ibanCheckDigitsOk(NORMAL_IBAN)).toBe(true);
    expect(ibanCheckDigitsOk('DE89370400440532013000')).toBe(true);
    expect(ibanCheckDigitsOk(QR_IBAN.slice(0, -1) + 'X')).toBe(false);
    expect(ibanCheckDigitsOk('CH123')).toBe(false);
  });

  it('validates QRR 27-digit references', () => {
    expect(qrReferenceOk(QRR)).toBe(true);
    expect(qrReferenceOk('0'.repeat(27))).toBe(false);
    expect(qrReferenceOk('123')).toBe(false);
    expect(qrReferenceCheckDigit(QRR.slice(0, 26))).toBe(Number(QRR[26]));
  });

  it('validates SCOR creditor references', () => {
    expect(creditorReferenceOk(SCOR)).toBe(true);
    expect(creditorReferenceOk('RF99BAD')).toBe(false);
    expect(creditorReferenceOk('XX2012345678901234567890')).toBe(false);
  });
});

describe('parseQrBill — valid layouts', () => {
  it('parses a fully valid S-address QR-bill with QRR and no flags', () => {
    const bill = parseQrBill(validBill());
    expect(bill).not.toBeNull();
    expect(bill!.kind).toBe('qr_bill');
    expect(bill!.flags).toEqual([]);
    expect(bill!.fields.iban).toBe(QR_IBAN);
    expect(bill!.fields.ibanValid).toBe(true);
    expect(bill!.fields.isQrIban).toBe(true);
    expect(bill!.fields.addressType).toBe('S');
    expect(bill!.fields.refType).toBe('QRR');
    expect(bill!.fields.qrReferenceValid).toBe(true);
    expect(bill!.fields.creditorName).toBe('Acme Treuhand AG');
    expect(bill!.fields.creditorCountry).toBe('CH');
    expect(bill!.fields.amount).toBe(150);
    expect(bill!.fields.currency).toBe('CHF');
  });

  it('parses a K-address (combined address) bill, flagged low severity', () => {
    const bill = parseQrBill(
      validBill({
        4: 'K',
        6: 'Musterstrasse 12, 8000 Zürich',
        7: '',
        8: '',
        9: '',
      }),
    );
    expect(bill).not.toBeNull();
    expect(bill!.fields.addressType).toBe('K');
    expect(bill!.fields.isQrIban).toBe(true);
    expect(bill!.flags).toEqual([{ id: 'addr_combined', severity: 'low' }]);
  });

  it('takes the creditor name from line index 5, not index 4 (regression)', () => {
    const bill = parseQrBill(validBill({ 5: 'Correct Payee Ltd' }));
    expect(bill!.fields.creditorName).toBe('Correct Payee Ltd');
    expect(bill!.fields.addressType).toBe('S'); // index 4 stays the address type
  });
});

describe('parseQrBill — reference-type handling', () => {
  it('flags QRR reference on a normal (non-QR) IBAN', () => {
    const ids = flagIds(validBill({ 3: NORMAL_IBAN }));
    expect(ids).toContain('qr_ref_on_normal_iban');
    const bill = parseQrBill(validBill({ 3: NORMAL_IBAN }))!;
    expect(bill.fields.isQrIban).toBe(false);
    expect(bill.fields.qrReferenceValid).toBeNull();
  });

  it('accepts a valid SCOR reference on a normal IBAN', () => {
    const bill = parseQrBill(
      validBill({ 3: NORMAL_IBAN, 27: 'SCOR', 28: SCOR }),
    );
    expect(bill).not.toBeNull();
    expect(bill!.flags.filter((f) => f.id === 'scor_invalid')).toEqual([]);
    expect(bill!.flags).toEqual([]);
  });

  it('flags an invalid SCOR reference', () => {
    const ids = flagIds(validBill({ 3: NORMAL_IBAN, 27: 'SCOR', 28: 'RF99BAD' }));
    expect(ids).toContain('scor_invalid');
  });

  it('flags SCOR on a QR-IBAN as missing QRR', () => {
    const ids = flagIds(validBill({ 27: 'SCOR', 28: SCOR }));
    expect(ids).toContain('qr_ref_missing');
  });

  it('accepts NON without a reference and flags NON with one', () => {
    const clean = parseQrBill(validBill({ 3: NORMAL_IBAN, 27: 'NON', 28: '' }));
    expect(clean!.flags).toEqual([]);
    const dirty = flagIds(validBill({ 3: NORMAL_IBAN, 27: 'NON', 28: 'SHOULD-BE-EMPTY' }));
    expect(dirty).toContain('non_reference');
  });
});

describe('parseQrBill — IBAN checks', () => {
  it('flags a foreign IBAN as iban_foreign', () => {
    // DE IBAN is 22 chars → also trips qr_invalid structurally; the
    // foreign-IBAN flag is what matters here.
    const ids = flagIds(validBill({ 3: 'DE89370400440532013000' }));
    expect(ids).toContain('iban_foreign');
    expect(ids).not.toContain('iban_bad');
  });

  it('flags a bad mod-97 checksum as iban_bad', () => {
    const broken = QR_IBAN.slice(0, -1) + (QR_IBAN.endsWith('0') ? '1' : '0');
    const ids = flagIds(validBill({ 3: broken }));
    expect(ids).toContain('iban_bad');
  });
});

describe('parseQrBill — malformed payloads', () => {
  it('returns null for non-SPC input', () => {
    expect(parseQrBill('https://example.com/pay')).toBeNull();
    expect(parseQrBill('')).toBeNull();
  });

  it('flags qr_invalid for a truncated SPC payload', () => {
    const bill = parseQrBill('SPC\n0200\n1\n' + QR_IBAN + '\n');
    expect(bill).not.toBeNull();
    expect(bill!.flags.map((f) => f.id)).toContain('qr_invalid');
  });

  it('flags qr_invalid when the EPD trailer is missing', () => {
    const arr = validBill().trimEnd().split('\n');
    arr[30] = 'XXX';
    const bill = parseQrBill(arr.join('\n') + '\n');
    expect(bill!.flags.map((f) => f.id)).toContain('qr_invalid');
  });
});

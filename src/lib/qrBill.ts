export interface QrBillField {
  iban: string;
  ibanValid: boolean;
  isQrIban: boolean;
  addressType: string;
  refType: string;
  qrReferenceValid: boolean | null;
  creditorName: string;
  creditorCountry: string;
  amount: number | null;
  currency: string;
  billInformation: string;
}

export interface QrBillFlag {
  id: string;
  severity: 'high' | 'medium' | 'low';
}

export interface QrBillResult {
  kind: 'qr_bill';
  fields: QrBillField;
  flags: QrBillFlag[];
  raw: string;
}

// Swiss QR-bill payload layout (SIX IG QR-bill v2.4): 31 fixed lines +
// optional billing-info lines (32-34), 0-indexed below.
// 0-2 header, 3 IBAN, 4 address type (S/K), 5-10 creditor,
// 11-17 ultimate creditor (reserved, must be empty), 18 amount, 19 currency,
// 20-26 ultimate debtor, 27 ref type, 28 reference, 29 message,
// 30 trailer EPD, 31-33 billing info.
const IDX = {
  IBAN: 3,
  ADDR_TYPE: 4,
  CRED_NAME: 5,
  CRED_POSTCODE: 8,
  CRED_TOWN: 9,
  CRED_COUNTRY: 10,
  AMOUNT: 18,
  CURRENCY: 19,
  REF_TYPE: 27,
  REFERENCE: 28,
  TRAILER: 30,
  BILL_INFO: 31,
} as const;

const MAX_PAYLOAD = 997;
const MIN_LINES = 31;
const MAX_LINES = 34;

// Per-field maximum lengths from SIX IG v2.4 (indices 0-33).
const FIELD_MAX = [
  3, 4, 1, 21, 1, 70, 70, 70, 16, 35, 2, 1, 70, 70, 70, 16, 35, 2, 12, 3,
  1, 70, 70, 70, 16, 35, 2, 4, 27, 140, 3, 140, 100, 100,
];

// For structured (S) addresses the second address line is a building number
// or street, capped at 16 chars; K addresses use a 70-char combined line.
const STRUCTURED_ADDRESS_LINE_MAX = 16;

const EXTRA_CHARS = new Set(['Ș', 'ș', 'Ț', 'ț', '€']);

function charsetOk(value: string): boolean {
  for (const ch of value) {
    const cp = ch.codePointAt(0) ?? 0;
    const basic = cp >= 0x20 && cp <= 0x7e;
    const latin1 = cp >= 0xa0 && cp <= 0xff;
    const latinExtA = cp >= 0x100 && cp <= 0x17f;
    if (!basic && !latin1 && !latinExtA && !EXTRA_CHARS.has(ch)) return false;
  }
  return true;
}

const COUNTRY_CODES = new Set(
  'AD AE AL AT AX BA BE BG CH CY CZ DE DK EE ES FI FO FR GB GI GR HR HU IE IL IM IS IT JE LI LT LU LV MC ME MK MT NL NO PL PT RO RS SE SI SK SM TR VA'.split(' '),
);

function isTwoLetterCountry(value: string): boolean {
  return /^[A-Za-z]{2}$/.test(value);
}

function amountOk(value: string): boolean {
  if (value === '') return true;
  if (!/^(0|[1-9][0-9]{0,8})\.[0-9]{2}$/.test(value)) return false;
  const n = Number(value);
  return n >= 0.01 && n <= 999999999.99;
}

// Convert an alphanumeric IBAN chunk to digits for the modulo-97 test.
function toDigits(value: string): string {
  let out = '';
  for (const ch of value) {
    if (ch >= '0' && ch <= '9') out += ch;
    else out += String(ch.charCodeAt(0) - 55);
  }
  return out;
}

function mod97(value: string): number {
  let rem = 0;
  for (const digit of toDigits(value)) rem = (rem * 10 + Number(digit)) % 97;
  return rem;
}

/** ISO 13616 format + mod-97 checksum. Alphanumeric IBAN bodies are valid. */
export function ibanCheckDigitsOk(iban: string): boolean {
  const value = iban.replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(value)) return false;
  return mod97(value.slice(4) + value.slice(0, 4)) === 1;
}

export function qrReferenceCheckDigit(first26: string): number {
  const table = [0, 9, 4, 6, 8, 2, 7, 1, 3, 5];
  let carry = 0;
  for (const ch of first26) carry = table[(carry + Number(ch)) % 10];
  return (10 - carry) % 10;
}

/** QRR: 27 digits, not all zero, valid mod-10 recursive check digit. */
export function qrReferenceOk(reference: string): boolean {
  if (!/^[0-9]{27}$/.test(reference)) return false;
  if (/^0+$/.test(reference)) return false;
  return qrReferenceCheckDigit(reference.slice(0, 26)) === Number(reference[26]);
}

/** SCOR: ISO 11649 creditor reference — RF + 2 check digits + up to 21 chars, mod-97. */
export function creditorReferenceOk(reference: string): boolean {
  const value = reference.toUpperCase();
  if (value.length < 5 || value.length > 25) return false;
  if (!/^RF[0-9]{2}[A-Z0-9]{1,21}$/.test(value)) return false;
  return mod97(value.slice(4) + value.slice(0, 4)) === 1;
}

export function parseQrBill(raw: string): QrBillResult | null {
  if (!raw.startsWith('SPC')) return null;
  if (raw.length > MAX_PAYLOAD) {
    return invalidBill(raw, 'qr_invalid');
  }

  const normalised = raw.replace(/\r\n/g, '\n').replace(/\n$/, '');
  if (normalised.includes('\r')) return invalidBill(raw, 'qr_invalid');

  const lines = normalised.split('\n');
  if (lines.length < MIN_LINES || lines.length > MAX_LINES) return invalidBill(raw, 'qr_invalid');

  const field = (index: number) => lines[index] ?? '';
  const flags: QrBillFlag[] = [];
  let structuralInvalid = false;

  if (lines[1] !== '0200' || lines[2] !== '1') structuralInvalid = true;
  if (field(IDX.TRAILER) !== 'EPD') structuralInvalid = true;

  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].length > (FIELD_MAX[i] ?? 0) || !charsetOk(lines[i])) {
      structuralInvalid = true;
      break;
    }
  }

  const iban = field(IDX.IBAN).replace(/\s/g, '').toUpperCase();
  if (!/^[A-Z]{2}[0-9A-Z]{19}$/.test(iban)) structuralInvalid = true;

  const addressType = field(IDX.ADDR_TYPE).toUpperCase();
  if (addressType !== 'S' && addressType !== 'K') structuralInvalid = true;
  if (field(IDX.CRED_NAME).trim() === '') structuralInvalid = true;
  if (!isTwoLetterCountry(field(IDX.CRED_COUNTRY))) structuralInvalid = true;
  if (addressType === 'S') {
    if (field(IDX.CRED_POSTCODE).trim() === '' || field(IDX.CRED_TOWN).trim() === '') structuralInvalid = true;
    if (field(7).length > STRUCTURED_ADDRESS_LINE_MAX) structuralInvalid = true;
  }

  // Ultimate creditor group is reserved and must stay empty.
  for (let i = 11; i <= 17; i += 1) {
    if (field(i) !== '') structuralInvalid = true;
  }

  const amountRaw = field(IDX.AMOUNT).trim();
  if (!amountOk(amountRaw)) structuralInvalid = true;

  const currency = field(IDX.CURRENCY).trim().toUpperCase();
  if (currency !== 'CHF' && currency !== 'EUR') structuralInvalid = true;

  // Ultimate debtor group: empty type means all debtor fields must be empty.
  const debtorType = field(20).toUpperCase();
  if (debtorType === '') {
    for (let i = 21; i <= 26; i += 1) {
      if (field(i) !== '') structuralInvalid = true;
    }
  } else {
    if (debtorType !== 'S' && debtorType !== 'K') structuralInvalid = true;
    if (field(21).trim() === '') structuralInvalid = true;
    if (!isTwoLetterCountry(field(26))) structuralInvalid = true;
    if (debtorType === 'S') {
      if (field(24).trim() === '' || field(25).trim() === '') structuralInvalid = true;
      if (field(23).length > STRUCTURED_ADDRESS_LINE_MAX) structuralInvalid = true;
    }
  }

  const refType = field(IDX.REF_TYPE).trim().toUpperCase();
  if (!['QRR', 'SCOR', 'NON'].includes(refType)) structuralInvalid = true;
  if (field(29).length + field(IDX.BILL_INFO).length > 140) structuralInvalid = true;

  if (structuralInvalid) flags.push({ id: 'qr_invalid', severity: 'medium' });

  const checksumOk = ibanCheckDigitsOk(iban);
  const ibanValid = checksumOk;
  const numericPart = iban.length >= 9 ? parseInt(iban.slice(4, 9), 10) : 0;
  const isQrIban = checksumOk && numericPart >= 30000 && numericPart <= 31999;
  const creditorName = field(IDX.CRED_NAME).trim();
  const creditorCountry = field(IDX.CRED_COUNTRY).trim().toUpperCase();
  const reference = field(IDX.REFERENCE).replace(/\s/g, '');
  const billInformation = field(IDX.BILL_INFO).trim();
  const amount = amountRaw ? parseFloat(amountRaw) : null;

  let qrReferenceValid: boolean | null = null;
  if (refType === 'QRR') {
    if (!isQrIban) {
      flags.push({ id: 'qr_ref_on_normal_iban', severity: 'high' });
    } else if (!qrReferenceOk(reference)) {
      qrReferenceValid = false;
      flags.push({ id: /^\d{27}$/.test(reference) && !/^0+$/.test(reference) ? 'qrr_bad' : 'qrr_missing', severity: 'high' });
    } else {
      qrReferenceValid = true;
    }
    if (currency !== 'CHF') flags.push({ id: 'qr_iban_currency', severity: 'high' });
  } else if (refType === 'SCOR') {
    if (isQrIban) flags.push({ id: 'qr_ref_missing', severity: 'high' });
    if (!creditorReferenceOk(reference)) flags.push({ id: 'scor_invalid', severity: 'high' });
  } else if (refType === 'NON') {
    if (isQrIban) flags.push({ id: 'qr_ref_missing', severity: 'high' });
    if (reference !== '') flags.push({ id: 'non_reference', severity: 'high' });
  }

  if (!checksumOk) {
    flags.push({ id: 'iban_bad', severity: 'high' });
  } else if (!iban.startsWith('CH') && !iban.startsWith('LI')) {
    flags.push({ id: 'iban_foreign', severity: 'high' });
  }

  if (creditorCountry.length === 2 && !COUNTRY_CODES.has(creditorCountry)) {
    flags.push({ id: 'creditor_foreign', severity: 'medium' });
  }
  if (addressType === 'K') {
    // Legacy combined-address bills are valid but less structured — note only.
    flags.push({ id: 'addr_combined', severity: 'low' });
  }
  if (amount !== null && (amount > 3000 || amount <= 0)) {
    flags.push({ id: 'amount_high', severity: 'medium' });
  }
  if (currency && currency !== 'CHF' && currency !== 'EUR') {
    flags.push({ id: 'currency_bad', severity: 'medium' });
  }
  if (!creditorName) {
    flags.push({ id: 'payee_missing', severity: 'medium' });
  }

  return {
    kind: 'qr_bill',
    fields: {
      iban,
      ibanValid,
      isQrIban,
      addressType,
      refType,
      qrReferenceValid,
      creditorName,
      creditorCountry,
      amount,
      currency,
      billInformation,
    },
    flags,
    raw,
  };
}

function invalidBill(raw: string, id: string): QrBillResult {
  return {
    kind: 'qr_bill',
    fields: {
      iban: '',
      ibanValid: false,
      isQrIban: false,
      addressType: '',
      refType: '',
      qrReferenceValid: null,
      creditorName: '',
      creditorCountry: '',
      amount: null,
      currency: '',
      billInformation: '',
    },
    flags: [{ id, severity: 'medium' }],
    raw,
  };
}

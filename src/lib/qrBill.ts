export interface QrBillField {
  iban: string;
  ibanValid: boolean;
  isQrIban: boolean;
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

// Swiss QR-bill payload layout (IG QR-bill v2.3/v2.4, 31 lines + optional trailer):
// 1-3 header, 4 IBAN, 5-11 creditor (type S), 12-18 ultimate creditor (empty),
// 19 amount, 20 currency, 21-27 ultimate debtor, 28 ref type, 29 reference,
// 30 unstructured message, 31 trailer EPD, 32+ billing info.
const IDX = {
  IBAN: 3,
  CRED_NAME: 4,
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

const COUNTRY_CODES = new Set(
  'AD AE AL AT AX BA BE BG CH CY CZ DE DK EE ES FI FO FR GB GI GR HR HU IE IL IM IS IT JE LI LT LU LV MC ME MK MT NL NO PL PT RO RS SE SI SK SM TR VA'.split(' '),
);

function mod97Validate(iban: string): boolean {
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const ch of rearranged) {
    const val = ch.charCodeAt(0) - (ch >= 'A' ? 55 : 48);
    if (val < 0 || val > 35) return false;
    remainder = (remainder * (val > 9 ? 100 : 10) + val) % 97;
  }
  return remainder === 1;
}

function qrrExpectedCheckDigit(reference26: string): number {
  const table = [0, 9, 4, 6, 8, 2, 7, 1, 3, 5];
  let carry = 0;
  for (const ch of reference26) carry = table[(carry + (ch.charCodeAt(0) - 48)) % 10];
  return (10 - carry) % 10;
}

export function parseQrBill(raw: string): QrBillResult | null {
  if (!raw.startsWith('SPC')) return null;
  const lines = raw.split(/[\r\n]+/);
  if (lines.length < 31) return null;
  if (lines[0] !== 'SPC' || !/^02/.test(lines[1])) return null;

  const iban = (lines[IDX.IBAN] || '').replace(/\s/g, '').toUpperCase();
  const creditorName = (lines[IDX.CRED_NAME] || '').trim();
  const creditorCountry = (lines[IDX.CRED_COUNTRY] || '').trim().toUpperCase();
  const amountRaw = (lines[IDX.AMOUNT] || '').trim();
  const currency = (lines[IDX.CURRENCY] || '').trim().toUpperCase();
  const refType = (lines[IDX.REF_TYPE] || '').trim().toUpperCase();
  const reference = (lines[IDX.REFERENCE] || '').replace(/\s/g, '');
  const billInformation = (lines[IDX.BILL_INFO] || '').trim();
  const amount = amountRaw ? parseFloat(amountRaw) : null;

  const flags: QrBillFlag[] = [];
  const ibanValid = /^CH\d{19}$|^LI\d{19}$/.test(iban) && mod97Validate(iban);
  const numericPart = iban.length >= 9 ? parseInt(iban.slice(4, 9), 10) : 0;
  const isQrIban = ibanValid && numericPart >= 30000 && numericPart <= 31999;

  let qrReferenceValid: boolean | null = null;
  if (isQrIban) {
    if (/^\d{27}$/.test(reference)) {
      qrReferenceValid = qrrExpectedCheckDigit(reference.slice(0, 26)) === parseInt(reference[26], 10);
      if (!qrReferenceValid) flags.push({ id: 'qrr_bad', severity: 'high' });
    } else {
      qrReferenceValid = false;
      flags.push({ id: 'qrr_missing', severity: 'high' });
    }
  } else if (refType === 'QRR') {
    // QRR declared but the IBAN is not a QR-IBAN — inconsistency.
    flags.push({ id: 'qrr_format', severity: 'medium' });
  }

  if (!ibanValid) {
    flags.push({ id: 'iban_bad', severity: 'high' });
  } else if (!/^CH|^LI/.test(iban)) {
    flags.push({ id: 'iban_foreign', severity: 'high' });
  }

  if (creditorCountry && creditorCountry.length === 2 && !COUNTRY_CODES.has(creditorCountry)) {
    flags.push({ id: 'creditor_foreign', severity: 'medium' });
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

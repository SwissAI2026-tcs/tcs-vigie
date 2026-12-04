// Demo artifacts for the jury flow — a tampered QR-bill with a foreign,
// check-digit-invalid IBAN, plus a lookalike parking payment domain.
// QR-bill payload layout: 1 SPC, 2 version, 3 coding, 4 IBAN, 5-11 creditor,
// 12-18 ultimate creditor, 19 amount, 20 currency, 21-27 debtor, 28 ref type,
// 29 reference, 30 message, 31 EPD trailer.

export const DEMO_TAMPERED_BILL = [
  'SPC',
  '0200',
  '1',
  'DE89370400440532013000', // foreign IBAN, invalid mod-97 check digits
  'Muster Garage AG',
  'Hauptstrasse 1',
  '',
  '',
  '8000',
  'Zuerich',
  'CH',
  '', '', '', '', '', '', '',
  '2850.00',
  'CHF',
  '', '', '', '', '', '', '',
  'QRR',
  '210000000003139471430009017',
  '',
  'EPD',
].join('\n');

export const DEMO_PARKING_URL = 'http://parking-paiement.ch/pay?zone=vaude&ref=8812';

import { decodePayload } from './decode';
import type { DecodedPayload } from './decode';

export function demoPayload(which: 'bill' | 'parking'): DecodedPayload {
  return decodePayload(which === 'bill' ? DEMO_TAMPERED_BILL : DEMO_PARKING_URL)!;
}

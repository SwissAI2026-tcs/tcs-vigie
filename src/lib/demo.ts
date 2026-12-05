// Demo artifacts for the jury flow — a tampered QR-bill with a foreign
// check-digit-invalid IBAN, plus a lookalike parking payment domain.
// QR-bill payload layout (SIX IG v2.4, 0-indexed): 0-2 header, 3 IBAN,
// 4 address type (S/K), 5-10 creditor, 11-17 ultimate creditor (empty),
// 18 amount, 19 currency, 20-26 debtor, 27 ref type, 28 reference,
// 29 message, 30 EPD trailer, 31-33 billing info.

export const DEMO_TAMPERED_BILL = [
  'SPC',
  '0200',
  '1',
  'DE89370400440532013000', // foreign IBAN — valid mod-97, non-CH/LI country
  'S',
  'Muster Garage AG',
  'Hauptstrasse 1',
  '1',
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

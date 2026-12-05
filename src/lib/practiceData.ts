export type PracticePart = 'payee' | 'iban' | 'amount' | 'domain';
export type PracticeKind = 'bill' | 'parking';

export interface PracticeRound {
  id: string;
  kind: PracticeKind;
  answer: PracticePart;
  payee: string;
  accountHolder?: string;
  iban?: string;
  amount: string;
  domain?: string;
  officialDomain?: string;
  whyKey: keyof import('./locales/types').Dict;
}

/**
 * Synthetic practice data only. These are made-up bill details and reserved
 * .example domains; no real bill, creditor or scannable QR code is used.
 */
export const PRACTICE_ROUNDS: PracticeRound[] = [
  {
    id: 'foreign-iban',
    kind: 'bill',
    answer: 'iban',
    payee: 'Alpenstrom AG',
    iban: 'DE89 3704 0044 0532 0130 00',
    amount: 'CHF 128.50',
    whyKey: 'gymWhyIban',
  },
  {
    id: 'payee-mismatch',
    kind: 'bill',
    answer: 'payee',
    payee: 'Helvetia Telecom AG',
    accountHolder: 'Muster Handels GmbH',
    iban: 'CH42 9999 9000 0000 0000 1',
    amount: 'CHF 89.90',
    whyKey: 'gymWhyPayee',
  },
  {
    id: 'lookalike-parking',
    kind: 'parking',
    answer: 'domain',
    payee: 'Parking Musterstadt',
    amount: 'CHF 6.00',
    domain: 'parkieren-muster.example',
    officialDomain: 'parkieren.example',
    whyKey: 'gymWhyDomain',
  },
];

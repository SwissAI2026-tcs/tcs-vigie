import bankmasterCsv from '../../data/bankmaster_V3.csv?raw';

export interface SwissBank {
  iid: string;
  name: string;
}

function parseRow(row: string): string[] {
  const values: string[] = [];
  let value = '';
  let quoted = false;

  for (let i = 0; i < row.length; i++) {
    const char = row[i];
    if (char === '"') {
      if (quoted && row[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (char === ';' && !quoted) {
      values.push(value);
      value = '';
    } else {
      value += char;
    }
  }

  values.push(value);
  return values;
}

const rows = bankmasterCsv
  .replace(/^\uFEFF/, '')
  .split(/\r?\n/)
  .filter(Boolean)
  .map(parseRow);

const headers = rows.shift()?.map((header) => header.trim()) || [];
const iidColumn = headers.indexOf('IID/QR-IID');
const nameColumn = headers.indexOf('Name of bank/institution');
const countryColumn = headers.indexOf('Country');
if (iidColumn < 0 || nameColumn < 0 || countryColumn < 0) {
  throw new Error('Bankmaster CSV is missing required columns');
}

export const SWISS_BANKS: SwissBank[] = rows.flatMap((row) => {
  const rawIid = row[iidColumn]?.trim() || '';
  const name = row[nameColumn]?.trim() || '';
  if (row[countryColumn]?.trim() !== 'CH' || !/^\d{1,5}$/.test(rawIid) || !name) return [];
  return [{ iid: rawIid.padStart(5, '0'), name }];
});

const banksByIid = new Map(SWISS_BANKS.map((bank) => [bank.iid, bank]));

export function findSwissBankByIid(iid: string): SwissBank | null {
  if (!/^\d{1,5}$/.test(iid)) return null;
  return banksByIid.get(iid.padStart(5, '0')) || null;
}

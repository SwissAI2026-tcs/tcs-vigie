import bankmasterCsv from '../../data/bankmaster_V3.csv?raw';

export interface SwissBank {
  iid: string;
  name: string;
}

interface BankRow {
  iid: number;
  name: string;
  newIid: number | null;
  concatenated: boolean;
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
const concatColumn = headers.indexOf('Concatenation');
const newIidColumn = headers.indexOf('New IID/QR-IID');
const nameColumn = headers.indexOf('Name of bank/institution');
const countryColumn = headers.indexOf('Country');
if (iidColumn < 0 || nameColumn < 0 || countryColumn < 0) {
  throw new Error('Bankmaster CSV is missing required columns');
}

// Keep every CH/LI row — including concatenated rows whose name is empty,
// since they are needed to follow the IID chain to the successor bank.
const banksByIid = new Map<number, BankRow>();
for (const row of rows) {
  const rawIid = row[iidColumn]?.trim() || '';
  const country = row[countryColumn]?.trim() || '';
  const concatenated = (row[concatColumn]?.trim() || '').toUpperCase() === 'Y';
  const rawNew = row[newIidColumn]?.trim() || '';
  // Concatenated legacy rows may lack a country — keep them so the IID
  // chain can be followed to the successor bank.
  if (!/^\d{1,5}$/.test(rawIid) || (country !== 'CH' && country !== 'LI' && !concatenated)) continue;
  const iid = parseInt(rawIid, 10);
  banksByIid.set(iid, {
    iid,
    name: row[nameColumn]?.trim() || '',
    newIid: /^\d{1,5}$/.test(rawNew) ? parseInt(rawNew, 10) : null,
    concatenated,
  });
}

const MAX_HOPS = 6;

/**
 * Resolve an IID to a bank name, following concatenated IIDs (merged banks)
 * up to 6 hops with a cycle guard. Returns null when unresolvable.
 */
export function resolveBankByIid(iid: string | number): { iid: number; name: string } | null {
  let current = typeof iid === 'number' ? iid : parseInt(String(iid).trim(), 10);
  if (!Number.isFinite(current)) return null;
  const seen = new Set<number>();

  for (let hop = 0; hop < MAX_HOPS; hop += 1) {
    if (seen.has(current)) return null;
    seen.add(current);
    const row = banksByIid.get(current);
    if (!row) return null;
    if (row.name) return { iid: current, name: row.name };
    if (!row.concatenated || row.newIid === null) return null;
    current = row.newIid;
  }
  return null;
}

export function findSwissBankByIid(iid: string): SwissBank | null {
  if (!/^\d{1,5}$/.test(iid)) return null;
  const resolved = resolveBankByIid(parseInt(iid, 10));
  return resolved ? { iid: String(resolved.iid).padStart(5, '0'), name: resolved.name } : null;
}

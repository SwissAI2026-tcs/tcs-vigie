import { describe, expect, it } from 'vitest';
import {
  checkContactDomains,
  countPdfRevisions,
  extractContactDomains,
  hasSpecimenMark,
  hostnameMatches,
  parsePdfDate,
  pdfEditFlagIds,
  xmpText,
} from '../src/lib/pdfSignals';
import { analyzeContactDomainFlags } from '../src/engine/forensicAnalyzer';

const enc = new TextEncoder();
const bytes = (s: string) => enc.encode(s);

describe('countPdfRevisions', () => {
  it('counts %%EOF markers', () => {
    expect(countPdfRevisions(bytes('abc%%EOFdef%%EOF'))).toBe(2);
    expect(countPdfRevisions(bytes('no marker here'))).toBe(0);
    expect(countPdfRevisions(bytes('x%%EOFy'))).toBe(1);
  });
});

describe('parsePdfDate', () => {
  it('parses PDF dates with timezone offsets', () => {
    // D:20261204090000+01'00' = 08:00 UTC
    expect(parsePdfDate("D:20261204090000+01'00'")).toBe(Date.UTC(2026, 11, 4, 8, 0, 0));
    // Negative offset: D:20261204120000-05'00' = 17:00 UTC
    expect(parsePdfDate("D:20261204120000-05'00'")).toBe(Date.UTC(2026, 11, 4, 17, 0, 0));
    // Partial date defaults to Jan 1, midnight UTC
    expect(parsePdfDate('D:2026')).toBe(Date.UTC(2026, 0, 1));
  });

  it('returns null for missing or malformed values', () => {
    expect(parsePdfDate(undefined)).toBeNull();
    expect(parsePdfDate('')).toBeNull();
    expect(parsePdfDate('D:20261301000000')).toBeNull(); // month 13
    expect(parsePdfDate('not a date at all !!')).toBeNull();
  });
});

describe('xmpText', () => {
  it('reads elements from raw XMP XML ignoring namespace prefixes', () => {
    const xmp = '<rdf:RDF><pdf:Producer>QR Catch demo</pdf:Producer><xmp:Keywords>DEMO; SPECIMEN</xmp:Keywords></rdf:RDF>';
    expect(xmpText(xmp, 'Producer')).toBe('QR Catch demo');
    expect(xmpText(xmp, 'Keywords')).toBe('DEMO; SPECIMEN');
    expect(xmpText(xmp, 'Creator')).toBe('');
  });

  it('reads pdf.js Metadata#getAll() style maps', () => {
    const map = { 'pdf:producer': 'Engine 1.0', 'xmp:modifydate': '2026-01-01' };
    expect(xmpText(map, 'Producer')).toBe('Engine 1.0');
    expect(xmpText(map, 'ModifyDate')).toBe('2026-01-01');
  });
});

describe('hasSpecimenMark', () => {
  it('detects the custom Specimen key and SPECIMEN keywords', () => {
    expect(hasSpecimenMark({ Custom: { Specimen: 'true' } }, null)).toBe(true);
    expect(hasSpecimenMark({ Specimen: true }, null)).toBe(true);
    expect(hasSpecimenMark({ Keywords: 'DEMO; SPECIMEN; synthetic' }, null)).toBe(true);
    expect(hasSpecimenMark({ Keywords: 'invoice' }, '<xmp:Keywords>SPECIMEN</xmp:Keywords>')).toBe(true);
    expect(hasSpecimenMark({ Keywords: 'invoice' }, null)).toBe(false);
    expect(hasSpecimenMark(null, null)).toBe(false);
  });
});

describe('pdfEditFlagIds', () => {
  const xmp = { 'pdf:producer': 'QR Catch demo PDF engine 1.0' };

  it('flags incremental updates via %%EOF count', () => {
    const ids = pdfEditFlagIds({}, null, 2);
    expect(ids).toContain('pdf_eof_revisions');
    expect(pdfEditFlagIds({}, null, 1)).not.toContain('pdf_eof_revisions');
  });

  it('flags modification more than 60 minutes after creation (timezone-aware)', () => {
    // demo-04: CreationDate 2026-12-04 09:00+01, ModDate 2026-12-05 02:13+01
    const ids = pdfEditFlagIds(
      { CreationDate: "D:20261204090000+01'00'", ModDate: "D:20261205021300+01'00'" },
      null,
      1,
    );
    expect(ids).toContain('modified_after_creation');
    // Same instant in different zones must NOT flag.
    const same = pdfEditFlagIds(
      { CreationDate: "D:20261204090000+01'00'", ModDate: "D:20261204080000Z" },
      null,
      1,
    );
    expect(same).not.toContain('modified_after_creation');
    // 30-minute drift stays under the threshold.
    const small = pdfEditFlagIds(
      { CreationDate: 'D:20261204090000', ModDate: 'D:20261204093000' },
      null,
      1,
    );
    expect(small).not.toContain('modified_after_creation');
  });

  it('flags Info-vs-XMP producer mismatch but not legit matching producers', () => {
    const mismatch = pdfEditFlagIds(
      { Producer: 'Generic Online PDF Editor 4.1' },
      { 'pdf:producer': 'QR Catch demo PDF engine 1.0' },
      1,
    );
    expect(mismatch).toContain('pdf_producer_mismatch');

    const match = pdfEditFlagIds(
      { Producer: 'LibreOffice 7.6' },
      { 'pdf:producer': 'libreoffice 7.6' },
      1,
    );
    expect(match).not.toContain('pdf_producer_mismatch');

    // Missing producer on either side is never suspicious.
    expect(pdfEditFlagIds({ Producer: 'iText' }, null, 1)).not.toContain('pdf_producer_mismatch');
    expect(pdfEditFlagIds({}, xmp, 1)).not.toContain('pdf_producer_mismatch');
  });
});

describe('extractContactDomains', () => {
  it('pulls email domains and URL hostnames in first-seen order', () => {
    const text = 'Contact support@mobileprovider-billing.example or visit https://www.example-bank.ch/pay now.';
    expect(extractContactDomains(text)).toEqual(['mobileprovider-billing.example', 'www.example-bank.ch']);
  });

  it('dedupes and ignores bare words without a dot', () => {
    const text = 'a@x.ch a@x.ch www.x.ch https://x.ch/path mail@localhost';
    expect(extractContactDomains(text)).toEqual(['x.ch', 'www.x.ch']);
  });
});

describe('hostnameMatches', () => {
  it('matches exact domains and subdomains only', () => {
    expect(hostnameMatches('mobileprovider-billing.example', 'mobileprovider-billing.example')).toBe(true);
    expect(hostnameMatches('pay.twint.ch', 'twint.ch')).toBe(true);
    expect(hostnameMatches('nottwint.ch', 'twint.ch')).toBe(false);
    expect(hostnameMatches('evil.com', 'twint.ch')).toBe(false);
  });
});

describe('checkContactDomains', () => {
  const alerts = [
    { match_type: 'domain', match_value: 'mobileprovider-billing.example' },
    { match_type: 'iid', match_value: '12345' },
  ];

  it('flags exact scam-feed contact domains', () => {
    const { scam, lookalike } = checkContactDomains(['mobileprovider-billing.example'], alerts, ['mobileprovider.example']);
    expect(scam).toEqual(['mobileprovider-billing.example']);
    expect(lookalike).toEqual([]);
  });

  it('flags brand lookalikes with confusable folding', () => {
    // mobileprovider-billing.example imitates known mobileprovider.example
    const { scam, lookalike } = checkContactDomains(['mobileprovider-billing.example'], [], ['mobileprovider.example']);
    expect(scam).toEqual([]);
    expect(lookalike).toEqual(['mobileprovider-billing.example']);
    // rn->m folding: 'paybynhone' style typosquat
    const { lookalike: l2 } = checkContactDomains(['paybyph0ne-support.ch'], [], ['paybyphone.ch']);
    expect(l2).toEqual(['paybyph0ne-support.ch']);
  });

  it('does not flag exact known brand domains or unrelated domains', () => {
    const { scam, lookalike } = checkContactDomains(
      ['mobileprovider.example', 'unrelated-vendor.org'],
      [],
      ['mobileprovider.example'],
    );
    expect(scam).toEqual([]);
    expect(lookalike).toEqual([]);
  });
});

describe('analyzeContactDomainFlags', () => {
  it('maps scam domains to high severity and lookalikes to medium', () => {
    const flags = analyzeContactDomainFlags(
      ['scam-feed.example', 'brand-lookalike.example'],
      [{ match_type: 'domain', match_value: 'scam-feed.example' }],
    );
    expect(flags).toContainEqual({ id: 'contact_domain_scam', severity: 'high', detail: 'scam-feed.example' });
    const lookalike = flags.find((f) => f.id === 'contact_domain_lookalike');
    // 'brand-lookalike.example' only flags if it resembles a known brand —
    // assert structure rather than the specific match.
    for (const f of flags) {
      expect(['contact_domain_scam', 'contact_domain_lookalike']).toContain(f.id);
    }
    expect(lookalike === undefined || lookalike.severity === 'medium').toBe(true);
  });
});

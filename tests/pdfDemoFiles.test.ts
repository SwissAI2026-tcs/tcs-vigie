// Integration check against the synthetic demo PDF pack (demo/README.md):
// demo-04 must surface edit evidence, demo-07 a contact-domain signal, and
// every specimen must carry the neutral specimen mark.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import initAnyDoc, { toMarkdownBytes } from '@firecrawl/anydoc-wasm';
import {
  checkContactDomains,
  countPdfRevisions,
  extractContactDomains,
  hasSpecimenMark,
  pdfEditFlagIds,
  type PdfInfoLike,
  type XmpSource,
} from '../src/lib/pdfSignals';

const DEMO_DIR = join(__dirname, '..', 'demo');

beforeAll(async () => {
  const wasm = readFileSync(join(__dirname, '..', 'node_modules/@firecrawl/anydoc-wasm/anydoc_wasm_bg.wasm'));
  await initAnyDoc(wasm as unknown as Parameters<typeof initAnyDoc>[0]);
});

interface DemoSignals {
  revisions: number;
  tamper: string[];
  specimen: boolean;
  contactDomains: string[];
}

async function inspectDemo(file: string): Promise<DemoSignals> {
  const bytes = new Uint8Array(readFileSync(join(DEMO_DIR, file)));
  const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const meta = await doc.getMetadata();
  await doc.destroy();
  const info = (meta.info || {}) as PdfInfoLike;
  const getAll = (meta.metadata as { getAll?: () => Record<string, unknown> } | null)?.getAll;
  const xmp: XmpSource = typeof getAll === 'function' ? getAll.call(meta.metadata) : null;
  const markdown = toMarkdownBytes(bytes, 'pdf');
  return {
    revisions: countPdfRevisions(bytes),
    tamper: pdfEditFlagIds(info, xmp, countPdfRevisions(bytes)),
    specimen: hasSpecimenMark(info, xmp),
    contactDomains: extractContactDomains(markdown),
  };
}

describe('demo PDF specimens', () => {
  it('flags demo-04 edited-after-creation with all three edit signals', async () => {
    const s = await inspectDemo('demo-04-edited-after-creation.pdf');
    expect(s.revisions).toBe(2);
    expect(s.tamper).toContain('pdf_eof_revisions');
    expect(s.tamper).toContain('modified_after_creation');
    expect(s.tamper).toContain('pdf_producer_mismatch');
    expect(s.specimen).toBe(true);
  });

  it('keeps the other edited-free specimens clean of tamper flags', async () => {
    for (const f of ['demo-01-clean-bill.pdf', 'demo-07-lookalike-contact-domain.pdf']) {
      const s = await inspectDemo(f);
      expect(s.revisions).toBe(1);
      expect(s.tamper).toEqual([]);
      expect(s.specimen).toBe(true);
    }
  });

  it('extracts the lookalike contact domain from demo-07 and flags it', async () => {
    const s = await inspectDemo('demo-07-lookalike-contact-domain.pdf');
    expect(s.contactDomains).toContain('mobileprovider-billing.example');
    // Offline: lookalike of the known demo brand mobileprovider.example.
    const offline = checkContactDomains(s.contactDomains, []);
    expect(offline.lookalike).toContain('mobileprovider-billing.example');
    // With the demo provider alert it becomes a scam (high) signal.
    const alerted = checkContactDomains(s.contactDomains, [
      { match_type: 'domain', match_value: 'mobileprovider-billing.example' },
    ]);
    expect(alerted.scam).toContain('mobileprovider-billing.example');
  });

  it('does not flag the clean bill contact domain as lookalike', async () => {
    const s = await inspectDemo('demo-01-clean-bill.pdf');
    const { lookalike } = checkContactDomains(s.contactDomains, []);
    expect(lookalike).toEqual([]);
  });
});

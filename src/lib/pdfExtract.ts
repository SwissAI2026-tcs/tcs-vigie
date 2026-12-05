// PDF QR-bill / notice text extraction via anydoc WASM — fully client-side
// and offline-capable (the wasm asset is cached by the service worker).
// Real QR-bill PDFs embed the Swiss QR code as a GRAPHICAL image, not SPC
// text: page 1 is rasterized with pdf.js and scanned offline with the same
// multi-scale jsQR scanner used for photos. Image-only (scanned) PDFs still
// fall back to the Qwen vision model (online), mirroring screenshots.
import { decodePayload } from './decode';
import type { DecodedPayload } from './decode';
import { scanCanvasSource } from './qrScan';
import {
  countPdfRevisions,
  extractContactDomains,
  hasSpecimenMark,
  pdfEditFlagIds,
  type PdfInfoLike,
  type XmpSource,
} from './pdfSignals';

export interface PdfSignals {
  /** Tamper flag ids: pdf_eof_revisions, modified_after_creation, pdf_producer_mismatch. */
  tamper: string[];
  /** Neutral demo-specimen mark — shown as a badge, never alters the verdict. */
  specimen: boolean;
  /** Email/URL domains found in the extracted text, first-seen order. */
  contactDomains: string[];
}

export interface PdfExtractResult {
  payload: DecodedPayload | null;
  text: string | null;
  /** Base64 JPEG of the first page — set when the PDF is image-only. */
  pageImageBase64: string | null;
  error: 'unreadable' | null;
  /** Document-integrity signals; null only when the file could not be parsed at all. */
  pdf: PdfSignals | null;
}

// anydoc renders PDFs as flowing Markdown, which collapses the strict 31-line
// SPC layout of a text-embedded QR-bill. Rebuild that layout from the fields
// so parseQrBill can validate it (indices per qrBill.ts IDX map).
export function rebuildSpcPayload(text: string): string | null {
  if (!/(^|\s)SPC(\s|$)/.test(text)) return null;
  const iban = text.match(/\b(?:CH|LI)\d{19}\b/)?.[0];
  if (!iban) return null;

  // Creditor name: 1-3 capitalized words right after the IBAN, stopping at
  // street-like tokens (best effort — feeds the biller-name lookup only).
  const afterIban = text.slice((text.indexOf(iban) + iban.length));
  const nameMatch = afterIban.match(
    /\s+([A-ZÀ-Þ][\w\u00C0-\u024F'’.-]+(?:\s+[A-ZÀ-Þ][\w\u00C0-\u024F'’.-]+){0,2})(?=\s|$)/,
  );
  const nameRaw = (nameMatch?.[1] || '').trim();
  const creditorName = nameRaw
    .split(/\s+/)
    .filter((w) => !/(strasse|str\.|weg|gasse|platz|allee|avenue|route|via|lawful)$/i.test(w) && !/\d/.test(w))
    .join(' ');

  // Best-effort Swiss postcode + town so the rebuilt bill can use the
  // structured (S) creditor address; fall back to combined (K) when absent.
  const addrMatch = afterIban.match(/\b([1-9]\d{3})\s+([A-ZÀ-Þ][\p{L}'’.-]+(?:\s+[\p{L}'’.-]+){0,2})/u);
  const addrType = addrMatch ? 'S' : 'K';
  const postcode = addrMatch?.[1] || '';
  const town = addrMatch?.[2]?.trim() || '';

  const amount = text.match(/\b(\d{1,9}\.\d{2})\b/)?.[1] || '';
  const currency = text.match(/\b(CHF|EUR)\b/)?.[1] || '';
  const reference = text.match(/\b\d{27}\b/)?.[0] || '';
  const refType = reference ? 'QRR' : '';

  const lines: string[] = new Array(31).fill('');
  lines[0] = 'SPC';
  lines[1] = '0200';
  lines[2] = '1';
  lines[3] = iban;
  lines[4] = addrType;
  lines[5] = creditorName;
  if (addrType === 'S') {
    lines[8] = postcode;
    lines[9] = town;
  }
  lines[10] = 'CH';
  lines[18] = amount;
  lines[19] = currency;
  lines[27] = refType;
  lines[28] = reference;
  lines[30] = 'EPD';
  return lines.join('\n') + '\n';
}

// Warm the heavy on-device assets (anydoc WASM + pdf.js worker) while online so
// the service worker has them cached before the user goes into airplane mode.
let warmed = false;
export async function warmPdfAssets(): Promise<void> {
  if (warmed || !navigator.onLine) return;
  warmed = true;
  try {
    const init = (await import('@firecrawl/anydoc-wasm')).default;
    await init();
  } catch { /* cache warming is best-effort */ }
  try {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
    await pdfjs.getDocument({ data: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]) }).promise.catch(() => {});
  } catch { /* cache warming is best-effort */ }
}

async function pdfjsLib() {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
  return pdfjs;
}

// pdf.js Metadata#getAll() map -> plain record for the pure pdfSignals checks.
function xmpSource(metadata: unknown): XmpSource {
  const getAll = (metadata as { getAll?: () => Record<string, unknown> } | null)?.getAll;
  if (typeof getAll === 'function') {
    try {
      return getAll.call(metadata);
    } catch {
      return null;
    }
  }
  return typeof metadata === 'string' ? metadata : null;
}

// Document-integrity signals (issue #3): %%EOF revision count, timezone-aware
// CreationDate/ModDate drift, Info-vs-XMP Producer mismatch, specimen mark.
// Best effort — many real bills have no metadata at all, which is not
// suspicious. Returns empty signals when the file cannot be parsed.
async function inspectPdfSignals(bytes: Uint8Array): Promise<Omit<PdfSignals, 'contactDomains'>> {
  const empty = { tamper: [] as string[], specimen: false };
  try {
    const pdfjs = await pdfjsLib();
    const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
    const meta = await doc.getMetadata();
    doc.destroy();
    const info = (meta.info || {}) as PdfInfoLike;
    const xmp = xmpSource(meta.metadata);
    return {
      tamper: pdfEditFlagIds(info, xmp, countPdfRevisions(bytes)),
      specimen: hasSpecimenMark(info, xmp),
    };
  } catch {
    return empty;
  }
}

const QR_RENDER_MAX_SIDE = 2400;
const QR_RENDER_MAX_SCALE = 4;

// Rasterize page 1 and run the shared multi-scale QR scanner on it. The QR
// code in a real QR-bill PDF is graphical, so text extraction alone misses it.
async function scanPdfQr(bytes: Uint8Array): Promise<string | null> {
  try {
    const pdfjs = await pdfjsLib();
    const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(QR_RENDER_MAX_SIDE / Math.max(base.width, base.height), QR_RENDER_MAX_SCALE);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(viewport.width));
    canvas.height = Math.max(1, Math.ceil(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      doc.destroy();
      return null;
    }
    await page.render({ canvasContext: ctx, viewport }).promise;
    doc.destroy();
    const hit = await scanCanvasSource(canvas, canvas.width, canvas.height);
    return hit?.data ?? null;
  } catch {
    return null;
  }
}

// Rasterize page 1 to a JPEG data URL via pdf.js for the vision-model fallback.
async function renderFirstPage(data: Uint8Array): Promise<string | null> {
  try {
    const pdfjs = await pdfjsLib();
    const doc = await pdfjs.getDocument({ data: data.slice() }).promise;
    const page = await doc.getPage(1);
    const viewport = page.getViewport({ scale: 1.5 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    await page.render({ canvasContext: ctx, viewport }).promise;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    doc.destroy();
    return dataUrl.slice(dataUrl.indexOf(',') + 1);
  } catch {
    return null;
  }
}

export async function extractPdf(file: File): Promise<PdfExtractResult> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const signalsP = inspectPdfSignals(bytes);

  // Text extraction first: cheap and deterministic for text-embedded SPC
  // payloads. Graphical QR scan and the vision fallback cover the rest.
  let markdown: string | null = null;
  try {
    const { default: init, toMarkdownBytes } = await import('@firecrawl/anydoc-wasm');
    await init();
    markdown = toMarkdownBytes(bytes, 'pdf').trim() || null;
  } catch (e) {
    if ((e as { code?: string })?.code !== 'needsOcr') {
      const meta = await signalsP;
      return { payload: null, text: null, pageImageBase64: null, error: 'unreadable', pdf: { ...meta, contactDomains: [] } };
    }
    // needsOcr: scanned/image-only PDF — handled by the fallbacks below.
  }

  const meta = await signalsP;
  const pdf: PdfSignals = { ...meta, contactDomains: extractContactDomains(markdown || '') };

  // 1) Payload embedded as SPC text.
  const textPayload = markdown
    ? decodePayload(markdown) ?? (() => {
        const rebuilt = rebuildSpcPayload(markdown);
        return rebuilt ? decodePayload(rebuilt) : null;
      })()
    : null;
  if (textPayload) {
    return { payload: textPayload, text: markdown, pageImageBase64: null, error: null, pdf };
  }

  // 2) Graphical QR code rasterized from page 1 — the common real-world case.
  const qrData = await scanPdfQr(bytes);
  if (qrData) {
    const payload = decodePayload(qrData);
    if (payload) {
      return { payload, text: markdown, pageImageBase64: null, error: null, pdf };
    }
  }

  // 3) Extracted text with no decodable payload: treat as a notice (SMS path).
  if (markdown) {
    return { payload: null, text: markdown, pageImageBase64: null, error: null, pdf };
  }

  // 4) Image-only PDF: render page 1 and let the caller route it to the
  // vision model (online) — same path as a screenshot upload.
  return { payload: null, text: null, pageImageBase64: await renderFirstPage(bytes), error: null, pdf };
}

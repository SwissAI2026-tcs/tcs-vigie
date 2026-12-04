// PDF QR-bill / notice text extraction via anydoc WASM — fully client-side
// and offline-capable (the wasm asset is cached by the service worker).
// Image-only (scanned) PDFs fall back to pdf.js rasterization + the Qwen
// vision model (online), mirroring the screenshot analysis path.
import { decodePayload } from './decode';
import type { DecodedPayload } from './decode';

export interface PdfExtractResult {
  payload: DecodedPayload | null;
  text: string | null;
  /** Base64 JPEG of the first page — set when the PDF is image-only. */
  pageImageBase64: string | null;
  error: 'unreadable' | null;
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

  const amount = text.match(/\b(\d{1,9}\.\d{2})\b/)?.[1] || '';
  const currency = text.match(/\b(CHF|EUR)\b/)?.[1] || '';
  const reference = text.match(/\b\d{27}\b/)?.[0] || '';
  const refType = reference ? 'QRR' : '';

  const lines: string[] = new Array(31).fill('');
  lines[0] = 'SPC';
  lines[1] = '0200';
  lines[2] = '1';
  lines[3] = iban;
  lines[4] = creditorName;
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

// Rasterize page 1 to a JPEG data URL via pdf.js for the vision-model fallback.
async function renderFirstPage(file: File): Promise<string | null> {
  try {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
    const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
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
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { default: init, toMarkdownBytes } = await import('@firecrawl/anydoc-wasm');
    await init();
    const markdown = toMarkdownBytes(bytes, 'pdf').trim();
    if (!markdown) {
      return { payload: null, text: null, pageImageBase64: await renderFirstPage(file), error: null };
    }

    const payload = decodePayload(markdown) || (() => {
      const rebuilt = rebuildSpcPayload(markdown);
      return rebuilt ? decodePayload(rebuilt) : null;
    })();
    if (payload) return { payload, text: markdown, pageImageBase64: null, error: null };
    return { payload: null, text: markdown, pageImageBase64: null, error: null };
  } catch (e) {
    const code = (e as { code?: string })?.code;
    if (code === 'needsOcr') {
      // Scanned pages: render page 1 and let the caller route it to the
      // vision model (online) — same path as a screenshot upload.
      return { payload: null, text: null, pageImageBase64: await renderFirstPage(file), error: null };
    }
    return { payload: null, text: null, pageImageBase64: null, error: 'unreadable' };
  }
}

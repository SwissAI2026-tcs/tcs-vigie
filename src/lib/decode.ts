import { parseQrBill } from './qrBill';
import { scanCanvasSource } from './qrScan';
import { checkUrl } from './urlCheck';
import type { QrBillResult } from './qrBill';
import type { UrlCheckResult } from './urlCheck';

export interface DecodedPayload {
  raw: string;
  qrBill: QrBillResult | null;
  url: UrlCheckResult | null;
  kind: 'qr_bill' | 'parking_url' | 'url' | 'sms' | 'voice' | 'text';
}

export function decodePayload(raw: string): DecodedPayload | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const bill = parseQrBill(trimmed);
  if (bill) return { raw: trimmed, qrBill: bill, url: null, kind: 'qr_bill' };

  const looksLikeUrl = /^(https?:\/\/|www\.)[^\s]+$/i.test(trimmed) || /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(trimmed);
  if (looksLikeUrl) {
    const url = checkUrl(trimmed);
    return { raw: trimmed, qrBill: null, url, kind: url.rootDomain && isParkingish(trimmed) ? 'parking_url' : 'url' };
  }

  // SMS/pasted text often embeds the dangerous link mid-sentence: keep the
  // full raw message AND attach URL checks so domain/HTTPS evidence surfaces.
  const embedded = trimmed.match(/(?:https?:\/\/|www\.)[^\s<>"']+/i);
  if (embedded) {
    return { raw: trimmed, qrBill: null, url: checkUrl(embedded[0]), kind: isParkingish(trimmed) ? 'parking_url' : 'text' };
  }

  return { raw: trimmed, qrBill: null, url: null, kind: 'text' };
}

function isParkingish(text: string): boolean {
  return /park|amende|busse|fine|metre|meter|parkhaus|parking/i.test(text);
}

export async function decodeImageFile(file: File): Promise<{ payload: DecodedPayload | null; error: string | null }> {
  let source: ImageBitmap | HTMLImageElement | null = null;
  let objectUrl: string | null = null;
  try {
    if (typeof createImageBitmap === 'function') {
      try {
        source = await createImageBitmap(file, { imageOrientation: 'from-image' });
      } catch {
        source = null;
      }
    }
    if (!source) {
      objectUrl = URL.createObjectURL(file);
      const image = new Image();
      image.src = objectUrl;
      await image.decode();
      source = image;
    }
    const width = source instanceof HTMLImageElement ? source.naturalWidth || source.width : source.width;
    const height = source instanceof HTMLImageElement ? source.naturalHeight || source.height : source.height;
    if (!width || !height) return { payload: null, error: 'decode_failed' };
    const found = await scanCanvasSource(source, width, height);
    if (!found) return { payload: null, error: 'no_qr' };
    return { payload: decodePayload(found.data), error: null };
  } catch {
    return { payload: null, error: 'decode_failed' };
  } finally {
    if (source && typeof (source as ImageBitmap).close === 'function') {
      (source as ImageBitmap).close();
    }
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

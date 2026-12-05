import jsQR from 'jsqr';
import { parseQrBill } from './qrBill';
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
  try {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { payload: null, error: 'canvas_unavailable' };
    ctx.drawImage(bitmap, 0, 0);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'attemptBoth' });
    if (!code) return { payload: null, error: 'no_qr' };
    return { payload: decodePayload(code.data), error: null };
  } catch {
    return { payload: null, error: 'decode_failed' };
  }
}

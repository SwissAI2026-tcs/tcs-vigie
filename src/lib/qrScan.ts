import jsQR from 'jsqr';
import type { QRCode } from 'jsqr';

const DECODE_SIZES = [600, 1200, 1600, 2048];
const DECODE_MAX_SIDE = 2048;
const FULL_REGION = { x: 0, y: 0, w: 1, h: 1 };
const TILE_REGIONS = [
  { x: 0, y: 0, w: 1, h: 0.55 },
  { x: 0, y: 0.45, w: 1, h: 0.55 },
  { x: 0, y: 0, w: 0.55, h: 0.55 },
  { x: 0.45, y: 0, w: 0.55, h: 0.55 },
  { x: 0, y: 0.45, w: 0.55, h: 0.55 },
  { x: 0.45, y: 0.45, w: 0.55, h: 0.55 },
];
const DECODE_ATTEMPTS = [
  ...DECODE_SIZES.map((size) => ({ size, region: FULL_REGION })),
  ...TILE_REGIONS.map((region) => ({ size: DECODE_MAX_SIDE, region })),
];

export interface ScanRegion {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  cw: number;
  ch: number;
}

export interface ScanResult {
  data: string;
  location: QRCode['location'] | null;
  region: ScanRegion;
}

export type ScanSource = (
  source: CanvasImageSource,
  width: number,
  height: number,
) => Promise<ScanResult | null>;

function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

export const scanCanvasSource: ScanSource = async (source, width, height) => {
  const canvas = makeCanvas(1, 1);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('canvas unavailable');

  const seen = new Set<string>();

  for (const attempt of DECODE_ATTEMPTS) {
    const region = attempt.region;
    const sx = Math.max(0, Math.round(width * region.x));
    const sy = Math.max(0, Math.round(height * region.y));
    const sw = Math.max(1, Math.min(Math.round(width * region.w), width - sx));
    const sh = Math.max(1, Math.min(Math.round(height * region.h), height - sy));
    const scale = Math.min(1, attempt.size / Math.max(sw, sh));
    const cw = Math.max(1, Math.round(sw * scale));
    const ch = Math.max(1, Math.round(sh * scale));

    // A small image can produce identical pixels for 1600 and 2048; skip it.
    const key = `${sx}:${sy}:${sw}:${sh}:${cw}:${ch}`;
    if (seen.has(key)) continue;
    seen.add(key);

    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    ctx.drawImage(source, sx, sy, sw, sh, 0, 0, cw, ch);

    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = jsQR(image.data, image.width, image.height, {
      inversionAttempts: 'attemptBoth',
    });
    if (code) {
      return { data: code.data, location: code.location ?? null, region: { sx, sy, sw, sh, cw, ch } };
    }

    // Keep the UI responsive between attempts.
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }

  return null;
};

export { isSoundFxEnabled as soundFxEnabled, playScannerBeep as playScanBeep } from './audioFeedback';

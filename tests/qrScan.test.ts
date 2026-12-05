import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installMemoryStorage } from './helpers';
import { playScanBeep, soundFxEnabled } from '../src/lib/qrScan';

// NOTE: scanCanvasSource (the tiled jsQR decoder from issue #4) requires a DOM
// canvas + ImageBitmap, so its dimension-dedupe/tiling logic cannot run under
// the node test environment. Only the localStorage-backed sound toggle is
// covered here; canvas decoding is exercised manually/via demo PDF tests.

describe('soundFxEnabled', () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = installMemoryStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('defaults to disabled (only explicit "1" enables)', () => {
    expect(soundFxEnabled()).toBe(false);
    store.set('vigie:soundfx', '0');
    expect(soundFxEnabled()).toBe(false);
    store.set('vigie:soundfx', '1');
    expect(soundFxEnabled()).toBe(true);
  });

  it('playScanBeep stays silent when sound FX are off', () => {
    expect(playScanBeep()).toBe(false);
  });
});

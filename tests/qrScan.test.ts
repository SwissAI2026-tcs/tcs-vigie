import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installMemoryStorage } from './helpers';
import { closeAudio } from '../src/lib/audioFeedback';
import { playScanBeep, soundFxEnabled } from '../src/lib/qrScan';

// NOTE: scanCanvasSource (the tiled jsQR decoder from issue #4) requires a DOM
// canvas + ImageBitmap, so its dimension-dedupe/tiling logic cannot run under
// the node test environment. The localStorage-backed sound toggle and WebAudio
// beep are covered here; canvas decoding is exercised via demo PDF tests.

function stubMockAudioContext() {
  const frequencies: number[] = [];
  class MockAudioContext {
    currentTime = 0;
    state: AudioContextState = 'running';
    destination = {};
    resume = vi.fn().mockResolvedValue(undefined);
    close = vi.fn().mockResolvedValue(undefined);
    createOscillator() {
      const osc = {
        type: 'sine' as OscillatorType,
        frequency: {
          setValueAtTime: vi.fn((freq: number) => {
            frequencies.push(freq);
          }),
        },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      return osc;
    }
    createGain() {
      return {
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
      };
    }
  }
  vi.stubGlobal('window', { AudioContext: MockAudioContext });
  return frequencies;
}

describe('soundFxEnabled & playScanBeep', () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = installMemoryStorage();
  });

  afterEach(() => {
    closeAudio();
    vi.unstubAllGlobals();
  });

  it('defaults to enabled and respects vigie:soundfx', () => {
    expect(soundFxEnabled()).toBe(true);
    store.set('vigie:soundfx', '0');
    expect(soundFxEnabled()).toBe(false);
    store.set('vigie:soundfx', '1');
    expect(soundFxEnabled()).toBe(true);
  });

  it('plays an 880 Hz lock-on beep when enabled and stays silent when muted', () => {
    const frequencies = stubMockAudioContext();
    expect(playScanBeep()).toBe(true);
    expect(frequencies).toEqual([880]);

    store.set('vigie:soundfx', '0');
    expect(playScanBeep()).toBe(false);
    expect(frequencies).toEqual([880]);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installMemoryStorage } from './helpers';
import {
  SOUNDFX_KEY,
  closeAudio,
  getSoundFx,
  isSoundFxEnabled,
  playGymCue,
  playNeutralCue,
  playScannerBeep,
  playVerdictCue,
  setSoundFx,
} from '../src/lib/audioFeedback';

interface RecordedTone {
  type: OscillatorType;
  freq: number;
  start: number;
  stop: number;
  volume: number;
}

function installWebAudioMock() {
  const tones: RecordedTone[] = [];
  const vibrate = vi.fn();

  class MockAudioContext {
    currentTime = 10;
    state: AudioContextState = 'running';
    destination = {};
    resume = vi.fn().mockResolvedValue(undefined);
    close = vi.fn().mockResolvedValue(undefined);

    createOscillator() {
      const tone: RecordedTone = { type: 'sine', freq: 0, start: 0, stop: 0, volume: 0 };
      tones.push(tone);
      const osc = {
        get type() {
          return tone.type;
        },
        set type(v: OscillatorType) {
          tone.type = v;
        },
        frequency: {
          setValueAtTime: vi.fn((freq: number) => {
            tone.freq = freq;
          }),
        },
        connect: vi.fn(),
        start: vi.fn((when: number) => {
          tone.start = when;
        }),
        stop: vi.fn((when: number) => {
          tone.stop = when;
        }),
      };
      // Attach last gain node reference via createGain below.
      lastOscTone = tone;
      return osc;
    }

    createGain() {
      const targetTone = lastOscTone;
      return {
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn((val: number) => {
            if (targetTone && val > targetTone.volume) {
              targetTone.volume = val;
            }
          }),
        },
        connect: vi.fn(),
      };
    }
  }

  let lastOscTone: RecordedTone | null = null;
  vi.stubGlobal('window', { AudioContext: MockAudioContext });
  vi.stubGlobal('navigator', { vibrate });
  return { tones, vibrate };
}

describe('sound FX preference', () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = installMemoryStorage();
  });

  afterEach(() => {
    closeAudio();
    vi.unstubAllGlobals();
  });

  it('defaults to enabled and persists the choice', () => {
    expect(getSoundFx()).toBe(true);
    expect(isSoundFxEnabled()).toBe(true);

    setSoundFx(false);
    expect(getSoundFx()).toBe(false);
    expect(isSoundFxEnabled()).toBe(false);
    expect(store.get(SOUNDFX_KEY)).toBe('0');

    setSoundFx(true);
    expect(isSoundFxEnabled()).toBe(true);
    expect(store.get(SOUNDFX_KEY)).toBe('1');
  });
});

describe('cue playback without WebAudio', () => {
  beforeEach(() => {
    installMemoryStorage();
  });

  afterEach(() => {
    closeAudio();
    vi.unstubAllGlobals();
  });

  it('playVerdictCue and playNeutralCue never throw without WebAudio', () => {
    setSoundFx(true);
    expect(() => playVerdictCue('high')).not.toThrow();
    expect(() => playVerdictCue('uncertain')).not.toThrow();
    expect(() => playVerdictCue('low')).not.toThrow();
    expect(() => playNeutralCue()).not.toThrow();
    expect(playScannerBeep()).toBe(false);
  });

  it('playGymCue never throws', () => {
    setSoundFx(true);
    expect(() => playGymCue('correct')).not.toThrow();
    expect(() => playGymCue('wrong')).not.toThrow();
  });
});

describe('QRCatch-aligned WebAudio & haptic cues', () => {
  beforeEach(() => {
    installMemoryStorage();
  });

  afterEach(() => {
    closeAudio();
    vi.unstubAllGlobals();
  });

  it('plays QRCatch red two-tone square alert + 140ms vibration for high risk', () => {
    const { tones, vibrate } = installWebAudioMock();
    playVerdictCue('high');
    expect(vibrate).toHaveBeenCalledWith([140]);
    expect(tones).toHaveLength(2);
    expect(tones[0]).toMatchObject({ type: 'square', freq: 740, start: 10, volume: 0.22 });
    expect(tones[1]).toMatchObject({ type: 'square', freq: 466, start: 10.22, volume: 0.22 });
  });

  it('plays QRCatch amber sine tone + 80ms vibration for uncertain risk', () => {
    const { tones, vibrate } = installWebAudioMock();
    playVerdictCue('uncertain');
    expect(vibrate).toHaveBeenCalledWith([80]);
    expect(tones).toHaveLength(1);
    expect(tones[0]).toMatchObject({ type: 'sine', freq: 622, start: 10, volume: 0.1 });
  });

  it('stays completely silent and still for low risk', () => {
    const { tones, vibrate } = installWebAudioMock();
    playVerdictCue('low');
    expect(vibrate).not.toHaveBeenCalled();
    expect(tones).toHaveLength(0);
  });

  it('plays QRCatch blue 415 Hz neutral tone with no vibration for unreadable/invalid scans', () => {
    const { tones, vibrate } = installWebAudioMock();
    playNeutralCue();
    expect(vibrate).not.toHaveBeenCalled();
    expect(tones).toHaveLength(1);
    expect(tones[0]).toMatchObject({ type: 'sine', freq: 415, start: 10, volume: 0.07 });
  });

  it('plays QRCatch 880 Hz scanner lock-on beep by default', () => {
    const { tones } = installWebAudioMock();
    expect(playScannerBeep()).toBe(true);
    expect(tones).toHaveLength(1);
    expect(tones[0]).toMatchObject({ type: 'sine', freq: 880, volume: 0.2 });
  });

  it('plays QRCatch disjoint practice tones with no vibration', () => {
    const { tones, vibrate } = installWebAudioMock();
    playGymCue('correct');
    playGymCue('wrong');
    expect(vibrate).not.toHaveBeenCalled();
    expect(tones.map((t) => t.freq)).toEqual([523, 784, 196]);
  });

  it('keeps vibration active while muting all tones when sound FX are off', () => {
    const { tones, vibrate } = installWebAudioMock();
    setSoundFx(false);
    playVerdictCue('high');
    playVerdictCue('uncertain');
    playNeutralCue();
    expect(playScannerBeep()).toBe(false);
    expect(vibrate).toHaveBeenNthCalledWith(1, [140]);
    expect(vibrate).toHaveBeenNthCalledWith(2, [80]);
    expect(tones).toHaveLength(0);
  });
});

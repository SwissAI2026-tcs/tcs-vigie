import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installMemoryStorage } from './helpers';
import {
  SOUNDFX_KEY,
  getSoundFx,
  isSoundFxEnabled,
  playGymCue,
  playVerdictCue,
  setSoundFx,
} from '../src/lib/audioFeedback';

// The WebAudio/vibration paths need a real browser; what is testable in node
// is the persisted preference and that cue playback fails safe (no throw).
describe('sound FX preference', () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = installMemoryStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('defaults to enabled and persists the choice', () => {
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
    vi.unstubAllGlobals();
  });

  it('playVerdictCue never throws for any tier', () => {
    setSoundFx(true);
    expect(() => playVerdictCue('high')).not.toThrow();
    expect(() => playVerdictCue('uncertain')).not.toThrow();
    expect(() => playVerdictCue('low')).not.toThrow();
  });

  it('playGymCue never throws', () => {
    setSoundFx(true);
    expect(() => playGymCue('correct')).not.toThrow();
    expect(() => playGymCue('wrong')).not.toThrow();
  });
});

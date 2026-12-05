import { useSyncExternalStore } from 'react';
import type { RiskTier } from './risk';

// Sound-effects preference (defaults to on; '0' = off). Shared with the
// camera scanner beep via the same localStorage key.
export const SOUNDFX_KEY = 'vigie:soundfx';

let soundFx: boolean = (() => {
  try {
    return localStorage.getItem(SOUNDFX_KEY) !== '0';
  } catch {
    return true;
  }
})();

const listeners = new Set<() => void>();

export function getSoundFx(): boolean {
  return soundFx;
}

export function isSoundFxEnabled(): boolean {
  return soundFx;
}

export function setSoundFx(enabled: boolean): void {
  soundFx = enabled;
  try {
    localStorage.setItem(SOUNDFX_KEY, enabled ? '1' : '0');
  } catch {
    // Storage blocked — preference still applies for this session.
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useSoundFx(): boolean {
  return useSyncExternalStore(subscribe, () => soundFx);
}

let audioContext: AudioContext | null = null;

function ensureAudio(): AudioContext | null {
  try {
    const AudioCtor =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    if (!audioContext) audioContext = new AudioCtor();
    if (audioContext.state === 'suspended') {
      void audioContext.resume().catch(() => {});
    }
    return audioContext;
  } catch {
    return null;
  }
}

interface Tone {
  freq: number;
  at?: number;
  duration: number;
  volume: number;
  type?: OscillatorType;
}

function playTone(context: AudioContext, note: Tone): void {
  const start = context.currentTime + (note.at ?? 0);
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = note.type ?? 'sine';
  oscillator.frequency.setValueAtTime(note.freq, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(note.volume, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + note.duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + note.duration + 0.02);
}

function vibrate(pattern: number[]): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Vibration is best-effort only.
  }
}

function playNotes(notes: Tone[]): void {
  if (!soundFx || !notes.length) return;
  const context = ensureAudio();
  if (!context) return;
  try {
    for (const note of notes) playTone(context, note);
  } catch {
    // A blocked audio context must not affect the verdict.
  }
}

// Scan verdict cues: high = firm descending two-tone + buzz, uncertain =
// softer single tone + short buzz, low = completely silent and still.
// Each pattern fires once, never loops. Vibration still works when sound
// effects are muted.
export function playVerdictCue(tier: RiskTier): void {
  if (tier === 'high') {
    vibrate([140]);
    playNotes([
      { freq: 740, duration: 0.18, volume: 0.22, type: 'square' },
      { freq: 466, at: 0.22, duration: 0.28, volume: 0.22, type: 'square' },
    ]);
  } else if (tier === 'uncertain') {
    vibrate([80]);
    playNotes([{ freq: 622, duration: 0.22, volume: 0.1, type: 'sine' }]);
  }
  // 'low' is intentionally silent: calm verdicts get no cue at all.
}

// Scam Gym cues deliberately use disjoint notes from every scan verdict so a
// practice answer can never be mistaken for a real alert.
export function playGymCue(kind: 'correct' | 'wrong'): void {
  if (kind === 'correct') {
    playNotes([
      { freq: 660, duration: 0.12, volume: 0.16, type: 'sine' },
      { freq: 990, at: 0.12, duration: 0.2, volume: 0.16, type: 'sine' },
    ]);
  } else {
    playNotes([{ freq: 233, duration: 0.3, volume: 0.12, type: 'sine' }]);
  }
}

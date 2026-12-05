import { useSyncExternalStore } from 'react';
import type { Lang } from './i18n';

// Persistent Voice mode preference (defaults to on; '0' = off).
const VOICE_MODE_KEY = 'vigie:voice:v1';

let voiceMode: boolean = (() => {
  try {
    return localStorage.getItem(VOICE_MODE_KEY) !== '0';
  } catch {
    return true;
  }
})();

const listeners = new Set<() => void>();

export function getVoiceMode(): boolean {
  return voiceMode;
}

export function setVoiceMode(enabled: boolean): void {
  voiceMode = enabled;
  try {
    localStorage.setItem(VOICE_MODE_KEY, enabled ? '1' : '0');
  } catch {
    // Storage blocked — preference still applies for this session.
  }
  if (!enabled) stopSpeech();
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useVoiceMode(): boolean {
  return useSyncExternalStore(subscribe, () => voiceMode);
}

// Fallback readout uses the device's built-in speech engine (works offline).
// Resolves when playback actually ends or is cancelled, so callers can keep
// an honest "speaking" state instead of flipping the button back early.
export function speakFallback(text: string, lang: Lang): Promise<void> {
  return new Promise((resolve) => {
    if (!voiceMode || !('speechSynthesis' in window)) return resolve();
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const voices: Record<Lang, string> = { fr: 'fr-CH', de: 'de-CH', it: 'it-CH', en: 'en-GB', es: 'es-ES', rm: 'de-CH' };
    utter.lang = voices[lang];
    utter.rate = 0.95;
    utter.onend = () => resolve();
    utter.onerror = () => resolve();
    window.speechSynthesis.speak(utter);
  });
}

export function stopSpeech(): void {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
}

let currentAudio: HTMLAudioElement | null = null;

export async function speak(text: string, lang: Lang, cloudBlob: Blob | null): Promise<void> {
  stopSpeech();
  if (!voiceMode) return;
  if (cloudBlob) {
    try {
      const audio = new Audio(URL.createObjectURL(cloudBlob));
      currentAudio = audio;
      await audio.play();
      await new Promise<void>((resolve) => {
        audio.onended = () => resolve();
        audio.onerror = () => resolve();
        audio.onpause = () => resolve();
      });
      return;
    } catch {
      // fall through to local speech
    }
  }
  await speakFallback(text, lang);
}

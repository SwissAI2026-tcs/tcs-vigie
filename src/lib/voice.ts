import type { Lang } from './i18n';

// Fallback readout uses the device's built-in speech engine (works offline).
export function speakFallback(text: string, lang: Lang): void {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  const voices: Record<Lang, string> = { fr: 'fr-CH', de: 'de-CH', it: 'it-CH', en: 'en-GB', es: 'es-ES', rm: 'de-CH' };
  utter.lang = voices[lang];
  utter.rate = 0.95;
  window.speechSynthesis.speak(utter);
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
  if (cloudBlob) {
    try {
      const audio = new Audio(URL.createObjectURL(cloudBlob));
      currentAudio = audio;
      await audio.play();
      return;
    } catch {
      // fall through to local speech
    }
  }
  speakFallback(text, lang);
}

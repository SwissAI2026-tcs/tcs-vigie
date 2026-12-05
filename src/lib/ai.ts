import type { Lang } from './i18n';
import { supabaseConfigured } from './supabase';
import { getVoiceMode } from './voice';

export interface AiAnalysis {
  flags: string[];
  explanation: string | null;
  detectedLang?: 'gsw' | null;
}

export interface AiOutcome {
  analysis: AiAnalysis | null;
  error: 'offline' | 'server' | null;
}

export async function runAiAnalysis(rawText: string, lang: Lang, piiStripped: string, signal?: AbortSignal): Promise<AiOutcome> {
  if (!supabaseConfigured || !navigator.onLine) return { analysis: null, error: 'offline' };
  try {
    const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/vigie-ai`;
    const res = await fetch(url, {
      method: 'POST',
      signal,
      headers: {
        Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      // piiStripped: PII already removed on-device before this call (FADP Art. 5/6)
      body: JSON.stringify({ text: piiStripped || rawText, lang }),
    });
    if (!res.ok) return { analysis: null, error: 'server' };
    const data = await res.json();
    if (!data || !Array.isArray(data.flags)) return { analysis: null, error: 'server' };
    return {
      analysis: {
        flags: data.flags.filter((f: unknown): f is string => typeof f === 'string'),
        explanation: typeof data.explanation === 'string' ? data.explanation : null,
        detectedLang: data.detected_lang === 'gsw' ? 'gsw' : null,
      },
      error: null,
    };
  } catch {
    return { analysis: null, error: 'offline' };
  }
}

export interface ImageAnalysis {
  flags: string[];
  explanation: string | null;
  text: string;
}

// FR-3.1: send a screenshot/photo to the vision model; only the extracted text
// is analyzed server-side, the raw image never leaves this call path.
export async function analyzeImage(file: File, lang: Lang, signal?: AbortSignal): Promise<{ analysis: ImageAnalysis | null; error: 'offline' | 'server' | null }> {
  if (!supabaseConfigured || !navigator.onLine) return { analysis: null, error: 'offline' };
  try {
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        resolve(result.slice(result.indexOf(',') + 1));
      };
      reader.onerror = () => reject(new Error('read_failed'));
      reader.readAsDataURL(file);
    });
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/vigie-ai`, {
      method: 'POST',
      signal,
      headers: {
        Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ imageBase64: base64, imageMime: file.type || 'image/jpeg', lang }),
    });
    if (!res.ok) return { analysis: null, error: 'server' };
    const data = await res.json();
    if (!data || !Array.isArray(data.flags)) return { analysis: null, error: 'server' };
    return {
      analysis: {
        flags: data.flags.filter((f: unknown): f is string => typeof f === 'string'),
        explanation: typeof data.explanation === 'string' ? data.explanation : null,
        text: typeof data.text === 'string' ? data.text : '',
      },
      error: null,
    };
  } catch {
    return { analysis: null, error: 'offline' };
  }
}

// FR-3.2: transcribe a voicemail clip via Whisper; the audio is analyzed and
// discarded, only the text transcript is returned.
export async function transcribeAudio(file: File, lang: Lang, signal?: AbortSignal): Promise<{ text: string | null; error: 'offline' | 'server' | 'too_large' | null }> {
  if (!supabaseConfigured || !navigator.onLine) return { text: null, error: 'offline' };
  if (file.size > 24 * 1024 * 1024) return { text: null, error: 'too_large' };
  try {
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/vigie-transcribe?lang=${lang}`, {
      method: 'POST',
      signal,
      headers: { Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}` },
      body: file,
    });
    if (!res.ok) return { text: null, error: 'server' };
    const data = await res.json();
    return { text: typeof data?.text === 'string' && data.text.trim() ? data.text : null, error: null };
  } catch {
    return { text: null, error: 'offline' };
  }
}

export async function speakWithCloud(text: string, lang: Lang): Promise<Blob | null> {
  if (!getVoiceMode() || !supabaseConfigured || !navigator.onLine) return null;
  try {
    const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/vigie-voice`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text, lang }),
    });
    if (!res.ok) return null;
    const blob = await res.blob();
    return blob.size > 1000 ? blob : null;
  } catch {
    return null;
  }
}

// Admin console: draft a multilingual campaign summary via Apertus. The cluster
// facts are already anonymized (artifact hash, counts, regions, domains).
export async function draftCampaignSummary(facts: string, lang: Lang): Promise<string | null> {
  if (!supabaseConfigured || !navigator.onLine) return null;
  try {
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/vigie-ai`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text: facts, lang }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const explanation = typeof data?.explanation === 'string' ? data.explanation.trim() : '';
    return explanation || null;
  } catch {
    return null;
  }
}

// FR-2: resolve a shortened link server-side (the device never fetches the
// destination). Returns the final domain, or null when unavailable/offline.
export async function resolveShortLink(url: string, signal?: AbortSignal): Promise<{ finalDomain: string; finalUrl: string } | null> {
  if (!supabaseConfigured || !navigator.onLine) return null;
  try {
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/vigie-resolve`, {
      method: 'POST',
      signal,
      headers: {
        Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ url }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.blocked || typeof data?.finalDomain !== 'string') return null;
    return { finalDomain: data.finalDomain, finalUrl: typeof data.finalUrl === 'string' ? data.finalUrl : url };
  } catch {
    return null;
  }
}

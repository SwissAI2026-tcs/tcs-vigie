import type { Lang } from './i18n';

export interface AiAnalysis {
  flags: string[];
  explanation: string | null;
}

export interface AiOutcome {
  analysis: AiAnalysis | null;
  error: 'offline' | 'server' | null;
}

export async function runAiAnalysis(rawText: string, lang: Lang, piiStripped: string): Promise<AiOutcome> {
  if (!navigator.onLine) return { analysis: null, error: 'offline' };
  try {
    const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/vigie-ai`;
    const res = await fetch(url, {
      method: 'POST',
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
      },
      error: null,
    };
  } catch {
    return { analysis: null, error: 'offline' };
  }
}

export async function speakWithCloud(text: string, lang: Lang): Promise<Blob | null> {
  if (!navigator.onLine) return null;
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

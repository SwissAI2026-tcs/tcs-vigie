import { corsHeaders } from './cors.ts';

interface AiRequestBody {
  text?: string;
  lang?: string;
  imageBase64?: string;
  imageMime?: string;
}

const INFOMANIAK_BASE = 'https://api.infomaniak.com';

// Model chains (PRD Phase 4): the Swiss model (Apertus) is always tried first
// for sovereignty; the chain degrades gracefully to other Infomaniak-hosted
// models when the primary is unavailable or misbehaves.
const EXPLAIN_CHAIN = ['swiss-ai/Apertus-v1.5-70B', 'Qwen/Qwen3.5-122B-A10B-FP8', 'Ministral-3-14B-Instruct-2512'];
const VISION_CHAIN = ['Qwen/Qwen3.5-122B-A10B-FP8', 'Ministral-3-14B-Instruct-2512'];

const LANG_NAME: Record<string, string> = {
  fr: 'French',
  de: 'German (Swiss Standard German)',
  it: 'Italian',
  en: 'English',
  es: 'Spanish',
  rm: 'Romansh (Rumantsch Grischun)',
  gsw: 'Swiss German (Schwizerdütsch, written in Standard German if unsure)',
};

function systemPrompt(lang: string): string {
  const language = LANG_NAME[lang] || 'French';
  return [
    'You are TCS Vigie, a Swiss anti-fraud assistant for older adults and drivers.',
    'Analyze the sanitized text of a potentially fraudulent message, SMS, postal notice, or voicemail transcript.',
    'Return STRICT JSON only (no markdown, no thinking block): {"flags": string[], "explanation": string}.',
    'Allowed flags: ai_urgency, ai_payment_request, ai_generic.',
    'The explanation must be calm, senior-friendly, max 3 short sentences, plain language, no jargon, no percentages.',
    `Write the explanation in ${language}.`,
  ].join(' ');
}

function visionPrompt(lang: string): string {
  const language = LANG_NAME[lang] || 'French';
  return [
    'This is a photo or screenshot that may contain a fraudulent QR code, parking ticket, Swiss Post notice, SMS or letter.',
    'Transcribe ALL visible text exactly (preserve sender name, amounts, IBANs, deadlines, links).',
    'Return STRICT JSON only (no markdown, no thinking block): {"text": string}.',
    'If the image contains no readable text, return {"text": ""}.',
  ].join(' ');
}

async function callChat(model: string, messages: unknown[], maxTokens: number): Promise<string | null> {
  const apiKey = Deno.env.get('INFOMANIAK_API_KEY');
  if (!apiKey) return null;
  try {
    const res = await fetch(`${INFOMANIAK_BASE}/1/ai/models/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model, messages, temperature: 0.2, max_tokens: maxTokens }),
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.choices?.[0]?.message?.content ?? null;
  } catch {
    return null;
  }
}

// Try each model in the chain until one answers. Returns the model too, so the
// response can show which engine produced the explanation.
async function callChatChain(models: string[], messages: unknown[], maxTokens: number): Promise<{ content: string | null; model: string | null }> {
  for (const model of models) {
    const content = await callChat(model, messages, maxTokens);
    if (content !== null && content.trim()) return { content, model };
  }
  return { content: null, model: null };
}

// Apertus emits a hidden <think>…</think> block before the JSON answer. Braces
// inside that block break naive JSON extraction, and a large block can consume
// the whole token budget — so strip it and take the last balanced {...} only.
function extractJson(content: string): string | null {
  const stripped = content.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/<think>[\s\S]*$/i, '');
  const matches = stripped.match(/\{[^{}]*\}/g);
  if (!matches || matches.length === 0) return null;
  const candidates = matches.filter((m) => m.includes('"explanation"') || m.includes('"flags"') || m.includes('"text"'));
  return (candidates[candidates.length - 1] || matches[matches.length - 1]) ?? null;
}

async function explainText(text: string, lang: string, forcedLang: string | null = null): Promise<{ flags: string[]; explanation: string | null; model: string | null; detected_lang: string | null }> {
  const allowed = new Set(['ai_urgency', 'ai_payment_request', 'ai_generic']);
  const outLang = forcedLang || lang;
  const { content, model } = await callChatChain(EXPLAIN_CHAIN, [
    { role: 'system', content: systemPrompt(outLang) },
    { role: 'user', content: sanitizeIndicators(text) },
  ], 800);
  const detected = forcedLang ? 'gsw' : null;
  if (!content || !content.trim()) return { flags: ['ai_generic'], explanation: null, model: null, detected_lang: detected };
  const jsonMatch = extractJson(content);
  if (!jsonMatch) return { flags: ['ai_generic'], explanation: null, model: null, detected_lang: detected };
  try {
    const parsed = JSON.parse(jsonMatch);
    const flags = Array.isArray(parsed.flags) ? parsed.flags.map(String).filter((f: string) => allowed.has(f)) : [];
    return {
      flags: flags.length ? flags : ['ai_generic'],
      explanation: typeof parsed.explanation === 'string' ? parsed.explanation : null,
      model,
      detected_lang: detected,
    };
  } catch {
    return { flags: ['ai_generic'], explanation: null, model: null, detected_lang: detected };
  }
}

async function extractImageText(imageBase64: string, imageMime: string, lang: string): Promise<string | null> {
  const { content } = await callChatChain(VISION_CHAIN, [
    { role: 'user', content: [
      { type: 'text', text: visionPrompt(lang) },
      { type: 'image_url', image_url: { url: `data:${imageMime};base64,${imageBase64}` } },
    ] },
  ], 800);
  if (content === null) return null;
  const jsonMatch = extractJson(content);
  if (!jsonMatch) return null;
  try {
    const parsed = JSON.parse(jsonMatch);
    return typeof parsed.text === 'string' ? parsed.text : null;
  } catch {
    return null;
  }
}

// PRD Phase 4: understand Schwizerdütsch, answer in Standard German. A light
// marker heuristic decides whether the input is dialect; if so the explanation
// is forced to Standard German regardless of the app's UI language.
const GSW_MARKERS = new RegExp(
  [
    '\\bisch\\b', '\\bhesch\\b', '\\bhend\\b', '\\bnid\\b', '\\bnüt\\b',
    '\\böppis\\b', '\\bvilmal\\b', '\\bgrüeza?\\b', '\\bgruezi\\b',
    '\\bgahn\\b', '\\bgönd\\b',
    '\\bgseit\\b', '\\bmer\\s+ha\\b', '\\bweun\\b', '\\bsich\\b.*\\bmerk\\b',
    '\\bnumme\\b', '\\bvo\\b', '\\bwyb\\b', '\\bchrüche\\b',
  ].join('|'),
  'i',
);

function detectSchwyzertuetsch(text: string): boolean {
  const markers = text.match(new RegExp(GSW_MARKERS.source, 'gi'));
  return !!markers && markers.length >= 2;
}
function sanitizeIndicators(text: string): string {
  // Defense in depth: even though the client strips PII, never forward long
  // digit sequences (references, IBAN fragments) or email addresses to models.
  return text
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, '[EMAIL]')
    .replace(/\b\d{6,}\b/g, '[REF]')
    .slice(0, 4000);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }
  try {
    const apiKey = Deno.env.get('INFOMANIAK_API_KEY');
    if (!apiKey) {
      return new Response(JSON.stringify({ error: 'ai_not_configured' }), {
        status: 503,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body: AiRequestBody = await req.json();
    const lang = typeof body.lang === 'string' && ['fr', 'de', 'it', 'en', 'es', 'rm'].includes(body.lang) ? body.lang : 'fr';

    // Vision path (FR-3.1): extract text from a screenshot/photo, then explain it.
    if (typeof body.imageBase64 === 'string' && body.imageBase64.length > 100) {
      const mime = /^image\/(png|jpe?g|webp|gif)$/i.test(body.imageMime || '') ? body.imageMime! : 'image/jpeg';
      const extracted = await extractImageText(body.imageBase64, mime, lang);
      if (extracted === null) {
        return new Response(JSON.stringify({ error: 'upstream_error' }), {
          status: 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      if (!extracted.trim()) {
        return new Response(JSON.stringify({ flags: ['ai_generic'], explanation: null, text: '' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const verdict = await explainText(extracted, lang);
      return new Response(JSON.stringify({ ...verdict, text: extracted }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const text = typeof body.text === 'string' ? body.text : '';
    if (!text.trim()) {
      return new Response(JSON.stringify({ error: 'empty_text' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Understand Schwizerdütsch, respond in Standard German (PRD-sanctioned
    // fallback): detect the dialect on the raw text, force a de explanation.
    const gsw = detectSchwyzertuetsch(text);
    const verdict = await explainText(text, lang, gsw ? 'de' : null);
    if (verdict === null) {
      return new Response(JSON.stringify({ error: 'upstream_error' }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify(verdict), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch {
    return new Response(JSON.stringify({ error: 'server_error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

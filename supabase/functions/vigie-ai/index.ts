import { corsHeaders } from './cors.ts';

interface AiRequestBody {
  text?: string;
  lang?: string;
}

const INFOMANIAK_BASE = 'https://api.infomaniak.com';

// Models per FR-3; the API key lives in edge function secrets (INFOMANIAK_API_KEY).
const VISION_MODEL = 'Qwen/Qwen3.5-122B-A10B-FP8';
const EXPLAIN_MODEL = 'swiss-ai/Apertus-v1.5-70B';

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
    const text = typeof body.text === 'string' ? body.text : '';
    const lang = typeof body.lang === 'string' && ['fr', 'de', 'it', 'en', 'es', 'rm'].includes(body.lang) ? body.lang : 'fr';
    if (!text.trim()) {
      return new Response(JSON.stringify({ error: 'empty_text' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const res = await fetch(`${INFOMANIAK_BASE}/1/ai/models/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: EXPLAIN_MODEL,
        messages: [
          { role: 'system', content: systemPrompt(lang) },
          { role: 'user', content: sanitizeIndicators(text) },
        ],
        temperature: 0.2,
        max_tokens: 400,
      }),
    });

    if (!res.ok) {
      return new Response(JSON.stringify({ error: 'upstream_error' }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const data = await res.json();
    const content: string = data?.choices?.[0]?.message?.content ?? '';
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return new Response(JSON.stringify({ flags: ['ai_generic'], explanation: null }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const parsed = JSON.parse(jsonMatch[0]);
    const allowed = new Set(['ai_urgency', 'ai_payment_request', 'ai_generic']);
    const flags = Array.isArray(parsed.flags) ? parsed.flags.map(String).filter((f: string) => allowed.has(f)) : [];
    return new Response(
      JSON.stringify({
        flags: flags.length ? flags : ['ai_generic'],
        explanation: typeof parsed.explanation === 'string' ? parsed.explanation : null,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch {
    return new Response(JSON.stringify({ error: 'server_error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

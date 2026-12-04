import { corsHeaders } from './cors.ts';

const ELEVEN_BASE = 'https://api.elevenlabs.io';
const VOICE_IDS: Record<string, string> = {
  fr: '21m00Tcm4TlvDq8ikWAM',
  de: 'pNInz6obpgDQGcFmaJgB',
  it: 'AZnzlk1XvdvUeBnXmlld',
  en: '9BWtsMINqrJLrRacOk9x',
  es: 'Xb7hH8MSUJpSbxdYzwlk',
  rm: 'pNInz6obpgDQGcFmaJgB',
};

const CHF_LABEL: Record<string, string> = {
  fr: 'francs suisses',
  de: 'Schweizer Franken',
  rm: 'francs svizzers',
  en: 'Swiss francs',
  it: 'franchi svizzeri',
  es: 'francos suizos',
};

function normalizeForSpeech(text: string, lang: string): string {
  // Text normalization before TTS so amounts, IBANs and domains read cleanly.
  const dotSpoken = lang === 'de' || lang === 'rm' ? ' Punkt ' : ' point ';
  return text
    .replace(/CHF\s?(\d+)/g, `$1 ${CHF_LABEL[lang] || CHF_LABEL.fr}`)
    .replace(/(\d{4,})(?=\d{4}\b)/g, '$1 ') // IBAN spacing handled client-side; keep digits grouped
    .replace(/\bIBAN\b/g, 'I-B-A-N')
    .replace(/https?:\/\//g, '')
    .replace(/\./g, dotSpoken);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }
  try {
    const apiKey = Deno.env.get('ELEVENLABS_API_KEY');
    if (!apiKey) {
      return new Response(JSON.stringify({ error: 'voice_not_configured' }), {
        status: 503,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { text, lang } = await req.json();
    if (typeof text !== 'string' || !text.trim()) {
      return new Response(JSON.stringify({ error: 'empty_text' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const voice = VOICE_IDS[lang] || VOICE_IDS.fr;
    const res = await fetch(`${ELEVEN_BASE}/v1/text-to-speech/${voice}`, {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text: normalizeForSpeech(text, lang),
        model_id: 'eleven_flash_v2_5',
      }),
    });

    if (!res.ok) {
      return new Response(JSON.stringify({ error: 'upstream_error' }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(res.body, {
      headers: {
        ...corsHeaders,
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return new Response(JSON.stringify({ error: 'server_error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

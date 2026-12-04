import { corsHeaders } from './cors.ts';

// FR-3.2: voicemail transcription via Whisper on Infomaniak.
// The Infomaniak transcription route is asynchronous: POST the audio, then poll
// the result endpoint until the batch completes.
const INFOMANIAK_BASE = 'https://api.infomaniak.com';
const MAX_POLL_MS = 45_000;
const POLL_INTERVAL_MS = 2_000;

interface SubmitResponse {
  batch_id?: string | number;
  id?: string | number;
  error?: unknown;
}

interface ResultResponse {
  status?: string;
  data?: { text?: string } | { text?: string }[];
  error?: unknown;
}

function productId(): string | null {
  const pid = Deno.env.get('INFOMANIAK_PRODUCT_ID');
  return pid && /^\d+$/.test(pid) ? pid : null;
}

async function pollBatch(productIdVal: string, batchId: string): Promise<string | null> {
  const deadline = Date.now() + MAX_POLL_MS;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
    const res = await fetch(`${INFOMANIAK_BASE}/1/ai/${productIdVal}/results/${batchId}`, {
      headers: { Authorization: `Bearer ${Deno.env.get('INFOMANIAK_API_KEY')}` },
    });
    if (!res.ok) continue;
    const body: ResultResponse = await res.json();
    const status = (body.status || '').toLowerCase();
    if (status === 'done' || status === 'completed' || status === 'success') {
      const out = await fetch(`${INFOMANIAK_BASE}/1/ai/${productIdVal}/results/${batchId}/download`, {
        headers: { Authorization: `Bearer ${Deno.env.get('INFOMANIAK_API_KEY')}` },
      });
      if (!out.ok) return null;
      const raw = await out.text();
      try {
        const parsed = JSON.parse(raw) as ResultResponse;
        const payload = parsed.data;
        if (Array.isArray(payload)) return payload.map((p) => p.text || '').join(' ').trim() || null;
        return payload?.text?.trim() || null;
      } catch {
        return raw.trim() || null;
      }
    }
    if (status === 'failed' || status === 'error') return null;
  }
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }
  try {
    const apiKey = Deno.env.get('INFOMANIAK_API_KEY');
    const pid = productId();
    if (!apiKey || !pid) {
      return new Response(JSON.stringify({ error: 'transcribe_not_configured' }), {
        status: 503,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const audio = await req.arrayBuffer();
    if (!audio || audio.byteLength < 512) {
      return new Response(JSON.stringify({ error: 'empty_audio' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (audio.byteLength > 24 * 1024 * 1024) {
      return new Response(JSON.stringify({ error: 'audio_too_large' }), {
        status: 413,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const url = new URL(req.url);
    const lang = typeof url.searchParams.get('lang') === 'string' ? url.searchParams.get('lang')! : '';
    const mime = req.headers.get('Content-Type') || 'audio/mpeg';

    const form = new FormData();
    const ext = mime.includes('wav') ? 'wav' : mime.includes('ogg') || mime.includes('opus') ? 'ogg'
      : mime.includes('mp4') || mime.includes('m4a') ? 'm4a' : mime.includes('flac') ? 'flac' : 'mp3';
    form.append('file', new Blob([audio], { type: mime }), `voicemail.${ext}`);
    form.append('model', 'whisper');

    const submit = await fetch(`${INFOMANIAK_BASE}/1/ai/${pid}/openai/audio/transcriptions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    });

    if (!submit.ok) {
      return new Response(JSON.stringify({ error: 'upstream_error' }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const submitted: SubmitResponse = await submit.json();
    const batchId = submitted.batch_id ? String(submitted.batch_id) : submitted.id ? String(submitted.id) : null;
    if (!batchId) {
      return new Response(JSON.stringify({ error: 'no_batch_id' }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const transcript = await pollBatch(pid, batchId);
    if (transcript === null) {
      return new Response(JSON.stringify({ error: 'transcription_timeout' }), {
        status: 504,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // The transcript is analyzed by the main AI function (text path); return it only.
    return new Response(JSON.stringify({ text: transcript, lang: lang || null }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch {
    return new Response(JSON.stringify({ error: 'server_error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

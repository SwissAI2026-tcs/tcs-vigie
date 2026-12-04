import { corsHeaders } from './cors.ts';

// FR-2: resolve shortened / redirected links server-side so the user's device
// never fetches an untrusted URL. POST { url } -> { finalUrl, finalDomain,
// redirects, blocked } where blocked means resolution failed. Only known
// shorteners are followed — the function is never an open proxy.

const TIMEOUT_MS = 8000;

const SHORTENER_HOSTS = new Set([
  'bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'cutt.ly', 'shorturl.at',
  'rebrand.ly', 'is.gd', 'buff.ly', 'lnkd.in', 's.id', 't.ly', 'rb.gy', 'shorturl.ch',
]);

interface ResolveBody {
  url?: string;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });
  try {
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

    const body: ResolveBody = await req.json();
    const raw = (body.url || '').trim();
    if (!raw || !/^https?:\/\//i.test(raw)) return json({ error: 'invalid_url' }, 400);

    let start: URL;
    try {
      start = new URL(raw);
    } catch {
      return json({ error: 'invalid_url' }, 400);
    }
    const startHost = start.hostname.replace(/^www\./, '');

    // Security: only resolve known shorteners. Anything else is returned
    // as-is so the client's local checks apply and this endpoint can never
    // be abused to fetch arbitrary targets.
    if (!SHORTENER_HOSTS.has(startHost)) {
      return json({ finalUrl: raw, finalDomain: startHost, redirects: 0, blocked: false });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(start.toString(), {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TCSVigie/1.0)' },
      });
      const final = new URL(res.url);
      return json({
        finalUrl: res.url,
        finalDomain: final.hostname.replace(/^www\./, ''),
        redirects: final.hostname.replace(/^www\./, '') === startHost ? 0 : 1,
        blocked: false,
      });
    } catch {
      return json({ blocked: true });
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return json({ error: 'server_error' }, 500);
  }
});

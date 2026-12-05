// Canonical Content-Security-Policy — single source of truth.
// Consumed by scripts/security-headers.mjs (the emitted `_headers` file and
// the `vite preview` middleware) and by vite.config.ts (the <meta> tag
// injected into index.html at build time).

const SUPABASE_WILDCARD = "https://*.supabase.co";

// connect-src is static but the Supabase project origin is deployment
// specific. `https://*.supabase.co` covers every hosted Supabase project;
// when VITE_SUPABASE_URL is known at build time its exact origin is added
// too, which also covers custom domains outside *.supabase.co.
function supabaseConnectSources(env) {
  const sources = [SUPABASE_WILDCARD];
  const raw = String(env?.VITE_SUPABASE_URL ?? "").trim();
  if (raw) {
    try {
      const origin = new URL(raw).origin;
      if (origin && origin !== "null" && !sources.includes(origin)) {
        sources.push(origin);
      }
    } catch {
      // Malformed VITE_SUPABASE_URL — the wildcard still applies.
    }
  }
  return sources;
}

function directives(env, { dataflow = false } = {}) {
  return [
    "default-src 'self'",
    // 'wasm-unsafe-eval' is required by @firecrawl/anydoc-wasm
    // (WebAssembly.instantiate). It does NOT permit eval()/new Function.
    // public/dataflow.html and public/ai-report.html are self-contained
    // viewers with inline <script> blocks, so they get their own relaxed policy.
    dataflow
      ? "script-src 'self' 'unsafe-inline'"
      : "script-src 'self' 'wasm-unsafe-eval'",
    `connect-src 'self' ${supabaseConnectSources(env).join(" ")}`,
    // pdf.js falls back to a blob: worker; the bundled
    // pdf.worker.min.mjs asset itself is same-origin ('self').
    "worker-src 'self' blob:",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    // React inline style={{}} attributes are governed by style-src-attr,
    // which engines without that directive resolve via style-src —
    // 'unsafe-inline' is required for both. The app ships no <style>
    // elements or inline scripts, so this does not weaken script security.
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    // /dataflow.html and /ai-report.html are embedded same-origin via <iframe> in App.tsx.
    "frame-src 'self'",
  ];
}

export function buildCsp(env = process.env, options = {}) {
  return directives(env, options).join("; ");
}

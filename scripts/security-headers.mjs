import { buildCsp } from "./csp.mjs";

/**
 * Security headers for the app shell (index.html and every SPA route).
 * Single source of truth for the emitted `_headers` file and the
 * `vite preview` middleware.
 */
export function securityHeaders(env = process.env) {
  return {
    "Content-Security-Policy": `${buildCsp(env)}; frame-ancestors 'none'`,
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy":
      "camera=(self), microphone=(self), geolocation=(self), payment=()",
    "X-Frame-Options": "DENY",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
  };
}

/**
 * Headers for /dataflow.html — a self-contained generated diagram viewer
 * with inline <script>/<style> that App.tsx embeds same-origin via
 * <iframe>. It keeps every app header except CSP (relaxed for its inline
 * code) and framing (must stay embeddable by this origin).
 */
export function dataflowCspHeader(env = process.env) {
  return `${buildCsp(env, { dataflow: true })}; frame-ancestors 'self'`;
}

/**
 * Cloudflare Pages `_headers` file contents.
 *
 * Pages merges every matching rule and joins duplicate header values with
 * commas, so the strict /* policy would also hit /dataflow.html. The
 * narrower rule below therefore detaches (`!`) the two conflicting
 * headers before setting the relaxed ones — detach only removes values
 * added by earlier rules, so file order matters.
 */
export function pagesHeaders(env = process.env) {
  const lines = ["/*"];
  for (const [name, value] of Object.entries(securityHeaders(env))) {
    lines.push(`  ${name}: ${value}`);
  }
  lines.push(
    "",
    "# /dataflow.html is framed same-origin by the app and ships inline",
    "# <script>/<style>; detach the strict /* values, then set relaxed ones.",
    "/dataflow.html",
    "  ! Content-Security-Policy",
    "  ! X-Frame-Options",
    `  Content-Security-Policy: ${dataflowCspHeader(env)}`,
    "  X-Frame-Options: SAMEORIGIN",
    "",
  );
  return lines.join("\n");
}

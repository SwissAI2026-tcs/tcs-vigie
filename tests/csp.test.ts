import { describe, expect, it } from 'vitest';
import { buildCsp } from '../scripts/csp.mjs';
import {
  dataflowCspHeader,
  pagesHeaders,
  securityHeaders,
} from '../scripts/security-headers.mjs';

const ENV = { VITE_SUPABASE_URL: 'https://abc123.supabase.co' };

describe('buildCsp', () => {
  it('locks down the app to self with the required directives', () => {
    const csp = buildCsp(ENV);
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval'");
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).toContain("img-src 'self' data: blob:");
    expect(csp).toContain("media-src 'self' blob:");
    expect(csp).toContain("font-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("frame-src 'self'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).not.toContain("script-src 'unsafe-inline'");
  });

  it('allows the Supabase wildcard and the env-derived origin in connect-src', () => {
    const csp = buildCsp(ENV);
    expect(csp).toContain('connect-src');
    expect(csp).toContain("'self'");
    expect(csp).toContain('https://*.supabase.co');
    expect(csp).toContain('https://abc123.supabase.co');
  });

  it('falls back to the wildcard when VITE_SUPABASE_URL is unset or malformed', () => {
    for (const env of [{}, { VITE_SUPABASE_URL: '' }, { VITE_SUPABASE_URL: 'not a url' }]) {
      const csp = buildCsp(env);
      expect(csp).toContain('https://*.supabase.co');
      expect(csp).not.toContain('not a url');
    }
  });

  it('uses a relaxed inline-script policy for the dataflow viewer', () => {
    const csp = buildCsp(ENV, { dataflow: true });
    expect(csp).toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(dataflowCspHeader(ENV)).toContain("frame-ancestors 'self'");
  });
});

describe('securityHeaders', () => {
  it('returns the full header table with a strict CSP', () => {
    const headers = securityHeaders(ENV);
    const csp = headers['Content-Security-Policy'];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(headers['Strict-Transport-Security']).toBe(
      'max-age=31536000; includeSubDomains',
    );
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Referrer-Policy']).toBe('no-referrer');
    expect(headers['Permissions-Policy']).toBe(
      'camera=(self), microphone=(self), geolocation=(self), payment=()',
    );
    expect(headers['X-Frame-Options']).toBe('DENY');
    expect(headers['Cross-Origin-Opener-Policy']).toBe('same-origin');
    expect(headers['Cross-Origin-Resource-Policy']).toBe('same-origin');
  });
});

describe('pagesHeaders', () => {
  it('emits a /* block plus detached relaxed /dataflow.html and /ai-report.html blocks', () => {
    const file = pagesHeaders(ENV);
    expect(file).toContain('/*');
    expect(file).toContain('/dataflow.html');
    expect(file).toContain('/ai-report.html');
    expect(file).toContain('! Content-Security-Policy');
    expect(file).toContain('! X-Frame-Options');
    expect(file).toContain("X-Frame-Options: SAMEORIGIN");
    expect(file).toContain("frame-ancestors 'self'");
    expect(file.indexOf('/*')).toBeLessThan(file.indexOf('/dataflow.html'));
    expect(file.indexOf('/*')).toBeLessThan(file.indexOf('/ai-report.html'));
  });
});

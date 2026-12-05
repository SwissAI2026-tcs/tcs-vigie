# TCS Vigie

**TCS Vigie** is a privacy-first, offline-capable, two-line anti-fraud Progressive Web App (PWA) for the Swiss public, built for the Swiss {ai} Weeks Lausanne Hackathon (*TCS Challenge: Building Switzerland's Collective Digital Defense*).

It helps older adults, drivers, and everyday users check Swiss QR-bills, parking QR codes, links, screenshots, PDFs, SMS messages, and voicemails for warning signs **before** they pay or click—with full airplane-mode support for on-device checks and optional Swiss-hosted AI and collective scam radar when online.

- **Live App:** <https://tcs-vigie-anti-scam-78wd.bolt.host>
- **Interactive Data Flow & Privacy Map:** <https://tcs-vigie-anti-scam-78wd.bolt.host/dataflow> (also in [`docs/dataflow/`](docs/dataflow/))
- **Interactive AI Usage, Models & Providers Report:** <https://tcs-vigie-anti-scam-78wd.bolt.host/ai-report> (also in [`docs/ai-report/`](docs/ai-report/))

---

## What We Built

### 1. Line 1 — On-Device First Line of Defense (Works in Airplane Mode)

All primary capture, parsing, and deterministic forensic checks run locally in the browser with zero required backend calls:

- **Multi-Channel Capture:**
  - Live rear-camera QR scanner ([`src/components/CameraScanner.tsx`](src/components/CameraScanner.tsx)) with multi-scale/tiled image decoding ([`src/lib/qrScan.ts`](src/lib/qrScan.ts)).
  - Image & screenshot upload (`jsQR`).
  - Client-side PDF inspection via `pdfjs-dist` and `@firecrawl/anydoc-wasm` ([`src/lib/pdfExtract.ts`](src/lib/pdfExtract.ts)) with asset precaching for airplane mode.
  - SMS/text paste and PWA `share_target` intake ([`public/manifest.webmanifest`](public/manifest.webmanifest)).
  - Audio file upload and live microphone recording (`MediaRecorder`) for voicemail checks.
- **Deterministic Forensics ([`src/engine/forensicAnalyzer.ts`](src/engine/forensicAnalyzer.ts)):**
  - **Swiss QR-bills ([`src/lib/qrBill.ts`](src/lib/qrBill.ts)):** SIX Implementation Guidelines v2.4 syntax, IBAN mod-97 and `CH`/`LI` validation, QR-IBAN / `QRR` / `SCOR` / `NON` rules, SIX bank master IID lookup ([`data/bankmaster_V3.csv`](data/bankmaster_V3.csv), including merged-bank concatenation), and biller amount-outlier checks.
  - **URLs & Parking Quishing ([`src/lib/urlCheck.ts`](src/lib/urlCheck.ts)):** Swiss brand allowlist, Levenshtein brand-lookalike & homoglyph detection, Shannon entropy scoring, HTTPS/port checks, and optional on-device GPS parking-zone cross-check.
  - **PDF Integrity ([`src/lib/pdfSignals.ts`](src/lib/pdfSignals.ts)):** Incremental revision (`%%EOF`) counting, post-creation modification delta, Info vs. XMP producer mismatch, neutral `Specimen` badge detection, and contact-domain extraction.
  - **Pre-LLM Privacy & Injection Hygiene ([`src/lib/promptInjection.ts`](src/lib/promptInjection.ts)):** Strips debtor/personal fields (`stripPii`) and hidden zero-width/bidi characters or prompt-injection patterns before any cloud AI call.
- **Advisory-Only Verdicts ([`src/lib/risk.ts`](src/lib/risk.ts)):**
  - Clear 3-tier outcomes (**Low** / **Uncertain** / **High**) that never claim a bill is "safe" and never block payments (FADP Art. 21).
  - One-tap context confirmation (*"Were you expecting this payment?"*), Web Audio synthesized verdict cues ([`src/lib/audioFeedback.ts`](src/lib/audioFeedback.ts)), and manual evidence export ([`src/components/EscalationSheet.tsx`](src/components/EscalationSheet.tsx)) for TCS Assista.

### 2. Line 2 — Swiss-Hosted AI, Collective Radar & Admin Console (When Online)

Cloud features are proxied through Supabase Edge Functions ([`supabase/functions/`](supabase/functions/)):

- **AI Analysis, Vision OCR & Transcription — Infomaniak AI (Switzerland):**
  - [`vigie-ai`](supabase/functions/vigie-ai/index.ts): Plain-language explanations (`EXPLAIN_CHAIN`: `swiss-ai/Apertus-v1.5-70B` → `Qwen/Qwen3.5-122B-A10B-FP8` → `Ministral-3-14B-Instruct-2512`), including Schwizerdütsch (`gsw`) detection answered in Standard German; plus fallback Vision OCR (`VISION_CHAIN`: `Qwen3.5-122B` → `Ministral-3-14B`) when no QR is found in a photo or scanned PDF.
  - [`vigie-transcribe`](supabase/functions/vigie-transcribe/index.ts): Async batch voicemail transcription using Infomaniak-hosted `whisper` (up to 24 MB; transcripts returned transiently and never stored).
- **Verdict Read-Aloud — ElevenLabs (US) + Local Fallback:**
  - [`vigie-voice`](supabase/functions/vigie-voice/index.ts): On-demand spoken verdict readouts via `eleven_flash_v2_5` with speech normalization (`CHF`, `I-B-A-N`, domain dots), automatically falling back to on-device `window.speechSynthesis` ([`src/lib/voice.ts`](src/lib/voice.ts)) when offline or when Schwizerdütsch is detected.
- **Off-Device Link Resolution & Signed Threat Feed:**
  - [`vigie-resolve`](supabase/functions/vigie-resolve/index.ts): Resolves 15 known URL shorteners server-side so the user's phone never visits suspect links.
  - [`vigie-feed`](supabase/functions/vigie-feed/index.ts): Serves an ECDSA P-256 / SHA-256 signed snapshot of active provider alerts and `k >= 3` Radar clusters, verified client-side ([`src/lib/feedCrypto.ts`](src/lib/feedCrypto.ts)) and cached for offline use.
- **Collective Radar (`k >= 3`) & `/admin` Console:**
  - Opt-in anonymized reporting ([`src/lib/privacy.ts`](src/lib/privacy.ts), [`src/lib/outbox.ts`](src/lib/outbox.ts) IndexedDB offline queue) with server-side HMAC hashing and coarse canton + day aggregation ([`src/views/RadarView.tsx`](src/views/RadarView.tsx)).
  - Allowlist-gated analyst console ([`src/views/AdminView.tsx`](src/views/AdminView.tsx)) for report triage, Apertus-drafted multilingual campaign warnings (human-approved before publication), temporary provider alerts with expiry, and a synthetic demo workbench.

### 3. Scam Gym, Accessibility & Languages

- **Scam Gym ([`src/components/ScamGym.tsx`](src/components/ScamGym.tsx)):** Interactive spot-the-scam drills with local-only points, weekly streaks, levels, and badges ([`src/lib/progress.ts`](src/lib/progress.ts)), plus local browser speech readouts.
- **6 UI Languages + Dialect Fallback ([`src/lib/i18n.ts`](src/lib/i18n.ts)):** French (`fr`), German (`de`), Italian (`it`), English (`en`), Spanish (`es`), and Romansh (`rm`), plus Schwizerdütsch (`gsw`) understanding.
- **Swiss High-Contrast Utility UI ([`DESIGN.md`](DESIGN.md)):** TCS Blue/Yellow/Red semantics, reduced-motion support, large touch targets, cold-launch splash screen, and a one-time anonymous-reporting opt-in ([`src/components/ConsentScreen.tsx`](src/components/ConsentScreen.tsx)).

---

## How to Run It

### Prerequisites

- **Node.js 20+** and **npm**
- *(Optional)* **Supabase CLI** if deploying or running the database migrations and Edge Functions locally

### 1. Install Dependencies

```sh
npm install
```

### 2. Run Locally (No `.env` Required for Line 1)

```sh
npm run dev
```

The app boots cleanly **without** `.env` credentials and runs all Line 1 on-device checks (QR scanning, PDF inspection, URL checks, Scam Gym) locally.

> **Note:** Mobile camera scanning (`getUserMedia`) and PWA home-screen installation require **HTTPS** (e.g., localhost, Tailscale Serve, or a deployed HTTPS preview). Plain HTTP LAN URLs disable the camera API in mobile browsers.

### 3. Production Build & Preview (PWA + Security Headers)

```sh
npm run build
npm run preview
```

- `npm run build` compiles the app into `dist/`, generates the Workbox service worker (`dist/sw.js`, precaching the `anydoc-wasm` bundle, `/dataflow.html`, and `/ai-report.html`), and emits `dist/_headers` with strict CSP and framing rules.
- `npm run preview` serves `dist/` locally and mirrors the same security headers from [`scripts/security-headers.mjs`](scripts/security-headers.mjs).

### 4. Enable Cloud Features (Optional `.env` & Supabase)

Copy [`.env.example`](.env.example) to `.env` and fill in your Supabase values:

```sh
cp .env.example .env
```

Frontend environment variables:
- `VITE_SUPABASE_URL` — Supabase project URL
- `VITE_SUPABASE_ANON_KEY` — Supabase anon/public key
- `VITE_FEED_PUBLIC_KEY` — Base64 SPKI DER ECDSA P-256 public key for verifying the signed offline threat feed (`vigie-feed`)

Backend Edge Function secrets (configured in Supabase, never in the frontend):
- `INFOMANIAK_API_KEY` — Required by `vigie-ai` and `vigie-transcribe`
- `INFOMANIAK_PRODUCT_ID` — Optional for `vigie-transcribe` (auto-discovered via `GET /1/ai` if unset)
- `ELEVENLABS_API_KEY` — Required by `vigie-voice`
- `FEED_PRIVATE_KEY` — PKCS#8 P-256 private key (base64 DER or PEM) for `vigie-feed`

Database schema and RPCs live in [`supabase/migrations/`](supabase/migrations/), and Edge Function config is in [`supabase/config.toml`](supabase/config.toml).

### 5. In-App Routes

The app uses `HashRouter` ([`src/App.tsx`](src/App.tsx)):

- `/#/fr/scan` (also `/de/`, `/it/`, `/en/`, `/es/`, `/rm/`) — Main scanner, `/radar`, `/gym`, and `/info` tabs
- `/#/admin` (or `/admin`) — Allowlist-gated analyst triage & campaign console
- `/#/dataflow` — Embedded interactive Data Flow & Privacy Map ([`public/dataflow.html`](public/dataflow.html))
- `/#/ai-report` — Embedded interactive AI Usage, Models & Providers Report ([`public/ai-report.html`](public/ai-report.html))

---

## Testing, Linting & Demo Specimens

Run the full verification suite:

```sh
npm run typecheck   # TypeScript check (tsconfig.app.json)
npm test            # Vitest suite (17 test files, 151 tests)
npm run lint        # ESLint
npm run build       # Production Vite + PWA build
```

Seven synthetic test PDFs (`demo-01` through `demo-07`, all using fictional entities and `.example` domains) live in [`demo/`](demo/) and are exercised by [`tests/pdfDemoFiles.test.ts`](tests/pdfDemoFiles.test.ts); see [`demo/README.md`](demo/README.md).

---

## Privacy & Security Architecture (Swiss FADP)

- **Reporter Anonymity:** No user accounts, device IDs, or IP logs; reports carry only coarse canton and day.
- **Artifact Pseudonymisation:** Private IBANs and phone numbers are keyed-hashed server-side with a secret pepper; phishing domains are stored in clear for Radar matching.
- **Strict CSP & Framing Headers:** [`scripts/csp.mjs`](scripts/csp.mjs) restricts `connect-src` to `'self'` and Supabase (no browser-to-LLM/ElevenLabs calls), while [`scripts/security-headers.mjs`](scripts/security-headers.mjs) isolates relaxed inline-script CSP exclusively to same-origin `/dataflow.html` and `/ai-report.html` iframes.

---

## Project Structure & Documentation

- [`src/`](src/) — React UI, views (`ScanView`, `RadarView`, `InfoView`, `AdminView`), forensic engine, and client libraries
- [`supabase/`](supabase/) — Edge Functions (`vigie-ai`, `vigie-transcribe`, `vigie-voice`, `vigie-resolve`, `vigie-feed`) and SQL migrations
- [`public/`](public/) — PWA manifest, icons, iOS splash screens, [`dataflow.html`](public/dataflow.html), and [`ai-report.html`](public/ai-report.html)
- [`scripts/`](scripts/) — Canonical CSP and `_headers` generators
- [`data/bankmaster_V3.csv`](data/bankmaster_V3.csv) — SIX Swiss bank master snapshot
- [`demo/`](demo/) — Synthetic PDF specimens and [`demo/README.md`](demo/README.md)
- [`tests/`](tests/) — Vitest unit & PDF specimen tests
- [`docs/README.md`](docs/README.md) — Architecture, DPO data flows, SIX IG v2.4 spec, and links to [`docs/dataflow/`](docs/dataflow/) and [`docs/ai-report/`](docs/ai-report/)
- [`PRD.md`](PRD.md) · [`PRODUCT.md`](PRODUCT.md) · [`DESIGN.md`](DESIGN.md) · [`implementation.md`](implementation.md) — Product, design, and implementation specs

# Project memory

## Product intent & audience

- "TCS Vigie Anti Scam" — hackathon MVP PWA (vite-react) for the TCS challenge / Swiss AI Weeks: helps TCS members and the Swiss public assess suspicious QR codes (QR-bills, parking quishing), messages, and voice scams in real time.
- Governed by an updated `PRD.md` (authoritative for scope): forensic analysis, synthetic Swiss datasets, k ≥ 3 collective radar clustering, Admin Console.
- Key requirements: offline capability, Swiss AI (Apertus via Infomaniak) integration, ElevenLabs voice, FADP privacy-by-design (no real PII; strip debtor identifiers locally before outbound requests/hashing).
- Multilingual; six locales behind per-locale dictionaries.

## Brand personality & voice

- Trustworthy, protective, clear — plain-language scam risk explanations and next-step advice.
- Advisory output is transparent and decomposed (named contributing factors); never an opaque raw percentage, never auto-blocking payments.
- Provider alerts shown as clearly labeled "Temporary advisory — issued by TCS" with expiry date.
- Gamified training (Anti-Scam Gym) keeps a playful, encouraging tone, localized per locale.

## Visual design & UX direction

- JSX + Tailwind + lucide-react icons only (per `.bolt/prompt`); `@/` path alias.
- Header language picker always available; language switching is low-friction.
- Voice read-aloud is first-class: ElevenLabs voices online, device speech synthesis offline fallback.
- Collective Threat Radar: inline SVG map of Switzerland, pulsing red markers per canton/region sized by report count, labeled with localized region name + count; no external map service (offline-safe). Includes weekly trend line, advisory feed for active payment-provider alerts, and a yellow demo button simulating incoming reports visibly crossing k ≥ 3 (good for live pitch).
- Anti-Scam Gym: Duolingo-style mini-game (30s timer, points + speed bonus, streak multiplier, confetti/stars results), works offline.
- Admin Console (secret `/admin` route): three tabs — Alerts (filter by channel/status, triage New/Under review/Confirmed/Dismissed, internal notes), Data Workbench (search, demo wave injection, one-tap demo reset preserving real reports, PII-exposure self-check), Provider Alerts (create with severity/region/expiry, toggle, delete).

## Decisions, constraints & rationale

- Forensic engine (`src/engine/forensicAnalyzer.ts`) is client-side and deterministic: SPC 0200 QR-bill checks (ISO mod-97, IID lookup against ~30 Swiss biller types, payee-vs-bank cross-check, QR-IBAN 30000–31999 + 27-digit QRR recursive mod-10, creditor/IBAN similarity, amount z-score vs. sector baseline); URL/quishing checks (Shannon entropy, `xn--`/homoglyphs, domain similarity vs. allowlist e.g. `paybyphone.ch`, optional coarse GPS/geohash zone match); urgency/persuasion signal extraction for text/voice.
- Combines deterministic rules + user context (`expected_payment`) + active temporary provider alerts + radar k ≥ 3 matches + Apertus output into LOW/UNCERTAIN/HIGH with decomposed factors.
- `src/data/syntheticSwissDatasets.ts`: ~30 Swiss billers (IIDs/IBAN prefixes, amount ranges), parking zones (Lausanne/Vaud + hubs, reference coords, allowlisted domains: paybyphone.ch, parkingpay.ch, easypark.ch, twint.ch, post.ch, sbb.ch), ~190 timestamped anonymized fraud events across channels (`qr_bill`, `parking_qr`, `sms`, `voice`) and cantons forming 12 campaign clusters (8–20 reports each, all ≥ k 3) over past 30 days.
- DB: `provider_alerts` table (match type domain/IID, severity, region, `expires_at`, `active`; public read of active, admin-only writes; all queries filter expired). Reports extended with triage `status`, admin `notes`, `synthetic` marker. Seeded reports share per-campaign artifact hashes so clusters reach k ≥ 3.
- Live enforcement: published provider alerts immediately surface in ScanView results and feed into the risk verdict; expired alerts stop applying automatically.
- PRD REST contracts (`/api/v1/...`) mapped to direct DB queries + row-level security — no separate API server for the MVP.
- i18n: per-locale dictionaries behind shared i18n module; all new analyzer flag ids and admin/radar strings added to Dict type + six locale files. Language resolution: explicit choice (persisted) → URL `lang` param → device language on first open.
- Edge functions: Apertus prompt receives selected-language instructions; no thinking mode with tool calling/JSON on Apertus; server-side text normalization for ElevenLabs Flash v2.5.
- All game mechanics and forensic checks client-side to stay offline-capable.
- Build order: migrations → datasets → engine → views (Radar, Admin, Scan integration) → locales. All PRD upgrades built and compiling cleanly.

## Open questions & assumptions

- Offline behavior for language switching and voice fallback not yet tested.
- Exact language persistence mechanism vs. URL param precedence unverified.
- Radar markers use approximate regional positioning; confirm whether precise geo-coordinates are needed.
- Gym timing/point values are initial guesses; may need tuning.
- Amount z-score baselines derive from synthetic data — validate realism against actual Swiss billing distributions post-hackathon.
- Confirm whether the six-locale list matches all i18n dictionaries.
- Parking-zone geohash coarseness for GPS comparison needs tuning.
- The two demo provider alerts in datasets are examples only; alerts should be published from the Admin Console as a live demo step.
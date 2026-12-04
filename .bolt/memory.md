# Project memory

## Product intent & audience

- "TCS Vigie Anti Scam" — hackathon MVP PWA (vite-react) for the TCS challenge / Swiss AI Weeks: helps TCS members and the Swiss public assess suspicious QR codes (QR-bills, parking quishing), messages, and voice scams in real time.
- Governed by an updated `PRD.md` (authoritative for scope): forensic analysis, synthetic Swiss datasets, k ≥ 3 collective radar clustering, Admin Console.
- Key requirements: offline capability, Swiss AI (Apertus via Infomaniak) integration, ElevenLabs voice, FADP privacy-by-design (no real PII; strip debtor identifiers locally before outbound requests/hashing).
- Multilingual; six locales (fr/de/it/en + others) behind per-locale dictionaries.

## Brand personality & voice

- Trustworthy, protective, clear — plain-language scam risk explanations and next-step advice.
- Advisory output is transparent and decomposed (named contributing factors); never an opaque raw percentage, never auto-blocking payments.
- Gamified training (Anti-Scam Gym) keeps a playful, encouraging tone, localized per locale.

## Visual design & UX direction

- JSX + Tailwind + lucide-react icons only (per `.bolt/prompt`); `@/` path alias.
- Header language picker always available; language switching is low-friction.
- Voice read-aloud is first-class: ElevenLabs voices online, device speech synthesis offline fallback.
- Collective Threat Radar: inline SVG map of Switzerland, pulsing red markers per canton/region sized by report count, labeled with localized region name + count; no external map service (offline-safe). Now extended with regional/trend context, an advisory feed for active payment-provider alerts, and a demo control simulating incoming reports crossing k ≥ 3.
- Anti-Scam Gym: Duolingo-style mini-game (30s/question timer, points + speed bonus, streak multiplier, animated feedback, confetti/stars results), works offline.
- Admin Console: three tabs — Alerts (filter, triage), Data Workbench (inspect/filter, seed/reset, wave simulation, PII-exposure check), Provider Alerts (create/toggle/expire/delete).

## Decisions, constraints & rationale

- Forensic engine (`src/engine/forensicAnalyzer.ts`) is client-side and deterministic: SPC 0200 QR-bill checks (ISO mod-97, IID lookup, QR-IBAN 30000–31999 + 27-digit QRR recursive mod-10, creditor/IBAN similarity, amount z-score vs. sector baseline); URL/quishing checks (Shannon entropy, `xn--`/homoglyphs, domain similarity vs. allowlist, optional coarse GPS/geohash zone match); urgency/persuasion signal extraction for text/voice.
- Combines deterministic rules + user context (`expected_payment`) + active temporary provider alerts + radar k ≥ 3 matches + Apertus output into LOW/UNCERTAIN/HIGH with decomposed factors.
- `src/data/syntheticSwissDatasets.ts`: ~30 Swiss billers (IIDs/IBAN prefixes, amount ranges), parking zones (Lausanne/Vaud + hubs, reference coords, allowlisted domains: paybyphone.ch, parkingpay.ch, easypark.ch, twint.ch, post.ch, sbb.ch), ~150 timestamped anonymized fraud events across channels (`qr_bill`, `parking_qr`, `sms`, `voice`) and cantons, temporary provider-alert seeds with `expires_at` + active flags.
- DB: `provider_alerts` table (match type domain/IID, severity, region, `expires_at`, `active`; public read of active, admin write; all queries filter expired). Reports extended with triage `status` (new/reviewing/confirmed/dismissed), admin `notes`, `synthetic` marker; seeded to make clusters cross k ≥ 3.
- Radar enforces k ≥ 3 on anonymized attacker-artifact clusters; expired provider alerts ignored everywhere.
- PRD REST contracts (`/api/v1/...`) mapped to direct DB queries + row-level security — no separate API server for the MVP.
- i18n: per-locale dictionaries behind shared i18n module; new analyzer flag ids get locale strings. Language resolution: explicit choice (persisted) → URL `lang` param → device language on first open.
- Edge functions: Apertus prompt receives selected-language instructions; no thinking mode with tool calling/JSON on Apertus; server-side text normalization for ElevenLabs Flash v2.5.
- All game mechanics and forensic checks client-side to stay offline-capable.
- Build order: migrations → datasets → engine → views (Radar, Admin, Scan integration) → locales.

## Open questions & assumptions

- Offline behavior for language switching and voice fallback not yet tested.
- Exact language persistence mechanism vs. URL param precedence unverified.
- Radar markers use approximate regional positioning; confirm whether precise geo-coordinates are needed.
- Gym timing/point values are initial guesses; may need tuning.
- Amount z-score baselines derive from synthetic data — validate realism against actual Swiss billing distributions post-hackathon.
- Confirm whether the six-locale list matches all i18n dictionaries (earlier discrepancy noted).
- Parking-zone geohash coarseness for GPS comparison needs tuning.
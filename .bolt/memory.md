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
- Anti-Scam Gym keeps a playful, encouraging tone, localized per locale.

## Visual design & UX direction

- JSX + Tailwind + lucide-react icons only (per `.bolt/prompt`); `@/` path alias.
- Header language picker always available; language switching is low-friction.
- Voice read-aloud is first-class: ElevenLabs voices online, device speech synthesis offline fallback; scan screen has a voice record button.
- Collective Threat Radar: inline SVG map of Switzerland, pulsing red markers per canton/region sized by report count, labeled with localized region name + count; no external map service (offline-safe). Includes weekly trend line, advisory feed for active payment-provider alerts, and a yellow demo button simulating reports visibly crossing k ≥ 3 (live pitch).
- Anti-Scam Gym: Duolingo-style mini-game (30s timer, points + speed bonus, streak multiplier, confetti/stars results), works offline.
- Admin Console (secret `/admin` route): three tabs — Alerts (filter by channel/status, triage New/Under review/Confirmed/Dismissed, internal notes), Data Workbench (search, demo wave injection, one-tap demo reset preserving real reports, PII-exposure self-check), Provider Alerts (create with severity/region/expiry, toggle, delete).
- Published provider alerts surface as a labeled banner in ScanView results.

## Decisions, constraints & rationale

- Forensic engine (`src/engine/forensicAnalyzer.ts`), client-side and deterministic: SPC 0200 QR-bill checks (ISO mod-97, IID lookup vs ~30 Swiss biller types, payee-vs-bank cross-check, QR-IBAN 30000–31999 + 27-digit QRR recursive mod-10, creditor/IBAN similarity, amount z-score vs sector baseline); URL/quishing checks (Shannon entropy, `xn--`/homoglyphs, domain similarity vs allowlist e.g. `paybyphone.ch`, coarse GPS/geohash zone match — engine built but not yet wired to a location prompt); urgency/persuasion phrase extraction for text/voice.
- Verdict = deterministic rules + user context (`expected_payment`) + active provider alerts + radar k ≥ 3 matches + Apertus output → LOW/UNCERTAIN/HIGH with decomposed factors.
- `src/data/syntheticSwissDatasets.ts`: ~30 billers (IIDs/IBAN prefixes, amount ranges), 12 parking zones (Lausanne/Vaud + hubs, ref coords; allowlisted domains: paybyphone.ch, parkingpay.ch, easypark.ch, twint.ch, post.ch, sbb.ch), ~190 anonymized fraud events across channels (`qr_bill`, `parking_qr`, `sms`, `voice`) forming 12 campaign clusters (8–20 reports, all ≥ k 3) over 30 days, seeded into DB.
- DB: `provider_alerts` table (domain/IID match type, severity, region, `expires_at`, `active`; public read of active, admin-only writes; queries filter expired). Reports extended with triage `status`, admin `notes`, `synthetic` marker; seeded reports share per-campaign artifact hashes so clusters reach k ≥ 3.
- PRD REST contracts (`/api/v1/...`) mapped to direct DB queries + row-level security — no separate API server for the MVP.
- AI pipeline deployed: Qwen vision OCR (screenshots without QR codes), Whisper voicemail transcription (needs Infomaniak AI product ID; currently returns "temporarily unavailable"), Apertus explanations with selected-language instructions; no thinking mode with tool calling/JSON on Apertus; server-side text normalization for ElevenLabs Flash v2.5.
- i18n: per-locale dictionaries behind shared i18n module; analyzer flag ids and admin/radar strings in Dict type + six locale files. Language resolution: explicit choice (persisted) → URL `lang` param → device language on first open. Schwizerdütsch is not a selectable app locale.
- All game mechanics and forensic checks client-side to stay offline-capable.

## Open questions & assumptions

- Not yet implemented (per PRD): wiring GPS capture into scan flow (engine check exists but never triggers), Whisper product-ID setting, admin audit-log table, CSV export in Data Workbench, Apertus 8B fallback on 70B failure, Ministral vision option (only Qwen wired), Schwizerdütsch as app locale, PDF-producer metadata heuristic for QR-bills. Only the first two affect the live demo.
- Offline behavior for language switching and voice fallback untested.
- Language persistence vs URL param precedence unverified.
- Radar markers use approximate regional positioning; precise geo-coordinates may not be needed.
- Gym timing/point values are initial guesses; may need tuning.
- Amount z-score baselines derive from synthetic data — validate against real Swiss billing distributions post-hackathon.
- Confirm the six-locale list matches all i18n dictionaries.
- Parking-zone geohash coarseness for GPS comparison needs tuning.
- The two demo provider alerts in datasets are examples only; alerts should be published from Admin Console as a live demo step.
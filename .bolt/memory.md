# Project memory

## Product intent & audience

- "TCS Vigie Anti Scam" — hackathon MVP PWA (vite-react) for the TCS challenge / Swiss AI Weeks: helps TCS members and the Swiss public assess suspicious QR codes (QR-bills, parking quishing), messages, and voice scams in real time.
- Governed by `PRD.md` (authoritative for scope): forensic analysis, synthetic Swiss datasets, k ≥ 3 collective radar clustering, Admin Console.
- Key requirements: offline capability, Swiss AI (Apertus via Infomaniak) integration, ElevenLabs voice, FADP privacy-by-design (no real PII; strip debtor identifiers locally before outbound requests/hashing).
- Multilingual; six locales behind per-locale dictionaries.

## Brand personality & voice

- Trustworthy, protective, clear — plain-language scam risk explanations and next-step advice.
- Advisory output transparent and decomposed (named contributing factors); never an opaque raw percentage, never auto-blocking payments.
- Provider alerts shown as clearly labeled "Temporary advisory — issued by TCS" with expiry date.
- Anti-Scam Gym keeps a playful, encouraging tone, localized per locale.

## Visual design & UX direction

- JSX + Tailwind + lucide-react icons only (per `.bolt/prompt`); `@/` path alias.
- Header language picker always available; language switching low-friction.
- Voice read-aloud first-class: ElevenLabs online, device speech synthesis offline fallback; scan screen has voice record button plus a "Upload a PDF (QR bill)" button beside it.
- Collective Threat Radar: inline SVG map of Switzerland, pulsing red markers per canton sized by report count, labeled with localized region name + count; no external map service (offline-safe). Now includes: canton/region filter chips with live counts and spike indicators (tap chip or marker to filter the feed), artifact-type filter (QR-bill, parking, web, SMS, voice), live stats row (active threats, total reports, cantons affected), weekly trend line, advisory feed, yellow demo button simulating reports crossing k ≥ 3. Auto-refresh every 60 s when tab visible/online plus manual refresh (hidden offline).
- Anti-Scam Gym: Duolingo-style mini-game (30s timer, points + speed bonus, streak multiplier, confetti/stars), works offline.
- Admin Console (secret `/admin` route): Alerts tab opens with a four-card stats grid (QR/messages scanned, scans flagged high risk, total reports, last 24 h), then Alerts (filter/triage, internal notes), Data Workbench (search, demo wave injection, one-tap demo reset, PII self-check), Provider Alerts (create/toggle/delete); campaigns tab has a hotspot map of exact GPS points (grouped at same spot).
- Published provider alerts surface as a labeled banner in ScanView results.

## Decisions, constraints & rationale

- Forensic engine (`src/engine/forensicAnalyzer.ts`), client-side and deterministic: SPC 0200 QR-bill checks (ISO mod-97, IID lookup vs ~30 Swiss biller types, payee-vs-bank cross-check, QR-IBAN 30000–31999 + 27-digit QRR recursive mod-10, creditor/IBAN similarity, amount z-score); URL/quishing checks (Shannon entropy, `xn--`/homoglyphs, domain similarity vs allowlist, GPS/geohash zone match); urgency/persuasion phrase extraction.
- Verdict = deterministic rules + user context (`expected_payment`) + provider alerts + radar k ≥ 3 + Apertus output → LOW/UNCERTAIN/HIGH with decomposed factors.
- `src/data/syntheticSwissDatasets.ts`: ~30 billers, 12 parking zones (allowlisted domains incl. paybyphone.ch, twint.ch, post.ch, sbb.ch), ~190 anonymized fraud events forming 12 campaign clusters (8–20 reports, all ≥ k 3) over 30 days, seeded into DB.
- **GPS (built):** location requested on every scan type with consent note; exact coordinates stored only when the user submits a report, in a separate admin-only table (RLS: allowlisted signed-in admins only); public radar/feed show canton-level aggregates only. Coordinates never linked to identity; deleted by the daily 90-day retention job with the raw report. Coordinates flow through the offline queue.
- DB: `provider_alerts` table (public read of active, admin-only writes); reports extended with triage `status`, admin `notes`, `synthetic` marker; seeded reports share per-campaign artifact hashes so clusters reach k ≥ 3.
- Admin stats: separate anonymous `scan_events` counter table — one row per completed analysis (check type + verdict only). Counted online only; admin-only read, public write-only. ScanView pings counter after each completed analysis. Labels translated in all six locales.
- PRD REST contracts mapped to direct DB queries + row-level security — no separate API server for the MVP.
- AI pipeline deployed: Qwen vision OCR, Whisper voicemail transcription (needs Infomaniak product ID; returns "temporarily unavailable"), Apertus explanations; no thinking mode with tool calling/JSON on Apertus; server-side text normalization for ElevenLabs Flash v2.5.
- i18n: per-locale dictionaries behind shared i18n module; language resolution: explicit choice (persisted) → URL `lang` param → device language. Schwizerdütsch not a selectable locale. New radar filter/stat strings added to all six dictionaries.
- All game mechanics and forensic checks client-side to stay offline-capable.
- PDF QR-bill upload: `@firecrawl/anydoc-wasm`, on-device and offline once cached; same SPC math checks as scanned QR. Image-only PDFs prompt user to photograph the QR code.
- `parseQrBill` splits on single newlines to preserve empty SPC fields (fixed 31-line check); demo "Tampered QR bill" payload correctly flags bad IBAN.

### Remaining-work plan (agreed phased roadmap, not yet built)

- Phase 1 — demo-critical: fix intermittent empty Apertus explanations + in-app fallback; explicit pre-caching on first load (bank list, WASM PDF reader, advisories); Infomaniak Whisper product-ID setting and end-to-end voicemail verification.
- Phase 2 — detection signals: PDF metadata/tamper heuristics; server-side (edge function) resolution of shortened links — client never fetches untrusted URLs; radar canton-spike indicators surfaced as verdict factors (chip-level spike indicators now built; verdict-factor wiring remains).
- Phase 3 — FADP hardening: move identifier hashing to server-side keyed HMAC (client currently salts locally); template-variant clustering of similar cleaned SMS/voice text via existing edge function. (90-day retention now also covers exact GPS points.)
- Phase 4 — polish: admin roles (Fraud Analyst, Security Reviewer, Read-Only Auditor) + immutable audit log; CSV export in Data Workbench; PWA share target prefilling scan flow; AI fallbacks (Apertus 8B, Ministral vision); Schwizerdütsch input detected → standard German explanation + voice.
- Build order: Phase 1 → visible Phase 2 factors (PDF tamper) → privacy → polish. Pending user confirmation: whether Phase 1 starts immediately, and whether server-side hashing (affects clustering) is safe mid-hackathon or deferred.

## Open questions & assumptions

- Awaiting user answers: (1) start all of Phase 1 now or only demo-blocking items; (2) timing of server-side HMAC hashing change given clustering impact.
- Not yet implemented (per PRD): Whisper product-ID setting, admin audit-log/roles, CSV export, Apertus 8B fallback, Ministral vision option, Schwizerdütsch locale, PDF metadata tamper heuristic, shortened-link resolution, template-variant clustering, share target, canton-spike indicators as verdict factors.
- PDF pipeline verified end-to-end only with a synthetic QR-bill PDF; real-world PDFs may surface field-reconstruction edge cases.
- Offline behavior for language switching and voice fallback untested; language persistence vs URL param precedence unverified. Service worker caches only visited assets — pre-caching not yet in place.
- GPS geohash coarseness tuning; exact-coordinate density could raise re-identification concerns in low-population spots — watch at demo.
- Amount z-score baselines derive from synthetic data — validate against real Swiss billing distributio…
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
- Collective Threat Radar: inline SVG map of Switzerland, pulsing red markers per canton/region sized by report count, labeled with localized region name + count; no external map service (offline-safe). Includes weekly trend line, advisory feed, and a yellow demo button simulating reports crossing k ≥ 3 (live pitch).
- Anti-Scam Gym: Duolingo-style mini-game (30s timer, points + speed bonus, streak multiplier, confetti/stars), works offline.
- Admin Console (secret `/admin` route): Alerts tab opens with a four-card stats grid (QR/messages scanned, scans flagged high risk, total reports, last 24 h), then Alerts (filter/triage, internal notes), Data Workbench (search, demo wave injection, one-tap demo reset, PII self-check), Provider Alerts (create/toggle/delete).
- Published provider alerts surface as a labeled banner in ScanView results.

## Decisions, constraints & rationale

- Forensic engine (`src/engine/forensicAnalyzer.ts`), client-side and deterministic: SPC 0200 QR-bill checks (ISO mod-97, IID lookup vs ~30 Swiss biller types, payee-vs-bank cross-check, QR-IBAN 30000–31999 + 27-digit QRR recursive mod-10, creditor/IBAN similarity, amount z-score); URL/quishing checks (Shannon entropy, `xn--`/homoglyphs, domain similarity vs allowlist, GPS/geohash zone match — built but not wired to a location prompt); urgency/persuasion phrase extraction.
- Verdict = deterministic rules + user context (`expected_payment`) + provider alerts + radar k ≥ 3 + Apertus output → LOW/UNCERTAIN/HIGH with decomposed factors.
- `src/data/syntheticSwissDatasets.ts`: ~30 billers, 12 parking zones (allowlisted domains incl. paybyphone.ch, twint.ch, post.ch, sbb.ch), ~190 anonymized fraud events forming 12 campaign clusters (8–20 reports, all ≥ k 3) over 30 days, seeded into DB.
- DB: `provider_alerts` table (public read of active, admin-only writes); reports extended with triage `status`, admin `notes`, `synthetic` marker; seeded reports share per-campaign artifact hashes so clusters reach k ≥ 3.
- Admin stats: separate anonymous `scan_events` counter table — one row per completed analysis (check type + verdict only, no identifier/hash/precise timestamp). Counted online only (offline scans not counted); admin-only read, public write-only. ScanView pings counter after each completed analysis. Stat labels translated in all six locales.
- PRD REST contracts mapped to direct DB queries + row-level security — no separate API server for the MVP.
- AI pipeline deployed: Qwen vision OCR, Whisper voicemail transcription (needs Infomaniak product ID; returns "temporarily unavailable"), Apertus explanations; no thinking mode with tool calling/JSON on Apertus; server-side text normalization for ElevenLabs Flash v2.5.
- i18n: per-locale dictionaries behind shared i18n module; language resolution: explicit choice (persisted) → URL `lang` param → device language. Schwizerdütsch not a selectable locale.
- All game mechanics and forensic checks client-side to stay offline-capable.
- PDF QR-bill upload: uses `@firecrawl/anydoc-wasm` (browser WASM build — plain `@firecrawl/anydoc` is Node-only), fully on-device and offline once cached. Runs the same SPC math checks as scanned QR. Reconstruction step rebuilds the SPC payload from extracted fields for text-embedded bills; SMS-style analysis handles unstructured text; image-only (scanned) PDFs prompt user to photograph the QR code instead. New locale strings across all six languages.
- `parseQrBill` splits on single newlines to preserve empty SPC fields (fixed line positions required for the 31-line check); demo "Tampered QR bill" payload was one line short — fixed, now correctly flags bad IBAN.
- PDF metadata/tamper heuristics (PRD item) remain separate and unimplemented.

## Open questions & assumptions

- Not yet implemented (per PRD): wiring GPS capture into scan flow, Whisper product-ID setting, admin audit-log, CSV export in Data Workbench, Apertus 8B fallback, Ministral vision option, Schwizerdütsch locale, PDF-producer metadata heuristic. First two affect the live demo most.
- PDF pipeline verified end-to-end only with a synthetic QR-bill PDF; real-world PDFs vary — field-reconstruction edge cases may surface.
- Offline behavior for language switching and voice fallback untested; language persistence vs URL param precedence unverified.
- Radar markers use approximate regional positioning; precise geos may not be needed. Gym timing/points may need tuning.
- Amount z-score baselines derive from synthetic data — validate against real Swiss billing distributions post-hackathon.
- Confirm the six-locale list matches all i18n dictionaries; parking-zone geohash coarseness needs tuning.
- Demo provider alerts in datasets are examples only; publish real ones from Admin Console as a live demo step.
- Scan counters start at zero in production; offline scans uncounted — acceptable for demo, but note undercounting if offline usage matters post-hackathon.
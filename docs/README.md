# TCS Vigie — Architecture & Compliance Documentation

Documentation index for **TCS Vigie**, a privacy-first, offline-capable two-line anti-fraud PWA built for the Swiss {ai} Weeks Lausanne Hackathon (TCS Challenge: *Building Switzerland's Collective Digital Defense*).

---

## Interactive Data Flow & Privacy Map

View the live interactive diagram online:
**<https://tcs-vigie-anti-scam-78wd.bolt.host/dataflow>**

The same self-contained diagram is also served inside the app at `/dataflow` and stored in `docs/dataflow/`:

- [`dataflow/tcs-vigie-dataflow.html`](dataflow/tcs-vigie-dataflow.html) — Standalone interactive HTML dataflow & privacy map
- [`dataflow/tcs-vigie-dataflow.json`](dataflow/tcs-vigie-dataflow.json) — Structured diagram source defining stages, nodes, and four interactive focus views:
  1. **PII boundary** — What leaves the device, and in what form
  2. **Offline mode** — Service worker, IndexedDB outbox, and cached alert snapshot
  3. **AI pipeline** — Model calls proxied through Supabase edge functions
  4. **Radar & admin** — Anonymized reporting, `k >= 3` aggregation, and allowlist-gated triage & provider alerts
- Visual verification captures (`1440×900` and `2048×1320`, light & dark):
  - [`dataflow/tcs-vigie-dataflow.visual-check.1440x900.light.png`](dataflow/tcs-vigie-dataflow.visual-check.1440x900.light.png)
  - [`dataflow/tcs-vigie-dataflow.visual-check.1440x900.dark.png`](dataflow/tcs-vigie-dataflow.visual-check.1440x900.dark.png)
  - [`dataflow/tcs-vigie-dataflow.visual-check.2048x1320.light.png`](dataflow/tcs-vigie-dataflow.visual-check.2048x1320.light.png)
  - [`dataflow/tcs-vigie-dataflow.visual-check.2048x1320.dark.png`](dataflow/tcs-vigie-dataflow.visual-check.2048x1320.dark.png)

---

## Interactive AI Usage, Models & Providers Report

View the live interactive report online:
**<https://tcs-vigie-anti-scam-78wd.bolt.host/ai-report>**

The same self-contained report is also served inside the app at `/ai-report` (via `public/ai-report.html`) and stored in `docs/ai-report/`:

- [`ai-report/tcs-vigie-ai-report.html`](ai-report/tcs-vigie-ai-report.html) — Standalone interactive HTML report (Overview & Routing, AI Models & Providers, 5 Use Cases, Privacy & Code Audit, Non-AI Boundaries)
- [`ai-report/README.md`](ai-report/README.md) — Markdown companion inventorying Infomaniak (CH: `Apertus-v1.5-70B`, `Qwen3.5-122B-A10B-FP8`, `Ministral-3-14B-Instruct-2512`, `whisper`) and ElevenLabs (US: `eleven_flash_v2_5`) integrations plus FADP audit findings

---

## Documents in `docs/`

| Document | Description |
| --- | --- |
| [`TCS_Vigie_Architecture_and_Signals.pdf`](TCS_Vigie_Architecture_and_Signals.pdf) | Two-line defense architecture, reporter anonymisation vs. scammer pseudonymisation, airplane-mode requirements, and the 40-signal offline vs. central taxonomy |
| [`TCS_Vigie_DPO_Data_Flows.pdf`](TCS_Vigie_DPO_Data_Flows.pdf) | FADP DPO review draft covering scope & roles, data-flow diagrams, Art. 12 record of processing activities (`P1`–`P8`), data inventory, and 11 open DPO review points |
| [`ig-qr-bill-v2.4-en.pdf`](ig-qr-bill-v2.4-en.pdf) | SIX Swiss Implementation Guidelines for the QR-bill (v2.4) referenced by the local QR-bill parser and validators |
| [`MVP brainstorm and plan.pdf`](MVP%20brainstorm%20and%20plan.pdf) | Initial 24-hour hackathon MVP architecture, model routing, and team split |
| [`Meeting Notes 17_00 - 18_15 Friday.md`](Meeting%20Notes%2017_00%20-%2018_15%20Friday.md) | Day-1 scope confirmation (two lines of defense, offline PWA, gamification) and rationale for avoiding agentic AI |

---

## Related Specs at Repository Root

| Document | Description |
| --- | --- |
| [`../PRD.md`](../PRD.md) | Full product requirements, personas, signal priorities, FADP governance, `/admin` console spec, and as-built notes |
| [`../PRODUCT.md`](../PRODUCT.md) | Product positioning, capabilities, hard privacy constraints, and accessibility principles |
| [`../DESIGN.md`](../DESIGN.md) | Swiss High-Contrast Utility design tokens, verdict semantics, typography, and iconography |
| [`../implementation.md`](../implementation.md) | Plain-language walkthrough of QR-bill, URL/parking, context, risk-tier, and community-memory evaluation |
| [`../demo/README.md`](../demo/README.md) | Synthetic demo PDF specimen catalog (`demo-01` through `demo-07`), metadata signals, and test expectations |

---

## Architecture at a Glance

1. **Line 1 — On-Device First Line of Defense (Works Offline / Airplane Mode)**
   - **Capture & Decode:** Live rear-camera QR scanner, multi-scale/tiled image decoding, and offline `pdf.js` + `anydoc-wasm` PDF QR & metadata/tamper inspection.
   - **Deterministic Checks:** SIX IG v2.4 QR-bill syntax, IBAN mod-97 & CH/LI rules, QR-IBAN / QRR / SCOR / NON validation, SIX bank master IID lookup (with merged-bank concatenation), URL allowlist & brand-lookalike/homoglyph detection, GPS parking-zone cross-check, and persuasion/sender-mismatch heuristics.
   - **Local Privacy & Storage:** Personal/debtor fields are stripped on the device; opted-in offline reports queue in IndexedDB (`outbox`), while consent, progression, and verified threat snapshots stay on-device.

2. **Line 2 — Central Intelligence, AI & Admin Pipeline (When Online)**
   - **Supabase Edge Proxies:** `vigie-ai` (Qwen3.5 / Ministral vision OCR & Apertus plain-language explanations including Schwizerdütsch), `vigie-transcribe` (Whisper V3 voicemail transcription), `vigie-voice` (ElevenLabs Flash v2.5 readouts), and `vigie-resolve` (server-side short-link redirect resolution so the phone never visits suspect sites).
   - **Collective Radar (`k >= 3`):** Anonymized reports (`artifact_key`, category, canton, day, non-linkable `reporter_hash`) are HMAC-hashed server-side and surfaced on the public Radar only once at least 3 distinct reporters flag the same artifact.
   - **Human-in-the-Loop `/admin` Console:** Allowlist-gated analysts triage clusters, approve multilingual campaign summaries, and publish temporary provider alerts with mandatory expiry.

3. **Privacy & Legal Boundary (Swiss FADP)**
   - **Reporter anonymity:** No user accounts, device IDs, or IP logs; reports carry only coarse canton and day.
   - **Artifact pseudonymisation:** Private IBANs and phone numbers are keyed-hashed server-side with a secret pepper and subject to short retention; phishing domains are stored in clear.
   - **Advisory-only verdicts (FADP Art. 21):** Verdicts are strictly informational (Low / Uncertain / High) and never block a payment, escalating instead to human assistance (TCS Assista).

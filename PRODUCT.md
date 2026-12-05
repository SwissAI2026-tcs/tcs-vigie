# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: older adults (50+, low vision, low digital confidence) in Switzerland who need to check whether a payment request, QR code, SMS, or voicemail is a scam before acting on it. Secondary: the general public — drivers, travelers, anyone checking parking QRs and bills, often offline or with spotty coverage. Tertiary: TCS / security analysts and admins who triage reports in the `/admin` console (a secondary surface, not the design priority).

## Product Purpose

TCS Vigie is a two-line anti-fraud PWA for the Swiss public, built for the Swiss {ai} Weeks hackathon (TCS Challenge, "Building Switzerland's Collective Digital Defense"). Line 1 runs on the device: offline-capable checks (Swiss QR-bill rules, parking/link quishing checks, SMS/voicemail screening) plus Swiss-hosted AI explanations and ElevenLabs voice when online. Line 2 is a Swiss-hosted collective radar that aggregates anonymized reports and surfaces `k >= 3` scam campaigns. Success means a vulnerable user gets a plain-language, trustworthy verdict — and knows what to do next — without their data leaving the device.

## Positioning

Privacy-first and offline-first fraud defense: reporter data is anonymized on-device (canton + day only, no accounts, device IDs, IPs, or debtor fields), scammer artifacts are pseudonymized server-side, outputs are advisory-only under FADP Art. 21 (the app never blocks a payment), and the collective radar turns many small reports into one early warning. A neighboring product cannot truthfully copy the combination of genuine airplane-mode operation, Swiss-hosted models (Apertus, Whisper, Qwen/Ministral on Infomaniak), and the human-reviewed admin pipeline.

## Operating Context

Hackathon MVP with a live demo: HTTPS PWA install, airplane-mode offline checks, visible "running offline" state, IndexedDB outbox for queued reports, `k >= 3` radar threshold in a target canton, admin console triage → publish flow, and Apertus FR/DE/IT/Schwizerdütsch + ElevenLabs spoken explanations. Demo verification checklist lives in `PRD.md` §6. End users never see operational queues; analysts work at `/admin`.

## Capabilities and Constraints

- Scan channels: camera QR scan, image/screenshot upload, PDF inspection (pdf.js), SMS paste + PWA share target, voicemail speech-to-text.
- Offline Line 1: local rules engine for SPC QR-bills (IBAN mod-97, CH/LI check, QR-IBAN/QRR, plausibility), URL allowlist + lookalike/typosquatting checks, cached threat/allowlist snapshot via service worker.
- Online Line 2: vision OCR/extraction (Qwen3.5 / Ministral on Infomaniak), Apertus explanations in FR/DE/IT/gsw, ElevenLabs Flash v2.5 readouts, `k >= 3` collective radar, admin-issued temporary advisories (payment recipients, parking zones) with mandatory expiry.
- Hard constraints: zero reporter/debtor PII transmitted; scammer IBANs/phones HMAC-hashed server-side with short retention; phishing domains kept in clear; prompt-injection stripping; server-side redirect resolution; advisory-only verdicts (Green/Orange/Red, never a block).
- Signal honesty: syntax checks (SIX 2.4, check digits) are secondary — regenerated scam QRs pass them; inconsistency/context signals lead.

## Brand Commitments

Independent hackathon project — TCS is the challenge sponsor, not the brand owner. The user wants the visual design style aligned with TCS.ch, but **no TCS icons, logos, or marketing material may be reused**. Product name: TCS Vigie.

## Evidence on Hand

- `PRD.md` — full product spec, personas, signal priorities, FADP governance, `/admin` console spec, as-built implementation notes.
- `implementation.md` — plain-language explanation of the QR evaluation pipeline.
- `api-contract.md` — JSON contracts for analyze/tts/radar endpoints (workspace root).
- `docs/` — TCS Vigie DPO data-flows PDF, Swiss QR-bill IG 2.4 spec.
- `data/bankmaster_V3.csv` — SIX bank master snapshot used for IID lookups.
- Synthetic demo datasets via `/admin` data workbench (seed/reset controls).
- No real testimonials, benchmarks, or production deployment exist — do not fabricate them.

## Product Principles

1. **Trust through honesty** — never claim a bill is "safe"; green means "no warning signs found" and always shows Pay to / Amount / Bank for manual comparison.
2. **The vulnerable user comes first** — older adults and low-digital-confidence users drive every hierarchy, type-size, and interaction decision on the end-user PWA.
3. **Privacy is a feature, not a disclaimer** — on-device processing, anonymized reporting, and transparent data flows are core to the product's credibility.
4. **Advisory, never blocking** — every output helps the user decide; the app escalates to humans (TCS Livret Cyber / Assista) rather than automating verdicts.
5. **Works where coverage doesn't** — offline operation in airplane mode is a first-class requirement, not a fallback.

## Accessibility & Inclusion

Older adults (50+) are the primary audience: high contrast, large legible type that respects phone text-size settings, one-tap context confirmation ("Were you expecting this payment?"), plain-language verdicts in the user's language (DE/FR/IT/EN, plus Schwizerdütsch voice fallback), and spoken readouts via ElevenLabs. Target: usable at 200% text size on a 375 px screen without sideways scrolling.

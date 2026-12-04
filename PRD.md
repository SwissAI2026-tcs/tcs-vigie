
## Product Requirements Document (PRD): **TCS Vigie** (24-Hour Hackathon MVP)

Your colleague's notes (`TCS_Vigie_Architecture_and_Signals.pdf`) sharpen the technical and legal rigor of **TCS Vigie** significantly—especially around **signal honesty** (syntactically valid QR codes don't prove legitimacy, while consistency, context, and crowd patterns do) and **privacy precision** (separating an *anonymized reporter* from a *pseudonymized scammer artifact* like a mule IBAN or phone number, while keeping non-PII domains in clear).

### Key Suggestions to Improve the App Right Now

* **Re-rank signals so real fraud cues lead over syntax checks:** Scammers generate valid QR codes easily. Surface **inconsistency and context signals first** (known biller vs. IBAN mismatch, IBAN/domain already flagged or in local sync list, *"Were you expecting this payment?"*, PDF modification/metadata anomalies, URL/domain mismatch or lookalike) rather than treating SIX syntax/check-digit passes as proof of safety.


* **Make airplane mode genuinely work in the PWA:** Ensure a `manifest.json` and service worker cache `index.html`, JS/CSS, the bank master list, `jsQR` / `pdf.js` (including its worker), and the latest synced threat/allowlist snapshot—with an **IndexedDB outbox** queuing offline reports until connectivity returns and a clear *"Running offline checks only"* banner when offline.


* **Separate reporter anonymization from scammer-artifact pseudonymization:** Drop account/device IDs, IP addresses, and debtor fields (e.g., `qrbill.js` debtor lines from line 160 onward) locally before sending anything; round timestamps to the day and keep canton only for the reporter, while keying/hashing scammer IBANs/phones on the server (with short retention) and keeping phishing domains in clear.


* **Add prompt-injection & redirect-chain hygiene:** Strip/flag hidden text or prompt-injection attempts in pasted SMS/OCR inputs before LLM calls, and resolve link shorteners/redirects server-side rather than fetching untrusted URLs directly on the user's device.


* **Scope the 24-hour build vs. slide-only items:** Keep the working demo focused on offline rules + local list sync, SMS paste/PDF metadata checks, `k >= 3` + canton spike + human-review/admin flow, and Apertus FR/DE/IT/*Schwizerdütsch* + ElevenLabs voice. Treat hash-prefix lookups, anonymous member credentials (`swiyu`/blind-signed tokens), vision sticker detection, and ML model training as roadmap/slide items.



---

## Product Requirements Document (PRD): **TCS Vigie** (v3 — Two-Line Defense, Signal Prioritization & Admin Console)

### 1. Overview & Objectives

* **Product Name:** TCS Vigie
* **Context:** Swiss {ai} Weeks Hackathon (4–5 December 2026, unlimitrust campus, Prilly/Lausanne) — TCS Challenge ("Building Switzerland's Collective Digital Defense")


* **Core Concept:** A two-line anti-fraud PWA and Admin Console for TCS's 1.6M+ members and the Swiss public. **Line 1** runs on the phone (offline in airplane mode using local rules + a cached threat/allowlist snapshot, plus Swiss-hosted AI/voice when online). **Line 2** is a Swiss-hosted central threat-intelligence service (Infomaniak) that aggregates reports across users, drafts multilingual summaries via **Apertus**, requires **human/admin review** before public publication, and pushes updated lists back to phones.



### 2. Personas & Roles

* **Older Adults (50+ / Low Vision / Low Digital Confidence):** High-contrast large typography, one-tap *"Were you expecting this payment?"* prompt, plain-language explanations, and spoken readouts via **ElevenLabs Flash v2.5** (FR/DE/IT, with server-side CHF/IBAN normalization and standard-German fallback for *Schwizerdütsch*).


* **Drivers, Travelers & General Public:** Offline-capable checks (airplane mode / spotty coverage) for parking QR codes and bills, plus public scam checks with community alerts and **TCS / Assista** escalation reserved for members/eligible users.


* **TCS / Security Analysts & Admins:** Triage incoming user alerts and template-grouped clusters, manage synthetic/test datasets, publish/expire temporary payment-provider advisories, and approve campaigns before public distribution.



### 3. Signal Prioritization & Architecture (Line 1 vs. Line 2)

#### High-Signal Fraud & Consistency Checks (Primary Focus)

* **Payment & Biller Consistency:** Known biller vs. mismatched IBAN (local/synced list), IBAN differing from prior payment to that payee (local history), *"Were you expecting this payment?"* answered no, foreign IBAN (`CH`/`LI` check), and unusually high/anomalous amount.


* **PDF & QR-Bill Integrity:** PDF modified after creation (dates/incremental updates) or produced/edited via unexpected/online generator tools (`pdf.js` metadata), plus QR vs. printed bill mismatches.


* **Parking & Link *Quishing*:** URL encoded where a payment slip/official app is expected, domain outside allowlist, lookalike/typosquatting of Swiss brands (e.g., Swiss Post, SBB, TWINT, banks), link shorteners/redirects, and optional GPS/zone mismatch.


* **SMS, Letter & Voicemail Social Engineering:** Claimed sender vs. link domain mismatch, pressure/urgency language (DE/FR/IT/EN), payment requests (IBAN, TWINT, gift cards, crypto, "small fee"), known scam scripts (fake police, grandchild, marketplace/post/border lures), hidden prompt-injection text, vision OCR on screenshots/letters, and speech-to-text (`Whisper V3`) on voicemails.


* **Collective & Admin Signals:** Same artifact reported by `k >= 3` independent reporters in a window, regional/cantonal spikes, message-template variant clustering, admin-issued temporary payment-provider alerts, and human-analyst campaign confirmation.



#### Secondary / Non-Fraud Quality Checks & Roadmap Items

* **Syntax & Structure (Secondary):** Full SIX 2.4 QR-bill syntax, IBAN check digits, QR-IBAN (`30000–31999`) + 27-digit QRR mod-10 check, and SIX Bank Master lookup remain useful for catching broken/invalid slips, but must not be presented as fraud proof since regenerated scam QRs can pass syntax checks.


* **Roadmap / Slide-Only Items:** Hash-prefix privacy lookups (HIP-style), anonymous member credentials (`swiyu` or blind-signed TCS tokens), full multi-artifact graph linking, vision sticker/overlay detection, and trained ML scoring models (`Luna` notes).



### 4. Functional Requirements

#### FR-1: Offline-First PWA & Airplane Mode Readiness

* Ship a `manifest.json` (`standalone`) and service worker caching `index.html`, JS/CSS, the SIX bank master dataset, `jsQR`, `pdf.js` (and worker), and the latest downloaded threat/allowlist feed so the app loads and runs Line 1 checks offline.


* Display an explicit offline status indicator when disconnected and queue offline reports in **IndexedDB** for sync when connectivity returns.


* Support camera scan, image/screenshot upload, PDF inspection (`pdf.js`), SMS paste (plus PWA share target where supported), and 1-tap context confirmation (*"Were you expecting this payment?"*).



#### FR-2: Multi-Model Swiss AI & ElevenLabs Voice Layer (Online)

* Route vision OCR/extraction to `Qwen/Qwen3.5-122B-A10B-FP8` or `mistralai/Ministral-3-14B-Instruct-2512` on Infomaniak, transcribe audio via `Whisper V3` on Infomaniak, and generate calm, explainable FR/DE/IT/*Schwizerdütsch* explanations via `swiss-ai/Apertus-v1.5-70B` (with local `Apertus-v1.5-8B` fallback; no thinking mode when tool calling/JSON is used).


* Sanitize/flag prompt injections and resolve URL redirects server-side rather than exposing the client to untrusted targets.


* Read risk summaries aloud via **ElevenLabs Flash v2.5** (pre-normalizing CHF amounts, IBANs, and domains) and run a 30-second **Anti-Scam Gym** drill.



#### FR-3: Collective Radar (`k >= 3`) & Admin Console

* Aggregate anonymized/pseudonymized reports per canton and time window, opening campaigns once `k >= 3` independent reports match and supporting template-variant grouping.


* Provide an **Admin Console** to inspect incoming alerts/clusters, update triage status (`new`, `reviewing`, `confirmed`, `dismissed`) with notes, manage/seed/reset synthetic demo datasets, and publish/expire **temporary payment-provider alerts** that propagate to live scans and radar views.



### 5. Privacy & FADP Governance Requirements

* **Reporter Anonymization:** Strip user accounts, device IDs, IP addresses (disable access logging on ingest), and debtor/personal fields (including `qrbill.js` debtor fields from line 160) on-device; retain only canton and day-rounded timestamp.


* **Scammer Artifact Handling:** Pseudonymize scammer IBANs/phone numbers via server-side keyed hash (HMAC) with short retention (e.g., 90 days for raw reports, keeping aggregate totals), store non-PII phishing domains in clear, and honor Art. 19 / Art. 21 FADP transparency and assistive-only framing.



### 6. Demo Verification Checklist

1. Load over HTTPS once, switch to **airplane mode**, run offline QR-bill/PDF/parking checks, and verify the offline banner and IndexedDB outbox.


2. Inspect a report request in browser DevTools to prove zero reporter/debtor PII is sent.


3. Trigger `k >= 3` in Vaud, triage and publish a temporary payment-provider alert in the Admin Console, and show live radar + Apertus/ElevenLabs explanation on a matching check.


Here is a clean, ready-to-paste specification for the **`/admin` interface** that you can drop directly into your `PRD.md` for **TCS Vigie**. It builds directly on your two-line defense architecture, `k >= 3` collective radar, Swiss FADP boundaries, and your lawyer's and colleague's notes—while addressing the risk of false alerts on legitimate payment providers or parking locations.

---

## Specification to Add to `PRD.md`: `/admin` Operations & Threat-Intelligence Console

### 1. Route, Access & Governance at `/admin`

* **Route:** Accessible at `/admin` within the PWA/web app, separated from the end-user scan/gym workflow so end users are not exposed to operational queues.
* **Hackathon vs. Production Access:** For the hackathon demo, include a quick role switcher or passcode/demo gate at `/admin` (clearly labeled as a prototype gate) while specifying role-based authentication (`TCS Fraud Analyst`, `TCS Security/CISO Reviewer`, `Read-Only Auditor`) and an immutable audit log (`who`, `when`, `what changed`, `reason`, `expiry`) for production.
* **Privacy & FADP Guardrails in `/admin`:**
* **No Reporter PII:** Never display reporter names, member accounts, device IDs, or IP addresses; show only anonymized context (`canton`, `day`, report count).


* **Pseudonymized Scammer Artifacts & Clear Domains:** Display HMAC-keyed/hashed IBANs or phone tokens (with retention/TTL status) and clear domains/URLs/parking zones needed for fraud triage.


* **Human-in-the-Loop Accountability:** Treat automated clustering and LLM drafts as analyst aids; require explicit human approval before publishing or escalating campaigns, keeping end-user outputs advisory rather than automated blocks under Art. 21 FADP.





### 2. Core `/admin` Capabilities

#### A. Incoming User Alerts & Triage Queue

* **Filter & Search:** Filter incoming reports and grouped items by channel (`qr_bill`, `parking_qr`, `sms`, `voice`, `pdf`), canton (e.g., `VD`, `GE`, `ZH`, `BE`, `VS`), risk tier (`LOW`, `UNCERTAIN`, `HIGH`), `k >= 3` threshold status, and triage state (`NEW`, `IN_REVIEW`, `CONFIRMED_SCAM`, `DISMISSED_FALSE_POSITIVE`, `ESCALATED_ASSISTA`).


* **Alert Inspection Drawer:** Inspect non-PII artifact identifiers (hashed IBAN/phone token, domain, parking zone/geohash), triggered offline/online signals (e.g., known biller vs. IBAN mismatch, PDF post-creation modification, pressure phrasing), and the 1-question context response (*"Were you expecting this payment?"*).


* **Triage Actions:** Approve/confirm a scam signal, mark as false positive (to prevent harming legitimate billers or parking operators), add analyst notes, or flag for **TCS Livret Cyber Protection / Assista** coordination.



#### B. Ongoing Fraud Case & Campaign Identification

* **Cluster & Spike View:** Group reports sharing an artifact token, domain, or message-template similarity (using Apertus/clustering on scrubbed templates).


* **Threshold & Anomaly Indicators:** Highlight clusters crossing `k >= 3` distinct reports, sudden reporting spikes within a canton/time window, or multi-artifact links (e.g., one IBAN tied to multiple domains or phone numbers).


* **Apertus Multilingual Campaign Drafts:** Generate/edit concise campaign summaries in **FR, DE, IT** (and *Schwizerdütsch* notes where applicable) via **Apertus** on Infomaniak for analyst review prior to pushing to the signed feed / local phone sync list.



#### C. Live Feed Injection: Temporary Alerts on Payment Recipients & Unsafe Parking Locations

* **Targeted Bank Recipient / IBAN Alerts:** Create temporary alerts on a specific beneficiary IBAN (or hashed IBAN/IID), payment rail/provider, or claimed biller impersonation—specifying match type, scope (global or canton-scoped), severity (`CAUTION` / `HIGH_RISK`), plain-language warning copy, and mandatory `expires_at` timestamp (plus one-click `Extend` or `Revoke / Expire Now`).


* **Unsafe Parking Location / QR Zone Alerts:** Flag a specific parking area, street/lot name, coarse GPS/geohash zone, or spoofed payment URL/domain as temporarily unsafe (e.g., fake QR stickers placed on parking meters/payment terminals), with a mandatory `expires_at` timestamp and guidance to use official signage/apps.


* **Live Propagation to User App & Offline Sync:** Publishing, updating, or expiring an admin alert immediately updates the active radar/scan evaluation when online and includes it in the downloadable threat/allowlist snapshot for offline checks, while displaying an explicit *"Temporary Admin Advisory — expires [timestamp]"* badge so temporary warnings do not become permanent false positives.



#### D. Data Workbench & Demo Controls

* **Dataset Inspection & Filtering:** Search and inspect synthetic/operational report records, active clusters, and temporary recipient/parking advisories (verifying zero raw debtor/reporter PII).
* **Simulation & Reset Controls:** Seed synthetic Swiss fraud datasets, simulate incoming report waves in a target canton/parking zone to cross `k >= 3` live during demos, and reset test state cleanly.

### 3. Minimal Data & API Contract for `/admin`

* `GET /api/v1/admin/overview` — Queue counts (`new`, `in_review`, `confirmed`, `dismissed`), active `k >= 3` campaigns, and active temporary recipient/parking alerts.
* `GET /api/v1/admin/alerts` & `PATCH /api/v1/admin/alerts/{id}` — List/filter alerts & clusters and update `status`, `analyst_notes`, or `campaign_approved`.
* `GET /api/v1/admin/live-advisories`, `POST /api/v1/admin/live-advisories`, `PATCH /api/v1/admin/live-advisories/{id}` — Create, update, expire, or list temporary alerts for `payment_recipient` (`iban_hash` / `provider` / `biller`) or `parking_location` (`geohash` / `zone_id` / `domain`) with `expires_at` and `active`.
* `POST /api/v1/admin/data/seed` & `POST /api/v1/admin/data/reset` — Seed or reset synthetic demo records and simulate waves.

---

## Implementation Notes (as built, December 2026)

The `/admin` console is implemented as a dedicated view rendered at the `/admin` route, gated by Supabase email/password sign-in against an `admin_allowlist` table (allowlisted emails only; anyone else cannot sign in or write). It maps the API contract above onto direct, RLS-protected database access — no separate API server for the MVP:

* **GET overview / GET+PATCH alerts → Alerts tab.** Queue counters (total, last 24 h), filters by channel (`qr_bill`, `parking_qr`, `url`, `sms`, `voice`), triage state, free-text search over pseudonymized artifact hashes and clear domains, and an expandable notes editor. Triage states: `new`, `reviewing`, `confirmed`, `dismissed`, plus `escalated` for TCS Livret Cyber Protection / Assista coordination. Only non-PII fields are displayed: 64-hex artifact hashes, artifact kind, clear root domain, canton/region label, day-level timestamp, risk tier, and a `démo`/synthetic marker. A one-tap PII-exposure self-check re-verifies these guarantees on every load.
* **Clusters & campaigns → Campaigns tab.** Groups `scam_reports` by shared artifact hash (the same pseudonymized token that produces `k >= 3` clusters in the Collective Radar via `radar_summary`), shows report count, channels involved, regions and recency per cluster, and highlights those crossing the `k >= 3` threshold. For each cluster an analyst can draft a concise campaign summary in FR / DE / IT (plus EN) with one click via the Apertus model on Infomaniak (same edge function as user-facing explanations, with a campaign-drafting system prompt), edit the draft, save it, and explicitly toggle **Approved**. Only approved summaries are readable by the public app; drafts remain admin-only.
* **POST/PATCH live-advisories → Provider Alerts tab.** Creates temporary advisories matched by domain (unsafe parking / phishing domains) or bank IID (impersonated billers), with scope (Swiss-wide or canton), severity (`info` / `warning` / `high`), plain-language reason shown to end users, a mandatory expiry (`expires_at`, set in days at creation), and Activate/Deactivate and delete controls. Published advisories propagate immediately to scan results (labeled "Temporary advisory — issued by TCS") and to the Collective Radar advisory feed; both surfaces filter out expired or deactivated alerts.
* **POST data/seed + reset → Data Workbench tab.** One-tap synthetic wave injection (two campaigns × four reports to cross `k >= 3` live), reset of synthetic records only (real reports preserved), search over the synthetic corpus, and the automated PII-exposure check.

Production hardening (post-hackathon): role-based access (`TCS Fraud Analyst`, `Security/CISO Reviewer`, `Read-Only Auditor`) and an immutable audit log (`who`, `when`, `what changed`, `reason`, `expiry`) are specified for the production path; the demo build uses the single allowlist gate. The end-user app remains unchanged: scan/gym workflows, offline PWA behavior, FADP boundaries, and advisory-only outputs are untouched by the console.

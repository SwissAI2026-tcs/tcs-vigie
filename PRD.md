
## Product Requirements Document (PRD): **TCS Vigie** (24-Hour Hackathon MVP)

### 1. Document Control & Overview

* **Product Name:** TCS Vigie
* **Context:** Swiss AI Weeks Hackathon (Lausanne / Prilly) — Touring Club Suisse (TCS) Challenge
* **Objective:** Deliver a working Progressive Web App (PWA) and Admin Console that help TCS members (1.6M+ base) and the broader Swiss public assess suspicious QR codes (QR-bills and parking-lot stickers), SMS/postal notices, and voice scams in real time, combine deterministic/forensic checks with Swiss-hosted AI (`Apertus 1.5` + vision/audio models on Infomaniak) and `ElevenLabs Flash v2.5` voice guidance, and turn privacy-preserving reports into a collective early-warning radar managed through an Admin Console.


* **Target Users & Personas:**
* **Older Adults (50+ / Presbyopia / Low Digital Confidence):** Large high-contrast UI, plain-language explanations, spoken readout of critical fields and alerts, and zero app-store friction.


* **Drivers & Travelers (Switzerland & Abroad):** Offline-capable checks and GPS/zone verification for parking meters and travel payments.


* **General Public & TCS Members:** Free scam checks as a public trust/acquisition entry point, paired with community alerts and **TCS Livret Cyber Protection / Assista** escalation.


* **TCS / Security Administrators:** Reviewers who inspect incoming user alerts, curate/triage data, and publish temporary advisory alerts on specific payment providers or campaigns.



---

### 2. Scope: In-Scope vs. Out-of-Scope

| In-Scope (Hackathon Build + New Specs) | Out-of-Scope (Post-Hackathon Roadmap) |
| --- | --- |
| Installable mobile PWA (camera scan, image/screenshot upload, text/URL paste) with offline airplane-mode support | Native iOS/Android app-store binaries |
| **QR-Bill (`SPC 0200`) Forensic Engine:** Full 31-line parser, SIX IID lookup, QR-IBAN (`30000–31999`) & mod-10 QRR check, creditor/IBAN similarity, amount z-score vs. Swiss sector baselines | Bank-side Confirmation-of-Payee APIs or cryptographic QR signing |
| **Parking & URL *Quishing* Forensic Engine:** Shannon entropy, homoglyph/Punycode (`xn--`) & Levenshtein similarity vs. Swiss payment/parking allowlist, coarse GPS/geohash zone check | Pixel-level sticker/tamper computer vision without reference hardware photos |
| **Linguistic & Voicemail Analysis + Multi-Model AI:** Coercion/urgency feature extractor, `Qwen3.5-122B` / `Ministral-3-14B` vision OCR, `Whisper V3` audio transcription, and `Apertus-v1.5-70B` (with local `Apertus-v1.5-8B` fallback) explanations in FR/DE/IT/*Schwizerdütsch* | Full email-client plugins or dark-web scraping |
| **ElevenLabs Voice & "Anti-Scam Gym":** Spoken alert readout via `Flash v2.5` (with server-side CHF/IBAN text normalization) + 3 interactive micro-drills | International banknote or passport counterfeit detection |
| **Collective Threat Radar (`k >= 3`) + Admin Console:** Campaign clustering (`k >= 3` threshold), alert triage/data workbench, and temporary payment-provider advisory alerts | Automated payment blocking or permanent individual user profiling |

---

### 3. Functional Requirements

#### FR-1: Offline-First Capture & Forensic QR/URL Engine

* **FR-1.1 Ephemeral Capture:** Support camera QR scanning, image/screenshot upload, and pasted text/URLs with in-memory processing and zero silent image persistence.
* **FR-1.2 Swiss QR-Bill (`SPC 0200`) Forensics:** Parse `SPC 0200` payloads locally; validate ISO-7064 mod-97 IBAN check digits, look up 5-digit **SIX Institution IDs (IIDs)** against a bundled synthetic SIX Bank Master subset, verify QR-IBAN (`30000–31999`) + 27-digit QRR recursive mod-10 check digits (or `SCOR`/`NON` pairing), and compute string similarity between claimed creditor and IBAN holder.
* **FR-1.3 Statistical Biller & Amount Outlier Check:** Compare scanned amounts against a synthetic **Swiss Sector Baseline Dataset** (telecom, utilities, municipal parking, general invoices) to flag statistical outliers (e.g., z-score anomalies) and IBAN/biller drift against a synthetic 30-entity Swiss biller reference list.
* **FR-1.4 URL & Parking *Quishing* Forensics:** Compute URL/subdomain Shannon entropy, detect homoglyphs/Punycode (`xn--`) and string distance against official Swiss parking/payment domains (`paybyphone.ch`, `parkingpay.ch`, `easypark.ch`, `twint.ch`, `post.ch`, `sbb.ch`), and compare optional coarse GPS/geohash coordinates against synthetic Swiss parking zones (e.g., Vaud/Lausanne).

#### FR-2: Context Prompt, Multi-Model AI & Explainable Risk Output

* **FR-2.1 Single Context Question:** Ask *"Were you expecting this payment or charge?"* prior to finalizing risk evaluation to capture semantic context with minimal friction.


* **FR-2.2 Decomposed & Graduated Risk Assessment:** Combine deterministic rules, forensic features, and AI output into a three-tier advisory (`LOW` / `UNCERTAIN` / `HIGH`) with transparent contributing factors (never an opaque raw percentage or automated payment block).


* **FR-2.3 Multi-Model Swiss AI Routing:** Route vision OCR/JSON extraction to `Qwen/Qwen3.5-122B-A10B-FP8` or `mistralai/Ministral-3-14B-Instruct-2512` on Infomaniak, transcribe audio via `Whisper V3` on Infomaniak, and generate calm, senior-friendly explanations via `swiss-ai/Apertus-v1.5-70B` (or local `Apertus-v1.5-8B` fallback) across FR, DE, IT, and *Schwizerdütsch*—disabling thinking mode when structured JSON/tool calling is used.



#### FR-3: Voice Accessibility & "Anti-Scam Gym"

* **FR-3.1 Spoken Alert Readout:** Normalize CHF amounts, IBANs, and domains server-side and synthesize speech via **ElevenLabs Flash v2.5** (FR/DE/IT; falling back to standard German where Swiss German is selected).


* **FR-3.2 Anti-Scam Gym:** Provide 30-second interactive drills (manipulated QR-bill, fake parking QR, and ElevenLabs-voiced *vishing* call) with immediate red-flag feedback.



#### FR-4: Collective Threat Radar (`k >= 3`) & Escalation

* **FR-4.1 Privacy-Preserving Submission:** Strip debtor fields, personal invoice references, user phone numbers, and free-text PII on-device before hashing attacker artifacts (creditor IBAN + normalized name, domain root, or coarse parking zone/geohash).


* **FR-4.2 `k >= 3` Campaign Clustering & Simulation:** Group reports into campaign clusters (backed by ~150 synthetic Swiss fraud events across cantons/zones), surface public warnings only once `k >= 3` distinct reports are reached, and include a demo simulation control to demonstrate crossing the `k >= 3` threshold live.
* **FR-4.3 TCS / Assista Escalation:** Provide one-tap export of a timestamped technical evidence summary for **TCS Livret Cyber Protection / Assista** or cantonal police filing.



#### FR-5: Administrator Console (Alert Review, Data Workbench & Temporary Provider Alerts)

* **FR-5.1 Incoming Alert Queue & Triage:** Display submitted user alerts and campaign clusters with filters by channel (`qr_bill`, `parking_qr`, `sms`, `voice`), canton/zone, risk tier, and `k >= 3` status, allowing admins to inspect non-PII artifact hashes, forensic signals, and triage status (`New`, `Under Review`, `Confirmed Scam`, `False Positive / Dismissed`).
* **FR-5.2 Data Workbench (Synthetic & Operational Dataset Tools):** Allow administrators to filter, search, inspect, and export/reset synthetic or test fraud records, adjust demo/simulation parameters (such as seeding/testing wave thresholds), and verify that no raw personal/debtor PII is exposed in admin views.
* **FR-5.3 Temporary Payment-Provider Alerts:** Provide a workflow for administrators to create, edit, set expiration/TTL timestamps on, and activate/deactivate **temporary advisory alerts** targeting specific payment providers or payment rails (e.g., a temporary warning on a compromised QR/payment provider or specific parking operator domain in a given region).
* **FR-5.4 Live Propagation to User Scans & Radar:** Automatically surface active temporary payment-provider alerts both in the Collective Radar feed and as an explicit warning/factor inside `POST /api/v1/analyze` when a scanned QR code, IBAN/IID, or payment URL matches an active provider alert—clearly labeled as an admin-issued temporary advisory with its validity window.

---

### 4. Updated API & Data Contracts (Adding Admin & Provider Alerts)

* **`GET /api/v1/admin/alerts`** — Returns incoming alert items and campaign clusters with status (`new`, `reviewing`, `confirmed`, `dismissed`), `distinct_reports_count`, `k_threshold_met`, and redacted/hashed artifact metadata.
* **`PATCH /api/v1/admin/alerts/{alert_id}`** — Updates alert triage status and admin notes (`status`, `notes`).
* **`POST /api/v1/admin/data/seed` & `DELETE /api/v1/admin/data/reset**` — Admin data-workbench actions for loading/resetting synthetic test datasets and simulating report waves cleanly during demos.
* **`GET /api/v1/provider-alerts` & `POST /api/v1/provider-alerts` (plus `PATCH /api/v1/provider-alerts/{id}`)** — Manages temporary alerts on payment providers:
```json
{
  "provider_alert_id": "prov_alert_014",
  "provider_name": "Example Pay / Parking Rail",
  "match_type": "domain_or_iid",
  "match_value": "pay-zone-example.ch",
  "region": "VD",
  "severity": "HIGH",
  "reason": "Temporarily elevated abuse reports; verify official terminal signage before paying.",
  "expires_at": "2026-12-06T23:59:59Z",
  "active": true
}

```


* **`POST /api/v1/analyze` (Extended Response):** Adds an optional `active_provider_alerts` array when a scanned QR, payment provider, domain, or IID matches an active, non-expired temporary provider alert, incorporating it into `risk_level`, `explanation.reasons`, and `tts_normalized_text`.

---

### 5. Privacy, Security & Governance Requirements (Swiss FADP)

* **Client-Side PII Minimization & No Whole-Document Hashing:** Strip personal/debtor data locally prior to network calls; avoid whole-bill hashing (pseudonymization) and avoid profiling individual end users.


* **Art. 19 & Art. 21 FADP Alignment:** Provide a concise in-app privacy notice at collection/reporting and keep all user and admin risk outputs strictly assistive (never auto-blocking payments).


* **Admin Access & Auditability:** Gate admin routes/actions behind an admin view/role check in the app, log admin alert/provider-rule changes with timestamps and reason/expiry dates, and automatically expire temporary payment-provider alerts at `expires_at` so stale warnings do not linger.
* **Cross-Border Discipline:** Keep live user payloads on Swiss-hosted Infomaniak endpoints; send zero PII to ElevenLabs or any fallback/dev models.



---

### 6. Demo Acceptance Criteria (Updated End-to-End Flow)

1. **Offline & Forensic Scan:** Scan a tampered QR-bill or parking QR (in airplane mode for offline checks, then online for full analysis) and show decomposed forensic signals (IID/IBAN/QRR check, amount z-score, URL entropy/domain check, GPS zone check) + 1-question context prompt + `Apertus 1.5` explanation + `ElevenLabs Flash v2.5` voice readout.


2. **Admin Triage & Temporary Provider Alert:** Open the Admin page, review incoming alerts in the data workbench, and publish a temporary alert on a payment provider (with an expiration time).
3. **Live Enforcement & `k >= 3` Radar:** Scan a QR code tied to that payment provider and trigger `k >= 3` reports to show the temporary provider alert and Collective Radar warning appearing live in the user app.

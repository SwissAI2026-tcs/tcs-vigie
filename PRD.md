
## Product Requirements Document (PRD): **TCS Vigie** (24-Hour Hackathon MVP)

### 1. Overview & Objectives

* **Product Name:** TCS Vigie
* **Context:** Swiss AI Weeks Hackathon (Lausanne) — Touring Club Suisse (TCS) Challenge
* **Objective:** Deliver a working 24-hour MVP progressive web app (PWA) that helps TCS members (1.6M+ base) and the broader Swiss public assess suspicious QR codes (QR-bills and parking-lot stickers), SMS/postal notices, and voice scams in real time, while turning anonymized reports into a collective early-warning radar.


* **Success Criteria for Demo:**
* Works end-to-end on mobile in **airplane mode** for deterministic offline checks, and connects seamlessly to Swiss-hosted AI + ElevenLabs when online.


* Communicates a **calibrated, explainable risk level** (`Low / Uncertain / High`) rather than a legally risky binary guarantee or raw opaque percentage.


* Demonstrates strict **Swiss FADP privacy-by-design** (client-side PII stripping, attacker-artifact hashing, `k >= 3` aggregation).





---

### 2. Target Users & Personas

* **Primary — Older Adults (50+ / Presbyopia / Low Digital Confidence):** Needs large high-contrast typography, plain-language explanations, spoken readout of critical payment fields and warnings, and zero installation friction.


* **Secondary — Drivers & Travelers (Switzerland & Abroad):** Scans parking-meter QR codes or bills in areas with spotty connectivity; needs offline checks and GPS/location-mismatch warnings.


* **Acquisition Funnel — Non-TCS General Public:** Free access to basic scam checks to build trust, with community radar alerts and **Assista / TCS Livret Cyber Protection** escalation reserved for TCS members.



---

### 3. Scope: In-Scope (24h MVP) vs. Out-of-Scope

| In-Scope (24-Hour MVP) | Out-of-Scope (Post-Hackathon Roadmap) |
| --- | --- |
| Installable mobile PWA (camera scan, image/screenshot upload, text/URL paste) | Native iOS/Android app-store builds |
| **Track A — Banking QR-Bills (`SPC 0200`):** Offline SIX v2.3/v2.4 syntax, IBAN/QR-IBAN (`30000–31999`), QRR mod-10 check, foreign IBAN, high-amount flags, PDF producer metadata heuristic | Cryptographic bank-side QR signing or live Confirmation-of-Payee banking APIs |
| **Track B — Parking & URL QR Codes (*Quishing*):** Offline allowlist/URL checks + optional coarse GPS/zone mismatch check | Pixel-level computer-vision sticker/tamper detection without reference hardware photos |
| **Track C — Suspicious SMS / Postal Letter / Voicemail:** Vision OCR extraction + voicemail transcription + Apertus explanation | Full email-client plugins (avoiding overlap with existing Outlook/Infomaniak spam filters) |
| **1-Question Context Prompt:** *"Were you expecting this payment or request?"* | Multi-turn 5-minute chatbot interrogations |
| **ElevenLabs Voice Output + "Anti-Scam Gym":** Spoken alert summary + 3 interactive micro-drills (QR + voice scam) | International banknote/passport counterfeit detection |
| **Collective Threat Radar (`k >= 3`) + Assista Escalation Pack** | Dark-web scraping or automated payment blocking |

---

### 4. Functional Requirements

#### FR-1: Offline-First QR & URL Analyzer (Client-Side)

* **FR-1.1 Capture:** Support live camera QR scanning, image/screenshot upload, and pasted text/URLs with ephemeral in-memory processing (no silent image persistence).
* **FR-1.2 Swiss QR-Bill (`SPC 0200`) Validation:** Parse 31-line `SPC 0200` payloads locally; validate structured address (`S`), currency (`CHF`/`EUR`), ISO mod-97 IBAN check digits, QR-IBAN range (`30000–31999`) paired with 27-digit QRR modulo-10 check digit (or `SCOR`/`NON` with standard CH/LI IBAN), and flag foreign IBANs or unusual amounts.


* **FR-1.3 Parking & URL *Quishing* Validation:** Detect URL payloads, inspect domain/subdomain structure and redirects, check against a Swiss parking/payment provider allowlist, and optionally compare coarse GPS coordinates against expected parking zone/operator consistency.


* **FR-1.4 Large-Print Field Highlighting:** Display extracted high-stakes fields (Amount, Currency, Payee/Operator, IBAN/Domain) in oversized, high-contrast text before the user acts.



#### FR-2: Context Prompt & Explainable Risk Assessment

* **FR-2.1 Single Context Question:** Prompt the user with one binary/tap question (*"Were you expecting this payment or charge?"*) to supply semantic context without slowing them down.


* **FR-2.2 Graduated Risk Output:** Combine deterministic rule flags, context answer, and AI signals into three clear tiers:
* **Green (Low Risk):** No structural or contextual anomalies detected (with standard reminder to verify recipient).
* **Orange (Uncertain / Caution):** One or more anomalies or missing context; explain uncertainty clearly.


* **Red (High Risk):** Multiple strong fraud indicators (e.g., IBAN/beneficiary mismatch, spoofed domain, `k >= 3` community reports).




* **FR-2.3 Explainability & Safe Next Steps:** List 2–4 plain-language reasons behind the rating and provide concrete next steps (e.g., *"Do not pay yet; call the official number listed on the provider's website, not on this bill"*). Never auto-block payments.



#### FR-3: Multi-Model Swiss AI Pipeline (Infomaniak-Hosted)

* **FR-3.1 Multimodal Vision Extraction:** Route uploaded screenshots/photos (fake postal notices, SMS screenshots, parking signs) to `Qwen/Qwen3.5-122B-A10B-FP8` or `mistralai/Ministral-3-14B-Instruct-2512` on Infomaniak to extract structured JSON indicators.


* **FR-3.2 Voicemail Transcription:** Transcribe uploaded suspicious voice clips via `Whisper V3` on Infomaniak before text analysis.


* **FR-3.3 Multilingual Explanation (`Apertus 1.5`):** Route sanitized risk indicators to `swiss-ai/Apertus-v1.5-70B` (with local `Apertus-v1.5-8B` fallback) to generate calm, senior-friendly explanations in **FR, DE, IT, and Swiss German (*Schwizerdütsch*)**. Do **not** enable thinking mode when structured JSON/tool calling is required.



#### FR-4: Voice Accessibility & "Anti-Scam Gym" (ElevenLabs)

* **FR-4.1 Spoken Alert Readout:** Convert the risk summary and highlighted payment details into natural speech via **ElevenLabs Flash v2.5** (FR/DE/IT), applying server-side text normalization for `CHF` amounts, IBAN blocks, and domains before calling the API (and falling back to standard German when Swiss German is selected in text).


* **FR-4.2 Anti-Scam Gym (Gamification):** Provide a 30-second Duolingo-style practice mode featuring 3 pre-built scenarios (manipulated QR-bill, fake parking QR, and ElevenLabs-voiced bank/emergency *vishing* call) with immediate feedback on red flags.



#### FR-5: Collective Threat Radar & TCS Escalation

* **FR-5.1 Opt-In Community Alert:** Allow users to report suspicious QR codes/messages in one tap.


* **FR-5.2 `k >= 3` Threshold Aggregation:** Surface a live warning (*"Reported by multiple members in Vaud"*) only after at least `k = 3` distinct reports match the same anonymized attacker artifact hash (creditor IBAN + normalized name, root domain, or coarse parking zone).


* **FR-5.3 TCS / Assista Escalation:** On Orange/Red alerts, offer a one-tap button that generates a timestamped technical evidence summary ready for **TCS Livret Cyber Protection / Assista** or cantonal police reporting.



---

### 5. Privacy, Legal & Non-Functional Requirements (Swiss FADP)

* **Client-Side PII Stripping (Art. 5 & Art. 6 FADP):** Strip all debtor fields, personal invoice references, user phone numbers, and named entities on-device *before* any API call. Never hash whole bills (which yields pseudonymized rather than anonymized data).


* **No Individual User Profiling:** Score artifacts, context, and consistency—never build behavioral profiles of individual end users.
* **Transparency Notice (Art. 19 FADP):** Display a concise in-app notice at first use/reporting explaining controller identity (TCS), purpose, Swiss hosting (Infomaniak), and data rights.


* **Non-Automated Decision Framing (Art. 21 FADP):** Frame all outputs strictly as advisory decision support; users retain full agency.


* **Cross-Border Safeguards (Art. 16 FADP):** Keep live user inputs on Swiss-hosted Infomaniak endpoints; send zero PII or raw private messages to ElevenLabs (U.S. DPF-certified) or any optional development/fallback model.


* **Reliability & Offline Resilience:** Deterministic QR/URL checks must execute in `< 300 ms` with zero network connection; cloud calls must gracefully degrade to local rules + cached demo responses if conference Wi-Fi drops.



---

### 6. Demo Acceptance Criteria (3-Minute Jury Flow)

1. **Offline QR Check (`0:00–0:50`):** Phone in airplane mode scans a tampered QR-bill (foreign/mismatched IBAN) and a fake parking QR; large-print fields, rule anomalies, and the 1-question context prompt appear instantly.


2. **AI + Voice Diagnosis (`0:50–1:50`):** Upload a fake Swiss Post / SMS image; Infomaniak vision + `Apertus 1.5` generate a clear Orange/Red explanation and `ElevenLabs Flash v2.5` reads it aloud cleanly.


3. **Privacy-Safe Radar & Gym (`1:50–2:40`):** Submit an alert, inspect the network payload to prove debtor PII was stripped prior to hashing, cross `k >= 3` to trigger a Vaud community warning, and play a 15-second Anti-Scam Gym voice challenge.


4. **Escalation (`2:40–3:00`):** Trigger the one-tap **TCS / Assista** evidence summary.

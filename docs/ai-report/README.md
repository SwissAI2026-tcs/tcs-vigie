# TCS Vigie — AI Models, Providers & Use-Case Report

> **Interactive Visual Report:** Open [`tcs-vigie-ai-report.html`](./tcs-vigie-ai-report.html) in any browser (100% self-contained, works offline with zero external CDN dependencies). The same report is also published inside the app at `/ai-report` (<https://tcs-vigie-anti-scam-78wd.bolt.host/ai-report>).

This report inventories every AI integration across the **TCS Vigie** frontend PWA (`src/`) and backend Supabase Edge Functions (`supabase/functions/`), contrasting cloud AI pipelines with deterministic on-device checks and summarizing FADP privacy/code audit findings relative to [`docs/dataflow/tcs-vigie-dataflow.json`](../dataflow/tcs-vigie-dataflow.json).

---

## 1. Executive Summary

- **2 Cloud AI Providers:** **Infomaniak AI** (Switzerland — sovereign hosting for text LLMs, vision OCR, and Whisper STT) and **ElevenLabs** (United States — neural TTS).
- **5 Cloud Models + 1 Local Browser Engine:**
  - `swiss-ai/Apertus-v1.5-70B` (Text Reasoning & Explanation — primary)
  - `Qwen/Qwen3.5-122B-A10B-FP8` (Vision OCR primary & Text LLM fallback #1)
  - `Ministral-3-14B-Instruct-2512` (Text LLM fallback #2 & Vision OCR fallback #1)
  - `whisper` (Infomaniak-hosted Speech-to-Text)
  - `eleven_flash_v2_5` (ElevenLabs Text-to-Speech)
  - `window.speechSynthesis` (On-device browser Web Speech API fallback)
- **3 AI Edge Function Proxies:** [`vigie-ai`](../../supabase/functions/vigie-ai/index.ts), [`vigie-transcribe`](../../supabase/functions/vigie-transcribe/index.ts), and [`vigie-voice`](../../supabase/functions/vigie-voice/index.ts). (All 5 edge functions have `verify_jwt = false` in [`supabase/config.toml`](../../supabase/config.toml); [`scripts/csp.mjs`](../../scripts/csp.mjs) restricts `connect-src` to `'self'` and Supabase.)
- **5 End-to-End Use Cases:** Text/URL/transcript fraud analysis, image/scanned-PDF fallback OCR, voicemail/mic transcription, verdict read-aloud, and admin multilingual campaign drafting.
- **0 Local ML Models / 0 Agentic Loops:** All AI calls are single-shot, stateless, and strictly advisory (FADP Art. 21 — verdicts never block payments).

---

## 2. AI Types, Models & Providers

| AI Type | Provider & Jurisdiction | Exact Model ID(s) & Order | Edge Function & Endpoint | Config, Limits & Schema |
|---|---|---|---|---|
| **Text Reasoning & Explanation LLM** | **Infomaniak AI** (Switzerland) | 1. `swiss-ai/Apertus-v1.5-70B`<br>2. `Qwen/Qwen3.5-122B-A10B-FP8`<br>3. `Ministral-3-14B-Instruct-2512` | `vigie-ai` → `POST https://api.infomaniak.com/1/ai/models/chat/completions` | `INFOMANIAK_API_KEY`; `temperature: 0.2`, `max_tokens: 800`, 25s timeout/attempt. Strips Apertus `<think>…</think>` blocks. Returns `{"flags": ["ai_urgency"\|"ai_payment_request"\|"ai_generic"], "explanation": string}` in `fr`, `de`, `it`, `en`, `es`, `rm`, or forces `de` (`detected_lang: "gsw"`) on ≥2 Schwizerdütsch markers. |
| **Multimodal Vision / OCR LLM** | **Infomaniak AI** (Switzerland) | 1. `Qwen/Qwen3.5-122B-A10B-FP8`<br>2. `Ministral-3-14B-Instruct-2512` | `vigie-ai` → `POST https://api.infomaniak.com/1/ai/models/chat/completions` | Base64 `image_url` (`png`, `jpg`/`jpeg`, `webp`, `gif`), `max_tokens: 800`. Extracts all visible text (`{"text": string}`), then runs `EXPLAIN_CHAIN` if non-empty. |
| **Speech-to-Text (STT)** | **Infomaniak AI** (Switzerland) | `whisper` | `vigie-transcribe` → `POST /1/ai/{pid}/openai/audio/transcriptions` | `INFOMANIAK_API_KEY` + `INFOMANIAK_PRODUCT_ID` (or auto-discovered via `GET /1/ai`). Polls `/results/{batchId}` every 2s up to 45s. Audio `512 B`–`24 MB` (`mp3`, `wav`, `ogg`/`opus`, `m4a`/`mp4`, `flac`). Transcript returned transiently, never stored. |
| **Neural Text-to-Speech (TTS)** | **ElevenLabs** (United States) | `eleven_flash_v2_5` | `vigie-voice` → `POST https://api.elevenlabs.io/v1/text-to-speech/{voiceId}` | `ELEVENLABS_API_KEY`. Streams `audio/mpeg` (`Cache-Control: no-store`). Voice map: `fr` (`21m00Tcm4TlvDq8ikWAM`), `de`/`rm` (`pNInz6obpgDQGcFmaJgB`), `it` (`AZnzlk1XvdvUeBnXmlld`), `en` (`9BWtsMINqrJLrRacOk9x`), `es` (`Xb7hH8MSUJpSbxdYzwlk`). `normalizeForSpeech()` expands `CHF`, spells `IBAN` as `I-B-A-N`, strips `http(s)://`, speaks `.` as `Punkt`/`point`. |
| **On-Device Browser TTS** | **Browser Web Speech API** (On-device) | `window.speechSynthesis` | None (local [`src/lib/voice.ts`](../../src/lib/voice.ts)) | Rate `0.95`; locales `fr-CH`, `de-CH`, `it-CH`, `en-GB`, `es-ES` (`rm` → `de-CH`). Used offline, on cloud TTS failure, forced for Schwizerdütsch (`gsw`), and exclusively in [`ScamGym.tsx`](../../src/components/ScamGym.tsx). |

---

## 3. End-to-End Use Cases

1. **Message / URL / Transcript Fraud Analysis & Plain-Language Explanation**
   - **Flow:** [`ScanView.tsx`](../../src/views/ScanView.tsx#L371-L393) (`runAnalysis`) → [`runAiAnalysis()`](../../src/lib/ai.ts#L16-L44) → `vigie-ai` (`EXPLAIN_CHAIN`) → [`ResultCard.tsx`](../../src/components/ResultCard.tsx#L154-L171).
   - **Gating & Hygiene:** Triggered only when online and skipped for `qr_bill` payloads or clean allowlisted HTTPS URLs. Client runs `stripPii()` and [`sanitizeForAi()`](../../src/lib/promptInjection.ts#L23-L28) (flagging hidden chars / injection patterns locally as `high`-severity `prompt_injection`), and `vigie-ai` runs `sanitizeIndicators()` (masking emails, 6+ digit sequences, 4,000-char cap).
   - **Risk Weight:** LLM flags (`ai_urgency`, `ai_payment_request`, `ai_generic`) carry `medium` severity in [`src/lib/risk.ts`](../../src/lib/risk.ts#L29-L30), so AI alone cannot push a verdict to `high`.

2. **Screenshot / Photo & Scanned-PDF Fallback OCR**
   - **Flow:** [`ScanView.tsx`](../../src/views/ScanView.tsx#L707-L776) (`onImage` / `onPdf`) → [`analyzeImage()`](../../src/lib/ai.ts#L54-L89) → `vigie-ai` (`VISION_CHAIN` → `EXPLAIN_CHAIN`).
   - **Gating:** Runs only when local `jsQR` finds no QR code in an image or when [`extractPdf()`](../../src/lib/pdfExtract.ts) finds an image-only PDF (`pageImageBase64`).

3. **Voicemail / Live Microphone Audio Transcription**
   - **Flow:** [`ScanView.tsx`](../../src/views/ScanView.tsx#L787-L853) (`toggleRecording` via `MediaRecorder` or file upload → `onAudio`) → [`transcribeAudio()`](../../src/lib/ai.ts#L93-L109) → `vigie-transcribe` (`whisper`), then feeds transcript into `runAnalysis()`.

4. **Verdict Read-Aloud**
   - **Flow:** [`ResultCard.tsx`](../../src/components/ResultCard.tsx#L212-L224) ("Read aloud", gated by `voiceMode` in [`ConfigMenu.tsx`](../../src/components/ConfigMenu.tsx#L117-L149), default ON) → [`ScanView.tsx`](../../src/views/ScanView.tsx#L521-L543) (`handleSpeak`) → [`speakWithCloud()`](../../src/lib/ai.ts#L111-L129) → `vigie-voice` (`eleven_flash_v2_5`) → [`speak()`](../../src/lib/voice.ts#L68-L87).
   - **Behaviour:** Fires only on explicit user tap; bypasses ElevenLabs when offline or when `detectedLang === 'gsw'`.

5. **Admin Multilingual Scam-Campaign Summary Drafting (Human-in-the-Loop)**
   - **Flow:** [`AdminView.tsx`](../../src/views/AdminView.tsx#L287-L356) (`draftSummary` / `draftAllLanguages`) → [`draftCampaignSummary()`](../../src/lib/ai.ts#L133-L151) → `vigie-ai` (`EXPLAIN_CHAIN`).
   - **Governance:** Sends only anonymized cluster facts (`count`, `domain`/`kinds`, `regions`, `channels`); falls back to deterministic templates (`buildFallbackSummary`) when unavailable; requires analyst approval (`approved = true` in `campaign_summaries`) before appearing on [`RadarView.tsx`](../../src/views/RadarView.tsx#L53-L62).

---

## 4. Non-AI Boundaries

- **Line 1 On-Device Forensics:** [`forensicAnalyzer.ts`](../../src/engine/forensicAnalyzer.ts), [`qrBill.ts`](../../src/lib/qrBill.ts), [`urlCheck.ts`](../../src/lib/urlCheck.ts), [`pdfExtract.ts`](../../src/lib/pdfExtract.ts), [`pdfSignals.ts`](../../src/lib/pdfSignals.ts), [`qrScan.ts`](../../src/lib/qrScan.ts) — 100% deterministic checks + WASM (`@firecrawl/anydoc-wasm`, `pdfjs-dist`, `jsqr`) working in airplane mode.
- **Audio Verdict Cues:** [`audioFeedback.ts`](../../src/lib/audioFeedback.ts) — Web Audio API oscillators and `navigator.vibrate`, no AI.
- **Scam Gym Voice:** [`ScamGym.tsx`](../../src/components/ScamGym.tsx) — `window.speechSynthesis` only, never ElevenLabs.
- **Non-AI Edge Functions:** [`vigie-resolve`](../../supabase/functions/vigie-resolve/index.ts) (known shortener redirect follower) and [`vigie-feed`](../../supabase/functions/vigie-feed/index.ts) (ECDSA P-256 signed threat snapshot).

---

## 5. Privacy, FADP & Code Audit Findings

1. **ElevenLabs Cross-Border Payload vs. `"no PII"` Label:** [`ScanView.tsx:526-539`](../../src/views/ScanView.tsx#L526-L539) sends QR-bill `creditorName`, `amount`, `currency`, and full `iban` to `vigie-voice` → ElevenLabs (US) without redaction (and omits `ai.explanation`). In [`tcs-vigie-dataflow.json`](../dataflow/tcs-vigie-dataflow.json), `f_dev_voice` and the *Cross-border & access* card note the IBAN, but the `eleven` node and `f_voice_el` edge still say `"no PII"`, and `creditorName` (which can name a private individual) is not flagged.
2. **Double `explainText` LLM Call on Vision OCR:** `vigie-ai` runs both `extractImageText` (`VISION_CHAIN`) and `explainText` (`EXPLAIN_CHAIN`) during `analyzeImage()`, yet [`ScanView.tsx:715-733`](../../src/views/ScanView.tsx#L715-L733) and [`761-774`](../../src/views/ScanView.tsx#L761-L774) discard `flags`/`explanation` and pass `text` into `runAnalysis()`, triggering `runAiAnalysis()` a second time. Raw images/page JPEGs also reach Infomaniak Vision before on-device `stripPii()` runs.
3. **Consent Gating Scope:** Opt-in sharing consent (`getConsent() === true`) gates Radar lookup, report submission, and `recordScanEvent`, whereas online AI calls (`vigie-ai`, `vigie-transcribe`, `vigie-voice`) are gated by connectivity, payload kind, and user action rather than the sharing-consent toggle.
4. **Admin Summary Prompt Reuse:** `draftCampaignSummary()` calls `vigie-ai` with the citizen scam-analysis system prompt and relies on the user prompt's instruction to populate `explanation` with the public campaign summary.

# Project memory

## Product intent & audience

- "TCS Vigie Anti Scam" — 24h-hackathon MVP PWA (vite-react) helping TCS members and the Swiss public assess suspicious QR codes, messages, and voice scams in real time.
- Key requirements: offline capability, Swiss AI integration, FADP privacy-by-design.
- Multilingual by design; targets Swiss residents with varying device languages (six locales referenced; see open questions).

## Brand personality & voice

- Trustworthy, protective, clear — plain-language scam risk explanations and next-step advice.
- Gamified training adopts a playful, encouraging tone (spoken encouragement, reward feedback), still localized per locale.

## Visual design & UX direction

- Header includes a language picker; switching is always available, minimal friction.
- Icons via lucide-react; JSX + Tailwind styling (per `.bolt/prompt`).
- Voice read-aloud is a first-class UX path: ElevenLabs voices online, fallback to device speech synthesis offline.
- Community radar: inline SVG map of Switzerland plots active alerts as pulsing red markers per canton/region, sized by report count, labeled with localized region name + alert count. No map when no alerts; no external map service — offline-safe.
- Anti-Scam Gym: Duolingo-inspired gamified mini-game — per-question 30s countdown bar (red in last 10s), points + speed bonus, streak flame multiplier, animated feedback (green glow on correct, shake on wrong, pop-in verdict banner), confetti + trophy results screen with 1–3 stars popping in sequentially, deep-blue game-board card with golden start button and chunky green progress segments. Works offline.

## Decisions, constraints & rationale

- i18n structured as per-locale dictionary files behind a shared i18n module; all strings routed through it.
- Language resolution: explicit choice (persisted after first manual pick) → URL `lang` param → browser/device language on first open; `lang` guard on defaults.
- Edge-function AI prompt receives selected-language instructions so explanations match UI language.
- Voice services cover all supported locales (fr/de/it/en + others); AI + voice edge functions deployed.
- Radar map as custom in-app SVG (no tiles/API) to preserve offline capability; markers positioned by canton/region approximation.
- Stack constraint: React hooks, Tailwind, lucide-react only; no extra UI/icon packages unless necessary.
- All game mechanics (timer, scoring, streaks, animations) implemented client-side to remain offline-capable.

## Open questions & assumptions

- Assumption: browser detection matters only on first visit; persisted choice takes precedence.
- Unverified: exact language persistence mechanism; whether URL param overrides it.
- Offline behavior for language switching and voice fallback not yet tested.
- Locale count discrepancy: memory records fr/de/it/en but radar/gym work referenced six — verify full supported-locale list in i18n dictionaries.
- Radar markers use approximate regional positioning; confirm whether precise geo-coordinates are needed.
- Gym game timing (30s/question) and point values are initial guesses; may need tuning based on difficulty feedback.
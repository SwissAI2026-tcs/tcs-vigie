---
name: TCS Vigie
description: Two-line anti-fraud PWA for the Swiss public — Swiss High-Contrast Utility design system extracted from QRCatch.
colors:
  tcs-blue: "#004d99"
  tcs-blue-deep: "#003a73"
  tcs-yellow: "#ffeb00"
  tcs-yellow-hover: "#f2df00"
  tcs-red: "#e40000"
  tcs-red-deep: "#b80000"
  surface: "#ffffff"
  surface-muted: "#f2f2f2"
  border: "#d6d6d6"
  ink: "#1a1a1a"
  ink-muted: "#595959"
  blue-soft: "#eef5fc"
  yellow-soft: "#fff8cc"
  red-soft: "#fdecec"
  caution-text: "#7a5d00"
typography:
  display:
    fontFamily: "Zilla Slab, Georgia, serif"
    fontSize: "2rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "Zilla Slab, Georgia, serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.2
  title:
    fontFamily: "Source Sans 3, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.3
  body:
    fontFamily: "Source Sans 3, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "Source Sans 3, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 700
    lineHeight: 1.3
rounded:
  sm: "12px"
  md: "16px"
  lg: "20px"
  xl: "24px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.tcs-yellow}"
    borderColor: "{colors.tcs-blue}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "14px 24px"
  button-primary-hover:
    backgroundColor: "{colors.tcs-yellow-hover}"
    textColor: "{colors.ink}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.border}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "14px 24px"
  verdict-card-safe:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.tcs-blue}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "20px"
  verdict-card-caution:
    backgroundColor: "{colors.tcs-yellow}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "20px"
  verdict-card-danger:
    backgroundColor: "{colors.tcs-red}"
    textColor: "#ffffff"
    rounded: "{rounded.xl}"
    padding: "20px"
---

# Design System: TCS Vigie

## Overview

**Creative North Star: "Swiss High-Contrast Utility — Extracted from QRCatch"**

TCS Vigie adopts the unmistakable, high-contrast utility visual system of QRCatch: crisp `#ffffff` cards on a `#f2f2f2` light-neutral canvas, authoritative TCS Blue (`#004d99`) chrome, unmistakable TCS Yellow (`#ffeb00`) primary actions bordered in blue, and full-bleed semantic verdict banners (`#ffffff` + `#004d99` for Safe, `#ffeb00` + `#1a1a1a` for Caution, `#e40000` + `#ffffff` for Danger). Every color and icon pairing is tuned for older adults and outdoor mobile legibility.

**Key Characteristics:**
- Neutral `#f2f2f2` canvas with crisp `#ffffff` surfaces and `#d6d6d6` structural borders
- Full-bleed TCS Blue (`#004d99`) top header with white text and high-contrast white/blue controls
- TCS Yellow (`#ffeb00`) primary CTAs framed with `2px solid #004d99` and `#1a1a1a` ink
- Concentric TCS Vigie target brand mark (`#ffeb00` ring and center dot on `#004d99`)
- High-legibility `lucide-react` iconography (`Shield`, `TriangleAlert`, `OctagonX`, `Target`, `Medal`, `Languages`, `Phone`) paired with clear text labels
- Generous senior-friendly touch targets (≥48px–56px) and calm-safe / loud-warning verdict hierarchy

## Colors

Extracted directly from `qrcatch/src/index.css` (`@theme`) and `qrcatch/public/splash.css`.

### Primary Chrome & Action
- **TCS Blue** (`#004d99`, deep `#003a73`): App header background, button borders, icon accents, progress bars, focus rings, selected option borders, calm/safe ring, and PWA `theme-color`. Soft tint: `#eef5fc`.
- **TCS Yellow** (`#ffeb00`, hover `#f2df00`): Primary CTA button fills (always with `2px solid #004d99` border and `#1a1a1a` ink), active bottom-navigation tab background, active selection fills, torch toggle, and app mark ring/dot. Soft tint: `#fff8cc`.

### Verdict Semantics
- **Verdict Safe (`low`)**: Calm `#ffffff` surface with `2px solid #004d99` border, circular `#004d99` `Shield` badge, and `#1a1a1a` ink (`#004d99` eyebrow/accent). Safe results stay calm so warnings stand out unmistakably.
- **Verdict Caution (`uncertain`)**: Full-bleed **TCS Yellow** (`#ffeb00`) fill with `#1a1a1a` ink and `TriangleAlert` icon. When used as text or small accent on light cards, always use `#7a5d00` (`caution-text`) on `#fff8cc` (`yellow-soft`) for WCAG AA contrast.
- **Verdict Danger (`high`)**: Full-bleed **TCS Red** (`#e40000`) fill with `#ffffff` text and `OctagonX` icon. Deep accessible red text on light surfaces uses `#b80000` (`tcs-red-deep`) on `#fdecec` (`red-soft`).
- **Info / Unknown**: `#004d99` (`tcs-blue`) with `CircleHelp` or `Info`.

### Neutrals
- **Surface** (`#ffffff`): Cards, bottom navigation bar, secondary buttons, calm verdict header.
- **Surface Muted** (`#f2f2f2`): App background canvas and subtle callout panels.
- **Border** (`#d6d6d6`, strong `#c2c2c2`): Crisp 1px–2px structural borders and dividers.
- **Ink** (`#1a1a1a`) / **Ink Muted** (`#595959`): Primary and secondary text (passes AA contrast on `#ffffff` and `#f2f2f2`).

### Named Rules
**The No-Yellow-Text Rule.** `#ffeb00` (`tcs-yellow`) is strictly a fill color behind `#1a1a1a` ink (or on `#004d99` blue). Never render `#ffeb00` as text on white or `#f2f2f2`. Caution text on light surfaces must use `#7a5d00`.

**The Calm-Safe / Loud-Warning Rule.** Safe verdicts stay calm (`#ffffff` + `#004d99` border + `Shield`), while Caution (`#ffeb00` + `TriangleAlert`) and Danger (`#e40000` + `OctagonX`) use full-bleed chromatic blocks with the `warning-enter` entrance animation.

## Brand Mark & Iconography

- **Brand Mark:** Concentric TCS Vigie target (`#ffeb00` outer ring and center dot on `#004d99` square/rounded background), matching `public/icon.svg` and `public/icons/icon-512.png`.
- **Verdict Icons (`lucide-react`):**
  - Safe / Low: `Shield` (inside circular `border-2 border-tcs-blue bg-white text-tcs-blue`)
  - Caution / Uncertain: `TriangleAlert` (`text-ink` on `bg-tcs-yellow`)
  - Danger / High: `OctagonX` (`text-white` on `bg-tcs-red`)
  - Unknown / Info: `CircleHelp` / `Info`
- **Navigation & Feature Icons (`lucide-react`):**
  - Scan: `ScanLine`
  - Radar: `Radar`
  - Practice / Gym: `Target` (replaces `Dumbbell`)
  - Info: `Info`
  - Completion / Achievement: `Medal`
  - Language Picker: `Languages`
  - Helpline: `Phone`
  - Consent / Sharing: `Share2`
  - Selection Checkmark: `Check`

## Typography

High-legibility type scale for low-vision and senior users:
- **Display** (`2rem`, weight `700`, line-height `1.15`): Screen titles and verdict headlines.
- **Headline** (`1.5rem`, weight `700`, line-height `1.2`): Section headers and card titles.
- **Title** (`1.125rem`, weight `700`, line-height `1.3`): List titles, form labels, navigation labels.
- **Body** (`1.0625rem`, weight `400`, line-height `1.55`): Explanatory copy and verdict details.
- **Label** (`0.9375rem`, weight `700`, line-height `1.3`): Buttons, chips, metadata.

## Layout & Elevation

- Single-column mobile-first flow (`max-w-xl`) with sticky `#004d99` top header and sticky `#ffffff` bottom navigation bar. `/admin` expands for analyst triage.
- Flat surfaces by default — separation comes from `#ffffff` cards over `#f2f2f2` canvas and `#d6d6d6` / `#004d99` borders. Shadows are reserved for floating overlays (dropdown menus, modal sheets).

## Motion

- **Warning Entrance (`.warning-enter`)**: `280ms cubic-bezier(0.2, 0.8, 0.2, 1) 1 both` applied to Caution and Danger verdict banners. Disabled automatically under `@media (prefers-reduced-motion: reduce)`.
- **Focus Ring**: `3px solid #004d99; outline-offset: 3px;` on light surfaces, `#ffffff` inside the `.tcs-header` blue bar.

## Components

### Buttons
- **Primary CTA**: `bg-tcs-yellow` (`#ffeb00`), `border-2 border-tcs-blue` (`#004d99`), `text-ink` (`#1a1a1a`), `rounded-[20px]` or `rounded-[16px]`, min-height `48px`–`56px`, hover `#f2df00`.
- **Secondary Action**: `bg-surface` (`#ffffff`), `border-2 border-border` (`#d6d6d6`) or `border-2 border-tcs-blue`, `text-ink` or `text-tcs-blue`.
- **Blue Header Control**: `bg-white text-tcs-blue border-2 border-white rounded-[12px]`, hover `bg-tcs-yellow text-ink`.

### Bottom Navigation
- White `#ffffff` background, `border-t-2 border-border` (`#d6d6d6`), `text-tcs-blue` icons, active tab highlighted with `bg-tcs-yellow text-ink`.

### Option Selectors (Consent, Language, Context)
- Selected state: `border-[3px] border-tcs-blue bg-tcs-yellow text-ink` paired with `<Check className="text-tcs-blue" />`.
- Unselected state: `border-2 border-border bg-surface text-ink` hovering to `border-tcs-blue`.

## Do's and Don'ts

### Do:
- **Do** pair `bg-tcs-yellow` buttons with `border-2 border-tcs-blue` and `text-ink`.
- **Do** keep `#ffffff` cards over `#f2f2f2` canvas with `#d6d6d6` borders.
- **Do** use `Shield`, `TriangleAlert`, and `OctagonX` consistently for Safe, Caution, and Danger verdicts.
- **Do** disable entrance/pulse animations under `prefers-reduced-motion: reduce`.

### Don't:
- **Don't** set `#ffeb00` yellow as text color on light backgrounds.
- **Don't** revert to warm cream/green palettes (`#f5f1e9`, `#69a023`, `#1b4d47`).
- **Don't** rely on color alone for verdicts — always pair color with the verdict icon and plain-language heading.

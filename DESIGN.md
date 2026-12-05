---
name: TCS Vigie
description: Two-line anti-fraud PWA for the Swiss public — plain-language scam verdicts in a warm, trustworthy register.
colors:
  paper: "#f5f1e9"
  cream: "#ede1cd"
  sand: "#e3ddd3"
  taupe: "#cbbba5"
  taupe-light: "#d6cebc"
  ink: "#222222"
  ink-soft: "#3a3a3a"
  slate: "#575757"
  muted: "#999999"
  tcs-green: "#69a023"
  tcs-green-deep: "#567f22"
  pine: "#1b4d47"
  signal-yellow: "#ffeb00"
  verdict-safe: "#567f22"
  verdict-caution: "#b07c00"
  verdict-danger: "#cd0046"
  info-blue: "#005aa0"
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
  sm: "4px"
  md: "6px"
  lg: "12px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.tcs-green}"
    textColor: "#ffffff"
    rounded: "{rounded.md}"
    padding: "14px 24px"
  button-primary-hover:
    backgroundColor: "{colors.tcs-green-deep}"
    textColor: "#ffffff"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "14px 24px"
  verdict-card-safe:
    backgroundColor: "{colors.cream}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "20px"
  verdict-card-danger:
    backgroundColor: "#fdf0f4"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "20px"
---

# Design System: TCS Vigie

## Overview

**Creative North Star: "The Trusted Noticeboard"**

TCS Vigie borrows the visual language of tcs.ch — warm paper neutrals, humanist sans body type, slab-serif headlines, and a single confident green for action — translated into an Operate-mode tool for older adults. The feeling is a well-kept community noticeboard: calm, legible, plainly worded, nothing flashing. Where tcs.ch is a marketing surface with compact type, Vigie scales everything up for low-vision users and reserves its loudest signals (yellow, red) strictly for verdicts.

**Key Characteristics:**
- Warm paper canvas (`#f5f1e9`) instead of clinical white; cream and sand for tonal layering
- One action color (TCS green) — scarcity is the point; verdict colors carry semantic weight only
- Slab-serif headlines, humanist sans body; no decorative fonts
- Generous type (17px+ body) and touch targets (44px+), compact-but-readable rhythm
- Flat surfaces; borders and tonal shifts do the depth work, shadows only for overlays

## Colors

Warm, low-saturation neutrals sampled directly from tcs.ch, with verdict semantics adapted to sit inside that system.

### Primary
- **TCS Green** (`#69a023`): The single action color — primary buttons, links, "check this" affordances. Hover deepens to `#567f22`.
- **Pine** (`#1b4d47`): Deep green for high-emphasis surfaces (e.g. the camping-button analog); use sparingly for banners or the radar panel header.

### Verdict Semantics (the app's only loud colors)
- **Verdict Safe** (`#567f22`): Green — "this looks fine" states. Reads as the deepened TCS green so safe never shouts louder than action.
- **Verdict Caution** (`#b07c00`): Deep amber — "check carefully" states. Deliberately darker than tcs.ch's `#ffeb00` signal yellow, which fails contrast as text; `signal-yellow` (`#ffeb00`) survives only as a highlight fill behind dark text, never as text color.
- **Verdict Danger** (`#cd0046`): Crimson — "this is a scam" states. Drawn from tcs.ch's red family; always paired with an icon and plain-language label, never color alone.
- **Info Blue** (`#005aa0`): Explanatory asides, "how we checked" details, secondary links.

### Neutral
- **Paper** (`#f5f1e9`): App background — the warm off-white that defines the whole system.
- **Cream** (`#ede1cd`) / **Sand** (`#e3ddd3`): Card and section fills; alternating tonal bands.
- **Taupe** (`#cbbba5`) / **Taupe Light** (`#d6cebc`): Borders, dividers, input strokes. The site's signature warm border tone.
- **Ink** (`#222222`) / **Ink Soft** (`#3a3a3a`): Primary and secondary text.
- **Slate** (`#575757`) / **Muted** (`#999999`): Helper text, captions, disabled states. `#999` is the floor — never lighter for readable text.

### Named Rules
**The One Voice Rule.** TCS Green is the only chromatic color allowed on chrome (buttons, nav, links). Verdict colors appear exclusively inside verdict/result components and their icons. A screen should never show green action + green verdict competing.

**The No-Yellow-Text Rule.** `signal-yellow` is a fill, never a text or icon color — it fails WCAG contrast on paper. Caution text always uses `verdict-caution`.

## Typography

**Display Font:** Zilla Slab (Georgia, serif fallback) — free stand-in for tcs.ch's commercial MuseoSlab-700; same warm slab character at display sizes.
**Body Font:** Source Sans 3 (system-ui fallback) — humanist sans echoing MuseoSans; ships as variable font, weights 400/600/700.

**Character:** A slab-serif that announces and a humanist sans that explains. The pairing is tcs.ch's, with sizes raised ~15-20% for the app's low-vision audience.

### Hierarchy
- **Display** (Zilla Slab 700, 2rem/1.15): Screen titles, the verdict word itself ("Betrug" / "Scam"), empty-state headlines.
- **Headline** (Zilla Slab 700, 1.5rem/1.2): Section headers, card titles.
- **Title** (Source Sans 3 700, 1.125rem/1.3): List item titles, form section labels.
- **Body** (Source Sans 3 400, 1.0625rem/1.55, max ~60ch): All explanatory copy. Verdict explanations are body text — never smaller.
- **Label** (Source Sans 3 700, 0.9375rem/1.3): Buttons, chips, metadata. Buttons keep ≥44px height regardless of label size.

### Named Rules
**The Verdict-Is-Type Rule.** The verdict word is always set in Display type at ≥2rem — it is the single most important element on screen and must be readable at arm's length.

## Layout

Mobile-first single column, max-width ~480px for the scanner/result flow (it's a PWA used one-handed, often outdoors). The `/admin` surface may widen to ~1100px with a two-column list/detail split.

- Spacing rhythm follows a 4px base with 8/16/24/32 steps; section gaps are `lg`–`xl`, element gaps `sm`–`md`.
- Cards sit directly on `paper`; alternate sections may step to `cream` bands rather than floating.
- Sticky bottom action bar for primary verdict CTAs; content keeps `md` bottom padding so nothing hides behind it.

## Elevation & Depth

Flat by default — depth comes from tonal layering (paper → cream → sand) and taupe borders, exactly as tcs.ch does. Shadows appear only on floating elements: the escalation sheet, camera overlay chrome, and toast notifications.

### Shadow Vocabulary
- **Overlay** (`box-shadow: 0 -4px 24px rgba(34,34,34,0.18)`): Bottom sheets and modals.
- **Toast** (`box-shadow: 0 4px 16px rgba(34,34,34,0.16)`): Transient notifications.

### Named Rules
**The Flat-By-Default Rule.** No card shadows at rest. If a surface needs separation, step its background tone or add a `taupe` border first; reach for a shadow only when the element genuinely floats above the page.

## Shapes

Small, warm radii — tcs.ch uses 4–6px almost everywhere with occasional 12px+ on feature cards. Vigie maps: `sm` 4px (chips, inputs), `md` 6px (buttons), `lg` 12px (cards, sheets). Borders are `1px solid taupe`-family; no heavy strokes, no pill shapes except status dots. Iconography: lucide-react line icons at 1.5–2px stroke, always paired with a text label on verdict surfaces.

## Components

### Buttons
- **Shape:** 6px radius, ≥48px height, full-width on mobile primary actions.
- **Primary:** TCS Green bg, white label text (Source Sans 3 700, 0.9375rem), padding 14px 24px. Hover → `tcs-green-deep`; active scales 0.98.
- **Secondary:** Paper bg, `1px solid taupe-light` border, ink text.
- **Danger:** `verdict-danger` bg, white text — reserved for destructive/report actions, never decoration.
- **Focus:** 3px `signal-yellow` outline offset 2px (high-visibility focus for low-vision users — the one place yellow leads).

### Verdict Card (signature component)
- **Style:** `lg` radius card on `cream` (safe/caution) or `#fdf0f4` tint (danger); 3px left border in the verdict color; verdict word in Display type; explanation in Body; "what to do" steps as a numbered list.
- **State:** Always icon + word + sentence — color is never the only signal.

### Chips / Tags
- **Style:** `sm` radius, `cream` bg, `slate` text, 1px `taupe-light` border; selected state fills with `tcs-green` + white text.

### Inputs / Fields
- **Style:** Paper bg, `1px solid taupe` border, `sm` radius, 16px+ text (prevents iOS zoom), 48px min height.
- **Focus:** Border shifts to `tcs-green` + 3px yellow focus ring.
- **Error:** Border `verdict-danger` + inline message in `slate` (not red — red stays semantic to verdicts).

### Navigation
- Bottom tab bar (mobile-first): paper bg, `1px solid taupe-light` top border, icons + 0.75rem labels; active tab icon/label in `tcs-green`. Desktop `/admin`: left sidebar, same tokens.

## Do's and Don'ts

### Do:
- **Do** keep body text ≥17px (1.0625rem) and line-height ≥1.5 — the audience includes low-vision users.
- **Do** use `taupe`/`taupe-light` for every border and divider; cool grays are off-palette.
- **Do** set verdicts as icon + Display-type word + plain sentence, in that order.
- **Do** use `signal-yellow` only as a fill (focus rings, highlight markers) behind dark content.

### Don't:
- **Don't** use TCS logos, icons, the camping icon font, or marketing imagery — style alignment only, per PRODUCT.md.
- **Don't** introduce additional accent hues; the palette is paper + green + three verdict semantics + blue for info.
- **Don't** use pure white `#ffffff` as a page background — paper `#f5f1e9` is the canvas.
- **Don't** set body copy below 15px anywhere, including captions (floor is `label` 0.9375rem for metadata only).
- **Don't** use Museo/MuseoSlab files or names in code — they're commercial TCS assets; Zilla Slab / Source Sans 3 are the licensed stand-ins.

# Raditya Harya

The personal design system of Raditya Harya: one look for everything I put on the web, from a portfolio page and blog to app dashboards and browser extensions (Vaulty included). Warm paper, near-black ink, and one loud lime.

**Tagline:** Plain tools, built with care.

## How to use this system

- Start from `tokens.json` (compiled to `tokens.css`: every token is a CSS variable, `--<name>`). Dark mode is `data-theme="dark"` on `<html>` (or the `.dark` class in Tailwind; see the Web section).
- Plain HTML/CSS: load `tokens.css`, the fonts, and `components/bundle.css`, then use the `rh-*` classes shown on each component card.
- React + Tailwind + shadcn/ui: map the tokens onto shadcn's variables (they share names: `background`, `foreground`, `card`, `primary`, `muted`, `border`, `input`, `ring`, `destructive`) and add `brand`, `brand-text`, `panel`, `peach`, `lilac`, `aqua`, `success`, `warning`. The Web section has the snippet.
- Products may swap the brand hue for their own, but keep paper, ink, the type and the radius scale. That's what makes them recognisably mine.

## Voice

I write like I talk to a friend who's also an engineer: short, direct, a little dry.

- **Plain words over jargon.** "Couldn't sync" beats "Synchronization failure occurred".
- **Say what happened and what to do.** "localhost:8080 isn't responding. Retry?"
- **Sentence case everywhere**: headings, buttons, menu items. Title Case only for proper names.
- **Verbs on buttons**: Save, Fill, Copy, Move to trash. No "OK", no "Submit".
- **No exclamation marks** in UI. Confidence comes from clarity.
- **English by default; Bahasa Indonesia** when the audience is local. Keep the same tone in both.
- Numbers as digits ("3 items"), times in 24h for local audiences, dates as "20 Dec 2026".

Examples: "Welcome back." · "Nothing matches "gtihub"." · "Password copied. Clipboard clears in 28s." · "Move GitHub to trash? You can restore it for 30 days."

## Visual foundations

### Colour
- **Paper and ink do most of the work.** `background` (#F5F3EE) and `foreground` (#16140F) cover 90% of any screen. Cards sit on `card` with a 1px `border`.
- **Lime (`brand`) marks the one thing that matters on a screen**: the hero block, the key action, the current match. One lime area per view. It's a fill, never text, in light mode (1.16:1 on paper). For lime-coloured text, use `brand-text` (olive #486100 in light, lime in dark).
- **Ink is the action colour.** Primary buttons, active chips and switch tracks are `primary`. Lime appears inside them as a detail (`brand-on-primary`).
- **Anything on lime is ink** (`brand-foreground`), in both themes. Never white on lime.
- **Peach, lilac, aqua** are secondary fills for tags, illustrations and chart series. Always ink text on them. Never more than two on one screen besides lime.
- **Status:** `destructive` fill / `destructive-text`, `success`, `warning`. Status is never colour alone: add a word or an icon.
- **Control edges use `input`** (3:1). `border` is for decoration only.

### Type
- **Bricolage Grotesque 700** for display and titles (`display-*`, `title-*`), tracked tight (−0.01 to −0.03em). It carries the personality. Don't use it below 16px.
- **Instrument Sans** for everything you read: `body` 16/26 on the web, `body-s` 14/22 in dense UI, `label` 13/18 medium.
- **JetBrains Mono** for code, keys, secrets and numbers that must line up.
- Nothing below 12px (`caption`). Reading width caps at `container-prose` (68ch).

### Shape
- **Rounded, not bubbly.** Radius follows the element's height (about a third, capped): `radius-sm` 9 for small buttons, `radius-md` 10 for buttons, `radius-lg` 12 for inputs and rows, `radius-xl` 16 for cards, `radius-2xl` 20 for dialogs, `radius-3xl` 28 for hero panels, `radius-full` for chips and switches.
- **Concentric corners:** a rounded element inside another uses the outer radius minus the padding (card 16 with 4px padding → row 12).
- **Depth is quiet.** Cards: a border, no shadow. Floating things (menus, toasts, dialogs): `shadow-float`.
- **Tilt for character.** A single feature icon or badge may sit rotated −6°. One per view.

### Space and layout
- 4px grid (`space-1`…`space-10`). Components live on 4–24, layouts on 32–128.
- Content width `container-content` (1120px), prose `container-prose`, dashboards `container-wide`.
- Hit areas ≥ 32px; WCAG 2.2 asks 24.

### Motion
- `duration-fast` 120ms for hovers, `duration-base` 180ms ease-out for menus and popovers. Nothing bounces.
- Respect `prefers-reduced-motion`: no movement at all, state changes jump.

## Iconography

[Lucide](https://lucide.dev) (`lucide-react` / `lucide-static`), outline only, `stroke-width` 1.75, 16px in UI, 20px in navigation, 24px on marketing pages. Icons inherit `currentColor`. Icon-only buttons always carry an `aria-label`. No emoji in UI. No filled icon sets mixed in.

## Logo

- **Monogram:** lowercase "rh" in Bricolage Grotesque 700 on a rounded square (radius 23% of the side). Lime tile with ink letters is the default; ink tile with lime letters for dark grounds; paper tile for quiet places. Files: `assets/Logos/`.
- **Wordmark:** "Raditya Harya" in Bricolage Grotesque 700, tracked −0.02em, as outlined SVG in ink or paper.
- Clear space: one "r" width on every side. Minimum size: monogram 16px, wordmark 96px wide.
- Don't recolour outside ink, paper and lime. Don't outline, stretch or add effects.

## Accessibility baseline

Text 4.5:1 in both themes (checked for every token pairing above), 3:1 for control borders, focus rings and icons. Focus is a 2px `ring` with 2px offset; fields add a lime halo. Selected states never rely on colour alone (ink ring, check, or weight change). Real `<button>`, `<a href>`, `<label>` always.

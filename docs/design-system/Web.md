# Web

How the system lands on a real site or app.

## Layout

| Breakpoint | Width | What changes |
|---|---|---|
| base | < 640px | One column, 20px gutters, nav collapses to a menu button |
| `bp-sm` | 640px | Two-column forms |
| `bp-md` | 768px | Full nav, grids go 2-up, 32px gutters |
| `bp-lg` | 1024px | Sidebars appear, grids go 3-up, 48px gutters |
| `bp-xl` | 1280px | Content stops growing at `container-content` |

- Page sections are separated by `space-9` (96px) on desktop, `space-8` (64px) on mobile.
- Headline blocks are left-aligned. Centre only short hero lines.
- A site gets **one** lime hero panel (`radius-3xl`, `brand` fill, ink text). Everything else is paper and ink.

## Page patterns

- **Portfolio / landing:** nav → lime hero (display-xl headline, one line of body-l, primary + outline buttons) → project cards in a 3-up grid → writing list → footer with the monogram.
- **Article:** title-l headline, caption meta line, body at 18/28 on desktop, `container-prose`, code in `panel` blocks with `radius-lg`.
- **App / dashboard:** 240px sidebar on `panel`, content on `background`, cards on `card`. One lime element: the main call to action or the key number.

## Tailwind v4 + shadcn/ui

```css
@import "tailwindcss";
@custom-variant dark (&:is(.dark *));

:root {
  --radius: 12px;
  --background: #F5F3EE; --foreground: #16140F;
  --card: #FFFFFF; --card-foreground: #16140F;
  --popover: #FFFFFF; --popover-foreground: #16140F;
  --primary: #16140F; --primary-foreground: #F5F3EE;
  --secondary: #E9E6DE; --secondary-foreground: #16140F;
  --muted: #E9E6DE; --muted-foreground: #5E5A51;
  --accent: rgba(127,120,100,.13); --accent-foreground: #16140F;
  --destructive: #C2410C;
  --border: #E2DED4; --input: #8F897B; --ring: #16140F;
  --brand: #C9F25D; --brand-foreground: #16140F; --brand-text: #486100;
  --panel: #FBFAF7; --peach: #FFB38A; --lilac: #C7B8FF; --aqua: #9FE3E8;
  --success: #2F7A45; --warning: #8A5A00;
}
.dark {
  --background: #12110E; --foreground: #F3F1EA;
  --card: #1C1A16; --card-foreground: #F3F1EA;
  --popover: #1C1A16; --popover-foreground: #F3F1EA;
  --primary: #F3F1EA; --primary-foreground: #12110E;
  --secondary: #2A2822; --secondary-foreground: #F3F1EA;
  --muted: #2A2822; --muted-foreground: #A39E91;
  --accent: rgba(255,250,235,.07); --accent-foreground: #F3F1EA;
  --border: #2E2B25; --input: #6B665A; --ring: #C9F25D;
  --brand-text: #C9F25D; --panel: #171613;
  --success: #6FD08F; --warning: #F5C460;
}
@theme inline {
  --font-display: "Bricolage Grotesque", ui-sans-serif, sans-serif;
  --font-sans: "Instrument Sans", ui-sans-serif, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, monospace;
  --radius-xs: 6px; --radius-sm: 9px; --radius-md: 10px; --radius-lg: 12px;
  --radius-xl: 16px; --radius-2xl: 20px; --radius-3xl: 28px;
  --color-brand: var(--brand); --color-brand-foreground: var(--brand-foreground);
  --color-brand-text: var(--brand-text); --color-panel: var(--panel);
  --color-peach: var(--peach); --color-lilac: var(--lilac); --color-aqua: var(--aqua);
  --color-success: var(--success); --color-warning: var(--warning);
  /* plus shadcn's standard --color-* mappings for background, card, primary… */
}
```

Button variants to add: `brand` (`bg-brand text-brand-foreground`), and keep `default` as ink. Sizes: sm 32px / `rounded-sm`, default 36px / `rounded-md`, lg 44px / `rounded-lg`, icon 32px.

## Fonts

Self-host the files in `fonts/` (SIL Open Font License), or use Fontsource:
`@fontsource-variable/bricolage-grotesque`, `@fontsource/instrument-sans`, `@fontsource/jetbrains-mono`.
Preload Instrument Sans 400 and Bricolage; everything else can swap.

## Meta and favicons

Favicon: the lime monogram (`assets/Logos/mark-lime.svg`). Theme colour: `#F5F3EE` light, `#12110E` dark. Open Graph images: paper ground, a lime `radius-3xl` panel, the title in display-l ink, the wordmark bottom-left.

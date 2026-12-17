# radityaharya.com v4 — design system

**World: "sticker press."** Cream paper, ink outlines, hard offset shadows, pastel die-cut stickers.
Lineage: tryloker.com (bold outlined neo-brutal + kawaii mascot), made personal with a **tangerine** signature
(the old site's blinking orange cursor) and a CRT-monitor mascot.

## Tokens (src/styles.css — use these, never raw hex in components)
- Surfaces: `bg-bg` (cream page), `bg-surface` (white cards), `bg-surface-2` (cream-100), `bg-sunken`.
- Ink: `border-line` (outline color; flips to lilac in dark), `text-text`, `text-text-2`, `text-text-3`.
- Accent: `bg-accent` (tangerine) · `bg-accent-soft` · `text-accent-text`. Hero: `bg-hero` (butter yellow / iris in dark).
- Sticker pastels: `bg-pink` `bg-cyan` `bg-yellow` `bg-lime` `bg-violet` `bg-green` `bg-red` (always with `text-ink`).
- Shadows: `shadow-pop-1` (2px), `shadow-pop-2` (4px), `shadow-pop-3` (6px). Hard, no blur, ever.
- Radii: `rounded-md` 8px controls · `rounded-lg` 14px cards/panels · `rounded-full` chips only.
- Type: `font-display` (Dela Gothic One) for h1 and big moments only. Body `font-sans` (Zen Kaku Gothic New 500, 900 for bold).
  `font-mono` (M PLUS 1 Code) for code, dates, counts. h2/h3 are `font-black` sans, not display.
- Utilities: `panel` (outlined card w/ pop shadow), `pressable` (lift on hover, press flat on active), `halftone` (dot pattern bg),
  `sticker` (tilted highlighted word), `ink-link` (tangerine underline link), `prose-rh` (article body).

## Components
- `#/components/ui/button` — `Button` + `buttonVariants` (variants: default, primary, ink, ghost, danger, link; sizes sm, md, lg, icon, icon-sm). Use `buttonVariants()` on `<Link>`/`<a>`.
- `#/components/sticker` — `<Sticker name="mascot-reading" />`. Assets in /public/stickers (see manifest.json).
  Mascot = CRT monitor character. Use stickers for empty states, 404, loading, hero, section accents. Max ~1–2 per viewport.
- Base UI primitives (`@base-ui/react/*`) styled shadcn-style into `src/components/ui/*`: 2px `border-line`, `rounded-md`,
  `shadow-pop-1/2`, focus = 3px `--focus` outline. Popups/dialogs: `panel` look + `animate-pop-in`.

## Rules
- Every interactive surface has an ink border + hard shadow, OR is a plain text link. No soft grey shadows, no gradients, no glassmorphism.
- Borders are 2px (3px for the hero). Never 1px except inline `code`.
- Motion: pressable micro-interactions + one orchestrated moment per page. `ease-pop` for playful pops. Respect reduced motion (already global).
- Copy: sentence case, plain verbs, no ALL CAPS eyebrows, no "→" glued onto every link, no emoji spam.
- Dark mode: `[data-theme=dark]` on <html>; tokens flip automatically. Check both.
- Accessibility: visible focus, 44px touch targets on mobile, alt text, `aria-label` on icon buttons.

## Data (TanStack Query)
- All query options in `src/lib/queries.ts`. Loaders: `context.queryClient.ensureQueryData(q())` for critical data,
  `prefetchQuery` (not awaited) for below-the-fold. Components: `useSuspenseQuery(q())` (critical) or `useQuery` (non-critical).
- Mutations: optimistic updates via `onMutate` + `setQueryData`, rollback in `onError`, `invalidateQueries({ queryKey: qk.content })`
  and `qk.admin` on settle. Server fns are called as `fn({ data })`.
- Links preload on intent (router default). Keep pages instant: no waterfalls; parallelize in loaders with Promise.all.

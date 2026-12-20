# Button

The action control: ink by default, lime for the single most important action on a view.

- Classes: `rh-btn` (primary ink), `rh-btn--brand`, `rh-btn--outline`, `rh-btn--ghost`, `rh-btn--danger`; sizes `rh-btn--sm` (32px), default (36px), `rh-btn--lg` (44px), `rh-btn--icon` (32px square).
- Use **one** `--brand` button per view, for the thing you came to do (Get in touch, Fill, Publish). Everything else is ink, outline or ghost.
- Labels are verbs in sentence case. Icons: Lucide 14px; wrap a lime detail in `.rh-detail` inside ink buttons.
- Icon-only buttons need `aria-label`. Use `<a class="rh-btn">` for navigation, `<button>` for actions.
- shadcn: `variant` default / brand / outline / ghost / destructive.

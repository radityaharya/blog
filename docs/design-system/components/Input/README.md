# Input

Text fields with a visible label, helper text and clear error state.

- Structure: `.rh-field` > `label.rh-label` + `input.rh-input` + optional `.rh-help` / `.rh-help--error`.
- 40px tall, `radius-lg`, border `input` (3:1). Focus: ink border plus a lime halo. Error: `destructive-text` border and a message that says how to fix it.
- Always a real `<label for>`. Placeholders are examples, never the label.
- Works for `textarea` and `select` with the same class.

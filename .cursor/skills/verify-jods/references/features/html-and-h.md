# html, h, and list

Keyed DOM updates that must keep focus, caret, and node identity in a real browser.

## What exists

| Import | Exports |
| --- | --- |
| `jods/html` | `html`, `render` |
| `jods/h` | `h` |
| `jods/list` | `reconcileList` |

`html` template syntax: `key=${id}`, `.prop=${v}`, `?attr=${bool}`, `@event=${fn}`, `${expr}` holes.

`h(tag, props, ...children)`: `on*` props become listeners; `.prop` keys set DOM properties.

`reconcileList(parent, items, keyFn, renderFn)` reuses keyed nodes (`===`) across reorder / insert / delete / update.

## How to drive it in a real browser

1. `render(root, html\`...\`)` with keyed rows containing `<input .value=${...}>`; reorder and update; assert the same input node, `document.activeElement`, and `selectionStart` / `selectionEnd`.
2. Rebuild a subtree with `h(...)` the same way and assert node identity + focus.
3. Drive `reconcileList` on a `<ul>` with per-row inputs through reverse, insert, and label updates.

Spec: `tests/browser/html-h-list.spec.ts`.

## Key invariants

- Same key keeps the same DOM node (`===`) across list moves.
- Focused `<input>` keeps focus and caret across reorder / insert / in-place text updates when the keyed node is reused.
- Setting `.value` must not silently dump the caret at the end when the value string is unchanged or only edited away from the caret (library caret logic).

## What jsdom hides

- Real focus (`document.activeElement`) and selection APIs under Chromium.
- Layout-adjacent focus loss when nodes are moved incorrectly.
- Exact caret restoration after property updates.

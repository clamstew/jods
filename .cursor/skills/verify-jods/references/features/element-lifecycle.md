# Element lifecycle

Custom Elements upgrade order, `JodsElement` hooks, Shadow DOM `ancestor`, and form bindings.

## What exists

| Import | Exports |
| --- | --- |
| `jods/element` | `JodsElement`, `define`, `ancestor` |
| `jods/html` | `html`, `render` (used inside `render()`) |
| `jods` | `store` (and related) when components read reactive state |

`JodsElement` surface used in browsers: static `define(tag)` / `define(tag, Ctor)`, `props`, `shadow`, `styles`, `hydrate`; instance `build(root)`, `onconnect()`, `ondisconnect()`, `onrender()`, `render()`, `root`, `signal`, `update()`, optional `store` / `stores`.

`ancestor(node, Ctor | selector)` walks `assignedSlot` / `parentNode` / `host` across open shadow roots and nested `<slot>` chains. Throws by default when nothing matches. Pass `{ optional: true }` to get `null`.

Issue [#603](https://github.com/clamstew/jods/issues/603): a parent can re-paint when a child reads store state in `constructor` / `build` / `onconnect` / `ondisconnect` because those hooks can run while the parent's template apply is inside `watch`. Child `render()` has its own `watch` and is not affected the same way.

## How to drive it in a real browser

1. Put the custom tag in HTML **before** `customElements.define` / `Ctor.define`, then define; assert the existing node upgrades and paints.
2. Mount parent + child, unmount, remount. Assert `build` / `onconnect` / `ondisconnect` order and that remount does not double-fire stale listeners.
3. With `static shadow = true`, call `ancestor(deepChild, ParentCtor)` from inside the shadow tree.
4. Nest two shadow roots with `<slot>` distribution and assert `ancestor()` finds wrappers around each slot, then the hosts. Closed shadow: `assignedSlot` is null and the walk still finds the host through `parentNode`.
5. Forms: `.value` / `@input` / `@change` / `@submit` via `jods/html` inside `render()` (no separate bind API).

Spec: `tests/browser/element-lifecycle.spec.ts`.

## Key invariants

- Existing markup upgrades when the class is defined; `connectedCallback` still runs `build` then `onconnect` then paint.
- Disconnect runs `ondisconnect` and tears down subscriptions; remount starts a clean lifecycle.
- `ancestor` crosses shadow boundaries; `Element.closest` alone does not.
- `ancestor` follows assigned slots, so a light-DOM child can find a wrapper around the `<slot>` inside the host shadow tree.
- `ancestor` throws by default; `{ optional: true }` returns `null`.

## What jsdom hides

- Real upgrade timing when the element is already in the document before `define`.
- Open Shadow DOM + `host` walking for `ancestor`.
- Native `<input>` / `<select>` / checkbox / form submit behavior and focus.

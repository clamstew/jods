# Element lifecycle

Custom Elements upgrade order, `JodsElement` hooks, Shadow DOM `ancestor`, `jods/context`, and form bindings.

## What exists

| Import | Exports |
| --- | --- |
| `jods/element` | `JodsElement`, `define`, `ancestor` |
| `jods/html` | `html`, `render` (used inside `render()`) |
| `jods/context` | `provide`, `consume` |
| `jods` | `store` (and related) when components read reactive state |

`JodsElement` surface used in browsers: static `define(tag)` / `define(tag, Ctor)`, `props`, `shadow`, `styles`, `hydrate`; instance `build(root)`, `onconnect()`, `ondisconnect()`, `onrender()`, `render()`, `root`, `signal`, `update()`, optional `store` / `stores`.

`ancestor(node, Ctor | selector)` walks `parentNode` / `host` across open shadow roots.

Issue [#603](https://github.com/clamstew/jods/issues/603): a parent can re-paint when a child reads store state in `constructor` / `build` / `onconnect` / `ondisconnect` because those hooks can run while the parent's template apply is inside `watch`. Child `render()` has its own `watch` and is not affected the same way.

## How to drive it in a real browser

1. Put the custom tag in HTML **before** `customElements.define` / `Ctor.define`, then define; assert the existing node upgrades and paints.
2. Mount parent + child, unmount, remount. Assert `build` / `onconnect` / `ondisconnect` order and that remount does not double-fire stale listeners.
3. With `static shadow = true`, call `ancestor(deepChild, ParentCtor)` from inside the shadow tree.
4. `provide(host, key, value)` on a host; `consume(child, key)` from a descendant across a shadow boundary.
5. Forms: `.value` / `@input` / `@change` / `@submit` via `jods/html` inside `render()` (no separate bind API).

Spec: `tests/browser/element-lifecycle.spec.ts`.

## Key invariants

- Existing markup upgrades when the class is defined; `connectedCallback` still runs `build` then `onconnect` then paint.
- Disconnect runs `ondisconnect` and tears down subscriptions; remount starts a clean lifecycle.
- `ancestor` crosses shadow boundaries; `Element.closest` alone does not.
- `provide` / `consume` use the W3C `context-request` event and work across shadow trees.

## What jsdom hides

- Real upgrade timing when the element is already in the document before `define`.
- Open Shadow DOM + `host` walking for `ancestor` and context.
- Native `<input>` / `<select>` / checkbox / form submit behavior and focus.

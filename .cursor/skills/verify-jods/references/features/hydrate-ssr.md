# Hydrate SSR

Adopt server HTML in Chromium with `jods/html/hydrate` without clobbering live user input.

## What exists

| Import | Exports |
| --- | --- |
| `jods/html/hydrate` | `html`, `render` (same update path as `jods/html` after the first adopt) |
| `jods/element` | `JodsElement` with `static hydrate = true` |
| `jods` | `store` |

Use `html` from `jods/html/hydrate` inside components that opt into static-first hydration. Apps that never hydrate keep `jods/html`.

Built file: `dist/html-hydrate.js` (`package.json` export `./html/hydrate`).

## How to drive it in a real browser

1. Serve a fixture whose markup already contains the SSR tree (for example `<b class="live">0</b>` or a form `<input>`).
2. Define a `JodsElement` with `static hydrate = true` whose `render()` returns `html\`...\`` from `jods/html/hydrate`, matching that tree.
3. Before or during connect/hydration, type into a live input (or set value + selection in page script that runs as a user would).
4. Assert the input node identity and typed value survive hydration; then change store state and assert reactive patches without replacing the focused node.

Spec: `tests/browser/hydrate.spec.ts`.

## Key invariants

- First connect adopts existing nodes instead of wiping `innerHTML` when structures match.
- `@event` handlers attach to adopted nodes so clicks/input work before any state write.
- User input typed before/during hydration is not clobbered; later store writes patch in place.

## What jsdom hides

- Real focus retention across adopt + first patch.
- Timing where the user types before the module finishes hydrating.
- Declarative Shadow DOM / open shadow adopt paths that jsdom only partially emulates.

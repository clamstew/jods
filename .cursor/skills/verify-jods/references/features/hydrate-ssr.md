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
3. Capture the original input, focus it, and type into it before defining the custom element. Record its selection.
4. Define the element and assert that the same input node, its focus, typed value, and selection survive hydration without refocusing. Then change store state and assert reactive patches without replacing the focused node.

Spec: `tests/browser/hydrate.spec.ts`.

## Key invariants

- First connect adopts existing nodes instead of wiping `innerHTML` when structures match.
- `@event` handlers attach to adopted nodes so clicks/input work before any state write.
- Hydration can overwrite input typed before upgrade when it writes `.value` from the store. Read the live field in `render()`, as `tests/browser/fixtures/hydrate.html` does, to preserve that input. Later store writes patch in place.

## What jsdom hides

- Real focus retention across adopt + first patch.
- Timing where the user types before the module finishes hydrating.
- Declarative Shadow DOM / open shadow adopt paths that jsdom only partially emulates.

# Quickstart - Acorn Counter

> Build a reactive acorn counter with store, JodsElement, jods/html, and computed in 5-10 minutes

# ⚡ Quickstart - Acorn Counter (5-10 min)

Build a tiny squirrel counter with jods. You will create a store, a Web Component, and a computed status line.

**Runnable example:** [`examples/tutorials/acorn-counter`](https://github.com/clamstew/jods/tree/main/examples/tutorials/acorn-counter) · [Open in StackBlitz](https://stackblitz.com/github/clamstew/jods/tree/main/examples/tutorials/acorn-counter)

## 📋 You will learn

- Create a reactive `store()` and mutate it like a plain object
- Keep each `JodsElement` class in its own file
- Read `acorns` in `render()` so the element auto-tracks changes and repaints
- Return Lit-style markup from `render()` with `jods/html`
- Derive UI text with `computed()`

## Target file tree

```text
acorn-counter/
├── index.html
├── package.json
└── src/
    ├── main.ts
    ├── style.css
    ├── stores/
    │   └── acorns.ts
    └── components/
        └── acorn-counter.ts
```

## 👉 Step 1. Create the Vite app

```bash
pnpm create vite@latest acorn-counter --template vanilla-ts
cd acorn-counter
pnpm add jods
pnpm dev
```

Replace the starter files as you go. Keep Vite's default tooling.

**Checkpoint:** the Vite page loads in your browser.

## 👉 Step 2. Create the store

Replace `src/stores/acorns.ts` with this complete file:

```ts
// src/stores/acorns.ts
import { store, computed } from "jods";

export const acorns = store({
  count: 0,
  goal: 10,
});

export const status = computed(() =>
  acorns.count >= acorns.goal ? "Full jar!" : "Keep going"
);

export function addAcorn() {
  acorns.count += 1;
}

export function removeAcorn() {
  if (acorns.count > 0) acorns.count -= 1;
}

export function resetAcorns() {
  acorns.count = 0;
}
```

Standalone `computed()` values are functions. Call `status()` to read the current string. When a computed is assigned onto a store property, you read it as a property instead.

**Checkpoint:** import the store in the browser console or a temporary `console.log(acorns.count)` and confirm it is `0`.

## 👉 Step 3. Build the component with `jods/html`

Create `src/components/acorn-counter.ts`:

```ts
// src/components/acorn-counter.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import {
  acorns,
  status,
  addAcorn,
  removeAcorn,
  resetAcorns,
} from "../stores/acorns";

class AcornCounter extends JodsElement {
  render() {
    return html`
      <p class="count">${acorns.count} / ${acorns.goal} acorns</p>
      <p class="status">${status()}</p>
      <div class="row">
        <button type="button" @click=${() => removeAcorn()}>Remove</button>
        <button type="button" @click=${() => addAcorn()}>Add</button>
        <button
          type="button"
          class="secondary"
          @click=${() => resetAcorns()}
        >
          Reset
        </button>
      </div>
    `;
  }
}

AcornCounter.define("acorn-counter");
```

Idioms in this file:

- One `JodsElement` class per file
- Reading `acorns` and `status()` in `render()` auto-tracks those stores. Explicit `store = acorns` remains supported.
- Return `html\`...\`` from `render()`; `JodsElement` mounts it into `this.root`
- Keep the template at one call site so later paints update drop zones in place
- Prefer `AcornCounter.define(tag)` after the class body (zero ordering footgun). `define(name, Class)` also works. `static { this.define(tag); }` must sit below `static props` and `static shadow`; development warns if reversed (**0 B** in production).

:::tip 🪶 Smaller bundle swap
Want the smallest possible markup helper? Swap `jods/html` for `jods/h` (**401 B** standalone / **1.91 kB** with `jods/element`). Coding agents often pick `jods/h` when every byte counts. See the [Web Components guide](https://jods.run/guides/web-components.md#jodsh-hyperscript-401-b-gzip).
:::

**Checkpoint:** after the next mount step, Add / Remove change the count.

## 👉 Step 4. Mount the component

`src/main.ts`:

```ts
// src/main.ts
import "./components/acorn-counter";
```

`index.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Acorn Counter</title>
    <link rel="stylesheet" href="/src/style.css" />
  </head>
  <body>
    <main>
      <h1>Acorn Counter</h1>
      <acorn-counter></acorn-counter>
    </main>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

Optional starter CSS lives in the [example app](https://github.com/clamstew/jods/tree/main/examples/tutorials/acorn-counter/src/style.css). Light DOM plus a standard `.css` import is the default app styling story; see [Styling](https://jods.run/guides/web-components.md#styling).

**Checkpoint:** the counter shows on the page and buttons update the count.

## 👉 Step 5. Watch the computed status

Click **Add** until the count reaches `10`.

**Checkpoint:** the status flips from `Keep going` to `Full jar!`. Reset brings it back.

## Next steps

- Tier 2: [Build an LLM Chat Portal](https://jods.run/tutorials/llm-portal.md) (~30 min)
- Reference: [Web Components guide](https://jods.run/guides/web-components.md) (including [Styling](https://jods.run/guides/web-components.md#styling))
- Reference: [API Reference](https://jods.run/api-reference.md)

## No-build HTML note

Prefer Vite for the tutorials. For a quick demo without a bundler, use an import map:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Acorn Counter (no build)</title>
    <script type="importmap">
      {
        "imports": {
          "jods": "https://esm.sh/jods@3.0.0",
          "jods/element": "https://esm.sh/jods@3.0.0/element",
          "jods/html": "https://esm.sh/jods@3.0.0/html"
        }
      }
    </script>
  </head>
  <body>
    <acorn-counter></acorn-counter>
    <script type="module">
      import { store, computed } from "jods";
      import { JodsElement } from "jods/element";
      import { html } from "jods/html";

      const acorns = store({ count: 0, goal: 10 });
      const status = computed(() =>
        acorns.count >= acorns.goal ? "Full jar!" : "Keep going"
      );

      class AcornCounter extends JodsElement {
        render() {
          return html`
            <p>${acorns.count}</p>
            <p>${status()}</p>
            <button @click=${() => acorns.count++}>Add</button>
          `;
        }
      }

      AcornCounter.define("acorn-counter");
    </script>
  </body>
</html>
```

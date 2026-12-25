# Quickstart - Acorn Counter

> Build a reactive acorn counter with store, JodsElement, jods/html, and computed in 5-10 minutes

# ⚡ Quickstart - Acorn Counter (5-10 min)

You will build this acorn counter. It is running here, so fill the jar:

**Runnable example:** [`examples/tutorials/acorn-counter`](https://github.com/clamstew/jods/tree/main/examples/tutorials/acorn-counter) · [Open in StackBlitz](https://stackblitz.com/github/clamstew/jods/tree/main/examples/tutorials/acorn-counter)

## 📋 You will learn

- Keep state in a `store()` and change it like any object
- Show it with a component of your own, `<acorn-counter>`
- Let the page follow every change by itself
- Work out a text from the state with `computed()`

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

You will replace the starter files as you go.

**Checkpoint:** the Vite page loads in your browser.

## 👉 Step 2. Create the store

Create `src/stores/acorns.ts` with this complete file:

```ts
// src/stores/acorns.ts
import { store, computed } from "jods";

export const acorns = store({ count: 0, goal: 10 });

export const status = computed(() =>
  acorns.count === acorns.goal
    ? "Full jar!"
    : "Keep going"
);
```

`status` is a function here: `status()` gives the current text. A `computed()` inside a store is read like any other key, without `()`.

There is nothing to see yet. The component comes next.

## 👉 Step 3. Build the component with `jods/html`

Create `src/components/acorn-counter.ts`:

```ts
// src/components/acorn-counter.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { acorns, status } from "../stores/acorns";

class AcornCounter extends JodsElement {
  render() {
    const { count, goal } = acorns;
    return html`
      <p class="jar" aria-hidden="true">
        ${"🌰".repeat(count)}
      </p>
      <p class="count">${count} / ${goal}</p>
      <p class="status">${status()}</p>
      <div class="row">
        <button
          ?disabled=${count === 0}
          @click=${() => acorns.count--}
        >
          Remove
        </button>
        <button
          ?disabled=${count === goal}
          @click=${() => acorns.count++}
        >
          Add
        </button>
        <button
          @click=${() => (acorns.count = 0)}
        >
          Reset
        </button>
      </div>
    `;
  }
}

AcornCounter.define("acorn-counter");
```

The buttons change the object directly. There are no actions or setters to write.

`render()` reads `acorns`, so it runs again when `acorns` changes. Put each component in its own file, and call `define()` after the class. [Why](https://jods.run/guides/web-components-reference.md#shared-idioms)

:::tip 🪶 Smaller bundle swap
`jods/h` is smaller than `jods/html`, and more work to write. See the [Web Components guide](https://jods.run/guides/web-components-reference.md#h) and [When to use which](https://jods.run/guides/web-components.md#when-to-use-which) for sizes. With `jods/h`, create the elements in `build(root)` and change them in `render()`: a tree returned from `render()` is replaced on every update, and the button you pressed loses the focus.
:::

:::note 🛠️ No-build HTML
To try it in one HTML file without Vite, use the [import map with jods@4.10.0](#no-build-html-note) at the end of this page.
:::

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

Your normal CSS works inside the component. Copy the [styles of the example](https://github.com/clamstew/jods/tree/main/examples/tutorials/acorn-counter/src/style.css) into `src/style.css`, or write your own. More about [styling](https://jods.run/guides/web-components.md#styling).

**Checkpoint:** the counter is on the page, and the buttons change it.

## 👉 Step 5. Watch the computed status

Click **Add** until the count reaches `10`.

**Checkpoint:** the text changes from `Keep going` to `Full jar!`. **Reset** brings it back.

## Next steps

- [Build an LLM Chat Portal](https://jods.run/tutorials/llm-portal.md), in about 30 minutes
- [Web Components](https://jods.run/guides/web-components.md): props, lists, forms and styling
- [API Reference](https://jods.run/api-reference.md)

## No-build HTML note {#no-build-html-note}

Save this as an `.html` file and open it:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Acorn Counter (no build)</title>
    <script type="importmap">
      {
        "imports": {
          "jods": "https://cdn.jsdelivr.net/npm/jods@4.10.0/dist/index.js",
          "jods/element": "https://cdn.jsdelivr.net/npm/jods@4.10.0/dist/element.js",
          "jods/html": "https://cdn.jsdelivr.net/npm/jods@4.10.0/dist/html.js"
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

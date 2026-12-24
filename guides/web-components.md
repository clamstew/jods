# Using jods with Web Components

> Plain custom elements with a jods store. Zero helper, JodsElement, or shadow

`JodsElement` is a thin base for custom elements: build once, auto-track jods store reads in `render()`, and repaint when those stores change. A jods store is still a plain object you mutate (`counter.count++`). No hooks, no compiler.

**On this page**

1. [Tutorial](#tutorial) - three markup paths (`jods/html`, `jods/h`, plain `jods/element`)
2. [Props and lists](#props-and-lists) - `static props`, keyed lists, when to use which
3. [Styling and shadow](#styling) - Light DOM apps, Shadow DOM widgets, encapsulation
4. [Reference](#reference) - lifecycle, static-first hydrate, DSD, Lit, plain `HTMLElement`

What `JodsElement` does for you on every path:

- **build-once**: `build(root)` on first connect only (moves / reconnects skip it)
- **auto-track**: `render()` records jods store reads and repaints when those stores change. No `store` / `stores` declaration is required.
- **subscribe / unsubscribe**: wired in `connectedCallback` / `disconnectedCallback`. Explicit `store` / `stores` remain supported for custom stores and for stores that should repaint even when a given render does not read them.
- **batching**: store notifications route through `update()`, and several sync writes or observed attributes coalesce into one microtask render.

Use `onconnect` / `ondisconnect` for outside resources (window listeners, timers), not for DOM setup. Prefer `this.signal` in `onconnect()` so those listeners and `fetch()` calls abort automatically on disconnect.

## Tutorial {#tutorial}

Human-facing docs start with familiar HTML:

1. `jods/html` - recommended / Lit-style tagged templates
2. `jods/h` - smaller drop-in swap for minimal bundles and coding agents
3. Plain `jods/element` - manual DOM bindings, no markup helper

Exact gzip sizes live once in [When to use which](#when-to-use-which) (and [Bundle Size](https://jods.run/bundle-size.md)). Shadow DOM, `static props`, and `jods/list` cover encapsulation, parent-to-child props, and keyed rows. Plain `HTMLElement` stays in [Reference](#reference).

### Shared idioms {#shared-idioms}

State them once and reuse everywhere:

- **Own files.** Keep each `JodsElement` class in its own file.
- **Define order.** Prefer `MyEl.define("x-tag")` after the class body (zero ordering footgun). `define("x-tag", MyEl)` also works. If you register inside the class body, place `static { this.define("x-tag"); }` **below** `static props` and `static shadow`. Reversing that order breaks reactive props (and can skip shadow for DOM nodes already in the document). In development (`process.env.NODE_ENV !== "production"`), `jods/element` logs a warning; production stays **0 B**. `MyEl.define(tag)` and `static { this.define(tag); }` return the subclass constructor and no-op when the tag is already registered.
- **Template call site.** Keep a `jods/html` template at one call site (a function or method) so later paints update drop zones in place. Two identical-looking templates in different places are different templates and remount.

Shared stores for the examples below:

```js
// stores.ts
import { store, computed } from "jods";

export const counter = store({ count: 0 });

export const todos = store({
  items: [{ id: 1, text: "Try jods", done: false }],
  draft: "",
  nextId: 2,
});
todos.left = computed(
  () => todos.items.filter((item) => !item.done).length
);
```

### 1. `jods/html` {#jodshtml-tagged-templates-293-kb-gzip}

Recommended default for humans. Lit-style tagged templates. See [When to use which](#when-to-use-which) for sizes.

```js
// counter-card.ts
import { html } from "jods/html";
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XCounter extends JodsElement {
  render() {
    return html`
      <button @click=${() => counter.count--}>-</button>
      <b>${counter.count}</b>
      <button @click=${() => counter.count++}>+</button>
    `;
  }
}
XCounter.define("x-counter");
```

`html` returns `{ strings, values }`. `JodsElement.render()` may return that result. The element mounts it into `this.root` through `Symbol.for("jods.render")`. `jods/element` and `jods/html` stay separate entries. Neither imports the other.

You can still call `render(container, result)` yourself. On the first call it mounts. When the **same call-site** `TemplateStringsArray` is reused, it updates only changed drop zones in place. DOM nodes, focus, selection, and `<input>` state stay put. See [Shared idioms](#shared-idioms) for the one-call-site rule.

Drop zones:

| Syntax | Role |
| --- | --- |
| `` html`<p>${v}</p>` `` | Text / child. Strings, numbers, `Node`, nested `html` results, nested arrays. Skips `null` / `undefined` / `false` / `true`. |
| `` attr=${v} `` / `` attr="${v}" `` | Whole-value attribute. `null` / `undefined` / `false` remove it; `true` sets `""`. |
| `` class="card ${active ? "on" : ""}" `` | Partial / multi-hole attribute. Static segments + stringified values; `null` / `undefined` / `false` become `""`. Also `style="width:${w}%"` and `href="/items/${id}/${slug}"`. |
| `` ?disabled=${cond} `` | Boolean attribute. Truthy sets `""`; falsy removes. |
| `` .value=${v} `` / `` .checked=${v} `` | DOM property, applied after children (`<select .value=${v}>`). Reverts rejected user edits on re-render while preserving focus. Attribute forms (`value=${v}`) leave user edits alone. |
| `` @click=${fn} `` | Event listener. Swaps when the function identity changes; removes on `null` / `undefined` / `false`; no-ops when the same reference is passed again. |

Child arrays reconcile **by position** unless the row template has a `key`. Put `key=${id}` on the row's first element and the row keeps its DOM nodes across reorder, insert, and delete:

```js
html`<ul>
  ${todos.items.map((item) => html`<li key=${item.id}>${item.text}</li>`)}
</ul>`;
```

`key` is identity only and is never written to the DOM. Keys should be unique within one child hole. With duplicates every row still renders, but only the first of them keeps its nodes and the others are recreated. The key must be one value: write `` key=${`${a}-${b}`} ``, not `key="${a}-${b}"`, which stays a normal attribute. A `key` on any other element stays a normal attribute.

#### `jods/html` caveats {#jodshtml-caveats}

- **Call-site identity.** Parsing is cached on the `TemplateStringsArray` object. Keep the template at one call site. See [Shared idioms](#shared-idioms).
- **Unkeyed lists.** Child arrays without `key` move content by index. Add `key=${id}` when rows must keep identity across reorder.
- **Focus on moved rows.** Reorders use `moveBefore()` where the browser has it, which keeps focus in the row that moves. Other browsers fall back to `insertBefore()`, and a focused input inside a moved row loses focus (its value stays). `reconcileList` restores focus itself.
- **Raw-text elements.** Holes inside `<textarea>`, `<style>`, `<title>`, and `<script>` are not reliable. Those elements treat markup as text. Set `.value` / `textContent` instead.
- **`<template>` content.** Holes inside a nested `<template>` element are not walked.
- **Comment markers.** Child holes leave nonce comment markers in the live DOM (`innerHTML` will show them). Internal comment and attribute markers use a per-load nonce so static comments such as `<!--j#0-->` do not collide.
- **Browser-only.** `render` needs `document`.
- **Trusted Types.** Mounting assigns `innerHTML` on a `<template>`. A Trusted Types CSP must allow that assignment (or a policy that can produce the markup).
- **Cleared containers.** If something else calls `container.replaceChildren()` or sets `innerHTML = ""`, the next `render` with the same template remounts instead of updating detached nodes.

### 2. `jods/h` {#jodsh-hyperscript-401-b-gzip}

Smaller drop-in swap when you or a coding agent want the smallest possible bundle. See [When to use which](#when-to-use-which) for sizes. Keep classes in their own files ([Shared idioms](#shared-idioms)).

```js
// counter-card.ts
import { h } from "jods/h";
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XCounter extends JodsElement {
  render() {
    return [
      h("button", { onclick: () => counter.count-- }, "-"),
      " ",
      h("b", null, String(counter.count)),
      " ",
      h("button", { onclick: () => counter.count++ }, "+"),
    ];
  }
}
XCounter.define("x-counter");
```

`JodsElement.render()` may return a `Node` or `Node[]`. The element mounts that value into `this.root` with `replaceChildren(...)`. `null` / `false` clear children. Returning `undefined` (the default for an imperative `render()`) leaves the DOM as `render()` mutated it. Returning a fresh `h(...)` tree remounts those nodes, so keep focused `<input>` / `<textarea>` / `<select>` in `build(root)` and patch them in `render()`, or use `jods/html`. Returning `Node` / `Node[]` also replaces style nodes that `build(root)` appended. Use `adoptedStyleSheets`, or return the style node in the array.

`h(tag, props?, ...children)`:

- Pass `null` for `props` when you only have children: `h("div", null, "hi")`.
- `on*` keys with a function value call `addEventListener(name.slice(2), fn)` (`onclick` → `"click"`). Use lowercase event names (`onclick`, not `onClick`).
- Keys starting with `"."` set a DOM property **after** children are appended, so `h("select", { ".value": "b" }, optionA, optionB)` works.
- Other keys are HTML attributes: `null` / `undefined` / `false` remove the attribute; `true` sets `""`; otherwise `String(value)`. `style` is a string attribute (`style: "color:red"`), not a style object.
- Children: `null` / `undefined` / `false` / `true` are skipped (so `cond && h(...)` renders nothing). Arrays flatten at any depth. `Node`s append as-is. Other primitives become text nodes.

`jods/h` creates **HTML elements only**. For SVG, use `jods/html` or `document.createElementNS`. Do not pass untrusted strings to `onclick` or `.innerHTML`. Put user text in children / `textContent`.

### 3. Plain `jods/element` {#2-jodselement}

Same counter with raw DOM and no markup helper. `build(root)` runs **once** per instance; listeners live on the buttons; cache the `<b>`. Registration: [Shared idioms](#shared-idioms).

```js
// counter-card.ts
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XCounter extends JodsElement {
  build(root) {
    const dec = document.createElement("button");
    const inc = document.createElement("button");
    dec.textContent = "-";
    inc.textContent = "+";
    dec.onclick = () => counter.count--;
    inc.onclick = () => counter.count++;
    this.b = document.createElement("b");
    root.append(dec, this.b, inc);
  }
  render() {
    this.b.textContent = counter.count;
  }
}
XCounter.define("x-counter");
```

## Props and lists {#props-and-lists}

Parent-to-child props, keyed rows that keep DOM identity and focus, and a size sheet.

### `static props` {#4-static-props}

Declare per-instance props with a plain object of default values. Types come from `typeof` on each default. Primitive keys become reactive instance properties and kebab-case observed attributes. Object, `null`, `undefined`, and function keys stay JS-only. Use this for parent-to-child prop passing.

```js
// badge-card.ts
import { JodsElement } from "jods/element";

class XBadge extends JodsElement {
  static shadow = true;
  static props = {
    count: 0,
    items: [],
    onSelect: () => {},
    label: "",
    maxItems: 10,
    disabled: false,
    user: null,
  };

  render() {
    this.root.textContent = `${this.label} (${this.maxItems})`;
  }
}
XBadge.define("x-badge");
```

Three ways to pass props:

1. **Declarative HTML attributes** (strings and primitives only): `<x-badge label="Orders" max-items="20"></x-badge>`
2. **Parent-to-child binding** in `jods/html` (``.prop=${value}``) and `jods/h` (`h("x-badge", { label, maxItems, ".user": user })`)
3. **Direct JS property assignment** after `createElement` / `querySelector` (works for objects, arrays, and functions too):

```js
const badge = document.createElement("x-badge") as XBadge;
// or: const badge = document.querySelector<XBadge>("x-badge");
badge.label = "Orders";
badge.maxItems = 20;
badge.user = { name: "Pip Hazel" };
badge.onSelect = (id) => console.log(id);
```

In TypeScript, add matching `declare` fields on the subclass (`declare label: string`). Direct properties match native elements, so the bindings above feel natural.

Coercion for observed primitives:

| Default type | Attribute behavior |
| --- | --- |
| `string` | Observed. Missing attribute keeps the default. |
| `number` | Observed. `null`, `""`, and `NaN` fall back to the default. `"0"`, `"-5"`, and `"3.14"` coerce with `Number`. |
| `boolean` | HTML presence. Present means `true`, including `disabled="false"`. Missing means `false`. |

Setting `el.maxItems = 20` or `el.user = next` skips `Object.is` no-ops and calls `update()`. Attributes do not reflect by default. JS writes stay off the DOM.

Boolean default `true` caveat: removing the attribute yields `false`, even if the default was `true`. That is standard HTML presence behavior.

Array and object defaults are shared by reference across instances. `static props` is a shallow primitive bag. Replace arrays and objects. In-place mutation such as `.push()` does not call `update()`.

```js
// Avoid: mutates the shared default and skips update()
this.items.push(x);

// Prefer: immutable replace triggers update()
this.items = [...this.items, x];
```

For mutable collections or per-instance reactive state, prefer `store()`:

```js
// list-card.ts
import { store } from "jods";
import { JodsElement } from "jods/element";

class XList extends JodsElement {
  state = store({ items: [] });
  render() {
    this.root.textContent = this.state.items.join(",");
  }
}
XList.define("x-list");
```

<details>
<summary>Edge cases and rules</summary>

- Pre-upgrade own properties (`el.items = [...]` before `customElements.define()`) are rescued on connect.
- A JS property set before connect wins over the default.
- Initial HTML attributes are read before the first paint. Connect still paints once.
- In development, plain-object and array defaults in `static props` are deep-frozen, and `jods/element` warns once per mutable default. Nested objects and arrays are frozen too. `store()` proxies, callbacks, and class instances (`Date`, `Map`, `Set`, DOM nodes, custom classes) stay untouched. Node and bundlers load `dist/element.dev.js` through the `development` export condition. Production `jods/element` stays stripped (**0 B**).
- A subclass without its own `static props` inherits the parent object. A subclass that declares `static props` replaces it. Spread the parent object to extend: `static props = { ...Parent.props, extra: "" }`.
- If the subclass already defines a getter or setter for a key, `JodsElement` leaves that accessor alone.
- Avoid `HTMLElement` built-in names such as `id`, `title`, and `hidden`.
- Frozen shared defaults in development example:

```js
class XItems extends JodsElement {
  static props = { items: [] };
  render() {
    this.root.textContent = this.items.join(",");
  }
}
const a = new XItems();
const b = new XItems();
a.items.push("x"); // TypeError in development (frozen shared default)
a.items = [...a.items, "x"]; // reactive replace
```

</details>

### Lists and inputs {#lists-and-inputs}

In `jods/html`, start with [`key=${id}` on the row](#jodshtml-tagged-templates-293-kb-gzip). Use `jods/list` with `jods/h` or hand-built nodes, or when you need its focus restore in every browser.

Keyed lists reuse row nodes by id so an `<input>` inside a row keeps focus across reorder, insert, and delete. Import `reconcileList` from optional `jods/list`. Apps that do not use it pay **0 B** on `jods`, `jods/element`, `jods/h`, and `jods/html`. Size: [When to use which](#when-to-use-which).

`reconcileList(parent, items, keyOf, render)`:

- `parent` should contain only list rows (`ul`, `ol`, `tbody`, or a dedicated wrapper).
- `keyOf(item, index)` should return a stable primitive (`id`).
- `render(item, index, node)` receives the previous node for that key (`undefined` on first create). Update that node in place and return an `Element` or `Text` node. Do not return a `DocumentFragment` (it empties on the next pass) or an `HtmlResult` (that throws a `TypeError`).
- Missing (`null` / `undefined`) or duplicate keys skip that item. Unused row nodes are removed.

Put user text in `textContent` or input `.value`. Write a field only when it changed.

#### TodoList with `jods/html` (recommended)

Keep one stable `<ul>` node. Reconcile rows into it, then drop that node into the template. `reconcileList` needs a DOM `Element` back per row, while ``render(li, html`...`)`` lets you write and patch row markup with `jods/html` in place. Direct store writes (`item.done = !item.done`, `todos.items.push(...)`, `todos.items = next`) schedule one `JodsElement` paint. No hooks.

```js
import { batch } from "jods/batch";
import { JodsElement } from "jods/element";
import { html, render } from "jods/html";
import { reconcileList } from "jods/list";
import { todos } from "./stores";

class TodoList extends JodsElement {
  build() {
    this.ul = document.createElement("ul");
  }
  render() {
    reconcileList(
      this.ul,
      todos.items,
      (item) => item.id,
      (item, _index, node) => {
        const li = node ?? document.createElement("li");
        render(
          li,
          html`
            <input
              type="checkbox"
              .checked=${item.done}
              @change=${() => {
                item.done = !item.done;
              }}
            />
            <input
              .value=${item.text}
              @input=${(e) => {
                item.text = e.target.value;
              }}
            />
            <button
              type="button"
              @click=${() => {
                const i = todos.items.indexOf(item);
                if (i > 0) {
                  const next = todos.items.slice();
                  [next[i - 1], next[i]] = [next[i], next[i - 1]];
                  todos.items = next;
                }
              }}
            >
              Up
            </button>
            <button
              type="button"
              @click=${() => {
                todos.items = todos.items.filter((row) => row.id !== item.id);
              }}
            >
              Delete
            </button>
          `
        );
        li.dataset.id = String(item.id);
        li.classList.toggle("done", item.done);
        return li;
      }
    );
    return html`
      <form
        @submit=${(e) => {
          e.preventDefault();
          const text = todos.draft.trim();
          if (!text) return;
          batch(todos, () => {
            todos.items.push({
              id: todos.nextId++,
              text,
              done: false,
            });
            todos.draft = "";
          });
        }}
      >
        <input
          .value=${todos.draft}
          @input=${(e) => {
            todos.draft = e.target.value;
          }}
        />
        <button type="submit">Add</button>
      </form>
      ${this.ul}
    `;
  }
}
TodoList.define("x-todo-list");
```

This example does not use `key`, so the stable `this.ul` node is what keeps row identity. With `key=${item.id}` on each `<li>`, `html` does that for you and you can drop `this.ul` and `jods/list`.

:::tip 🪶 Smaller bundle swap
Need the same list with `jods/h`? Open the details below, or see the short `jods/h` list snippet in [Reference](#reference-jodsh-list).
:::

<details>
<summary>Same list with <code>jods/h</code></summary>

```js
import { batch } from "jods/batch";
import { JodsElement } from "jods/element";
import { h } from "jods/h";
import { reconcileList } from "jods/list";
import { todos } from "./stores";

class TodoList extends JodsElement {
  build(root) {
    this.input = h("input", {
      oninput: () => {
        todos.draft = this.input.value;
      },
    });
    this.ul = h("ul");
    root.append(
      h(
        "form",
        {
          onsubmit: (e) => {
            e.preventDefault();
            const text = todos.draft.trim();
            if (!text) return;
            batch(todos, () => {
              todos.items.push({
                id: todos.nextId++,
                text,
                done: false,
              });
              todos.draft = "";
            });
          },
        },
        this.input,
        h("button", { type: "submit" }, "Add")
      ),
      this.ul
    );
  }
  render() {
    if (this.input.value !== todos.draft) this.input.value = todos.draft;
    reconcileList(
      this.ul,
      todos.items,
      (item) => item.id,
      (item, _index, node) => {
        let li = node;
        if (!li) {
          li = h(
            "li",
            { "data-id": String(item.id) },
            h("input", { type: "checkbox", "data-toggle": "" }),
            h("input", { "data-edit": "" }),
            h("button", { type: "button", "data-up": "" }, "Up"),
            h("button", { type: "button", "data-del": "" }, "Delete")
          );
          li.querySelector("[data-toggle]").onchange = () => {
            item.done = !item.done;
          };
          li.querySelector("[data-edit]").oninput = (e) => {
            item.text = e.target.value;
          };
          li.querySelector("[data-up]").onclick = () => {
            const i = todos.items.indexOf(item);
            if (i > 0) {
              const next = todos.items.slice();
              [next[i - 1], next[i]] = [next[i], next[i - 1]];
              todos.items = next;
            }
          };
          li.querySelector("[data-del]").onclick = () => {
            todos.items = todos.items.filter((row) => row.id !== item.id);
          };
        }
        const box = li.querySelector("[data-toggle]");
        const edit = li.querySelector("[data-edit]");
        box.checked = item.done;
        if (edit.value !== item.text) edit.value = item.text;
        li.dataset.id = String(item.id);
        li.classList.toggle("done", item.done);
        return li;
      }
    );
  }
}
TodoList.define("x-todo-list");
```

</details>

<details>
<summary>Same list with plain <code>jods/element</code></summary>

```js
reconcileList(this.ul, todos.items, (item) => item.id, (item, _index, node) => {
  const li = node ?? document.createElement("li");
  li.dataset.id = String(item.id);
  if (li.textContent !== item.text) li.textContent = item.text;
  li.classList.toggle("done", item.done);
  return li;
});
```

</details>

### When to use which {#when-to-use-which}

Gzip sizes from [Bundle Size](https://jods.run/bundle-size.md). Unused optional entries stay **0 B**.

| Choice | Gzip | Use when |
| --- | --- | --- |
| `jods/html` | **4.82 kB** with `jods/element`, **3.04 kB** standalone | Recommended default - familiar Lit-style HTML |
| `jods/h` | **2.23 kB** with `jods/element`, **401 B** standalone | Smaller drop-in swap for minimal bundles / coding agents |
| Plain `jods/element` | **1.99 kB** | Manual DOM bindings, no markup helper |
| `jods/list` | **+554 B** | Keyed rows that keep focus and DOM identity |
| Shadow DOM / `static props` | (in `jods/element`) | Encapsulation and parent-to-child props |
| Plain `HTMLElement` | **0 B** | Zero dependency on `jods/element` |
| Already on Lit | **0 B** extra | Call `store.subscribe(() => this.requestUpdate())` and skip `JodsElement` |

**Mixing helpers by role.** Default to `jods/html` for app UI. Drop to `jods/h` on retained or hot paths, or when the gzip budget is tight. You can mix both in one app; unused helpers stay out of the bundle.

## Styling and shadow {#styling}

`jods/element` stays style-runtime free (**0 B**). Pick a path by scenario.

### Apps (default recommendation)

Stay on **Light DOM** (the default). Import standard `.css` files (CSS custom properties, `[data-theme]`, native `@scope`, CSS Modules) or use Tailwind CSS. Build-time only: **0 B** JS styling runtime.

Vite extracts, minifies, and hashes a separate cacheable `.css` file automatically. Global stylesheets, themes, web fonts, and Tailwind utilities work out of the box with no Shadow DOM friction.

Tailwind CSS v4 notes: `@property` rules register only at document scope (not inside Shadow DOM), so utility classes that depend on them work cleanly in Light DOM without extra workarounds. Also, `CSSStyleSheet.replaceSync()` drops `@import` rules, so keep imports in a normal stylesheet (or Light DOM) rather than feeding imported CSS through `replaceSync`.

```js
// main.js (app entry)
import "./styles.css";
import "./components/x-counter.js";
```

```css
/* styles.css */
:root,
[data-theme="light"] {
  --ink: #1a1a1a;
  --surface: #f7f7f5;
}

[data-theme="dark"] {
  --ink: #f5f5f5;
  --surface: #121212;
}

@scope (x-counter) {
  :scope {
    color: var(--ink);
    background: var(--surface);
  }
}
```

```js
// x-counter.js
import { html } from "jods/html";
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XCounter extends JodsElement {
  render() {
    return html`
      <button @click=${() => counter.count--}>-</button>
      <b>${counter.count}</b>
      <button @click=${() => counter.count++}>+</button>
    `;
  }
}
XCounter.define("x-counter");
```

### Shadow DOM widgets {#3-jodselement--shadow}

Use **Shadow DOM** (`static shadow = true`) when you need zero-clash encapsulation for embeddable or portable widgets. Scoped styles stay inside. Prefer real `.css` files over inline `<style>` strings.

`true` means `{ mode: "open" }`. Pass a full `ShadowRootInit` for closed mode. An existing `shadowRoot` (declarative shadow DOM) is reused.

```js
// x-counter.js
import { JodsElement } from "jods/element";
import { counter } from "./stores";
import styles from "./counter.css?inline";

const sheet = new CSSStyleSheet();
sheet.replaceSync(styles);

class XCounter extends JodsElement {
  static shadow = true;
  build(root) {
    root.adoptedStyleSheets = [sheet];
    const dec = document.createElement("button");
    const inc = document.createElement("button");
    dec.textContent = "-";
    inc.textContent = "+";
    dec.onclick = () => counter.count--;
    inc.onclick = () => counter.count++;
    this.b = document.createElement("b");
    root.append(dec, this.b, inc);
  }
  render() {
    this.b.textContent = counter.count;
  }
}
XCounter.define("x-counter");
```

#### Vite `?inline` + `adoptedStyleSheets`

Import a real `.css` file with `?inline`, create one `CSSStyleSheet` at module scope, and adopt it once in `build(root)` (or `onconnect()`). That keeps editor tooling and CSS minification on real `.css` files, and the sheet parses once per module across all instances via `adoptedStyleSheets`. Vite still bundles the minified string into the JS chunk, so for a separately cacheable `.css` file use `?url` + `<link rel="stylesheet">` instead.

```js
// x-widget.js
import { html } from "jods/html";
import { JodsElement } from "jods/element";
import styles from "./widget.css?inline";

const sheet = new CSSStyleSheet();
sheet.replaceSync(styles);

class XWidget extends JodsElement {
  static shadow = true;
  build(root) {
    root.adoptedStyleSheets = [sheet];
  }
  render() {
    return html`<p part="label">Hello</p>`;
  }
}
XWidget.define("x-widget");
```

```css
/* widget.css */
:host {
  display: block;
  color: var(--widget-ink, #1a1a1a);
}

p {
  margin: 0;
  font: 600 1rem system-ui;
}
```

#### Vite `?url` + `<link rel="stylesheet">`

Import the hashed asset URL and render a `<link>` inside the shadow root. The stylesheet stays a separate, independently cacheable `.css` file.

```js
// x-widget.js
import { html } from "jods/html";
import { JodsElement } from "jods/element";
import stylesUrl from "./widget.css?url";

class XWidget extends JodsElement {
  static shadow = true;
  render() {
    return html`
      <link rel="stylesheet" href=${stylesUrl} />
      <p part="label">Hello</p>
    `;
  }
}
XWidget.define("x-widget");
```

For intentional theming across a shadow boundary, use CSS custom properties (`--var` on the host or an ancestor) and `::part()` for selected internal surfaces. See [What gets encapsulated](#what-gets-encapsulated).

### What gets encapsulated {#what-gets-encapsulated}

| | Light DOM | Shadow DOM |
| --- | --- | --- |
| Page CSS reaches in | yes | no (unless `::part` / `::slotted`) |
| Your styles leak out | yes | no |
| `document.querySelector` finds children | yes | no |
| Existing children / slots | easy | use `<slot>` |
| Event `target` retargeting | no | yes. Listen on nodes inside `root`, not the host |

`JodsElement` encapsulates the **lifecycle** only, not state, not styles. A module-level `const counter = store(...)` is shared by every instance. For per-instance state:

```js
class XCounter extends JodsElement {
  state = store({ count: 0 }); // one store per element
  render() {
    this.root.textContent = String(this.state.count);
  }
}
```

### What to avoid (and why)

- **Inline `CSSStyleSheet.replaceSync` template strings in JS/TS files.** Any JS edit invalidates CSS caching because styles live in the JS chunk. You also skip standard CSS minification and editor/lint tooling, and the syntax is awkward to maintain. Prefer a separately cacheable real `.css` file via Vite `?url` + `<link rel="stylesheet">` (Shadow DOM) or a standard CSS import in Light DOM.
- **CSS-in-JS styling runtimes.** Out of scope for jods. `jods/element` stays thin and standards-first with **0 B** styling runtime.

## Reference {#reference}

Lifecycle details, multi-store notes, recipes, and escape hatches.

### Lifecycle

```
first connect:  build(root) → onconnect → subscribe → render (sync)
store change:   schedule → render (one microtask)
disconnect:     unsubscribe → ondisconnect → abort this.signal
reconnect:      onconnect → subscribe → render (sync)   // build skipped
```

### Several stores {#several-stores}

```js
import { JodsElement } from "jods/element";
import { counter, todos } from "./stores";

class Summary extends JodsElement {
  render() {
    this.textContent = `${counter.count} / ${todos.left}`;
  }
}
```

`render()` auto-tracks every jods store it reads. Each store tracks fine-grained
dependencies from that paint (and later renders), so unread keys do not
repaint. A change in a read key on either store schedules one re-render.

Explicit `store` / `stores` remain supported:

```js
import { JodsElement } from "jods/element";
import { counter, todos } from "./stores";

class Summary extends JodsElement {
  stores = [counter, todos];
  render() {
    this.textContent = `${counter.count} / ${todos.left}`;
  }
}
```

Use explicit declarations for custom `subscribe()` stores, or when a store should
repaint even if a given `render()` does not read it.

:::note ⚠️ Auto-tracking caveats

- Calling `json(store)` or `getState()` inside `render()` does not auto-subscribe on undeclared stores. Declare `store` or `stores` when you need whole-store subscription.
- If `render()` throws before any store read, the element has not subscribed yet and will not recover automatically on later store writes until you call `update()` or an observed attribute changes.
- A read-modify-write inside `render()` (such as `telemetry.renders += 1`) reads the key and subscribes the element to its own write, so keep writes in event handlers or local counters.
- `update()` and observed attributes during the connect paint do not schedule another paint. A jods store write during the first connect paint also does not repaint (the display can stay behind that store). Prefer writing from event handlers. A custom store that notifies during `subscribe()` and is written during the first connect paint follows up so the display matches. A reconnect or later paint that writes a store it reads follows up once. The spin cap of 8 still stops a later `render()` that keeps calling `update()`.

:::

### Idiomatic `jods/h` list row {#reference-jodsh-list}

Short, scannable `jods/h` + `reconcileList` shape (the full TodoList lives under [Lists and inputs](#lists-and-inputs)):

```js
reconcileList(
  this.ul,
  todos.items,
  (item) => item.id,
  (item, _index, node) => {
    const li =
      node ??
      h(
        "li",
        null,
        h("input", {
          type: "checkbox",
          onchange: () => {
            item.done = !item.done;
          },
        }),
        h("span")
      );
    li.querySelector("span").textContent = item.text;
    li.querySelector("input").checked = item.done;
    return li;
  }
);
```

### Recipes

These stay in your component, not in `jods/element`.

#### `requestAnimationFrame` scheduling

Microtask batching is the default. Prefer rAF when you want to align with paint (e.g. scroll-linked UI).
`update()` is the supported override point; the fields below are implementation details of `JodsElement`
and may change. Prefer copying this recipe carefully, or open an issue if you need a public scheduler hook.
An overridden `update()` must call `this._paint()` (not `this.render()`) so conditional reads in `render()` are re-tracked:

```js
// in a subclass: replace update's microtask with rAF
update() {
  if (this._queued || !this._subs) return;
  this._queued = true;
  requestAnimationFrame(() => {
    if (!this._queued) return;
    this._queued = false;
    if (this._subs) this._paint();
  });
}
```

#### `AbortSignal` cleanup

`this.signal` is a connect-scoped `AbortSignal`. `JodsElement` creates the controller lazily on the first read while the element is connected, aborts it on disconnect, right after `ondisconnect()`, and returns a fresh signal after reconnect. Pass it to `addEventListener`, `fetch`, `scheduler.postTask`, or `signal.addEventListener("abort", cleanup)`.

```js
onconnect() {
  const { signal } = this;
  window.addEventListener("resize", () => this.update(), { signal });
  fetch("/api", { signal });
}
```

Read `this.signal` in `onconnect()` or an event handler. A read before connect, inside `build()`, or after disconnect returns an already-aborted signal and logs a development warning (stripped from production builds). A `static props` key named `signal` replaces it, but TypeScript no longer lets a subclass declare a member with that name. Assigning `this.signal = ...` yourself throws, because it is read-only. Keep each `JodsElement` class in its own file.

#### `adoptedStyleSheets`

Prefer a real `.css` file (Vite `?inline`) over inline template strings. Full guidance: [Styling](#styling).

```js
// x-counter.js
import { JodsElement } from "jods/element";
import styles from "./counter.css?inline";

const sheet = new CSSStyleSheet();
sheet.replaceSync(styles);

class XCounter extends JodsElement {
  static shadow = true;
  build(root) {
    root.adoptedStyleSheets = [sheet];
    // ...
  }
}
XCounter.define("x-counter");
```

#### `ElementInternals` (form-associated)

```js
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XScore extends JodsElement {
  static formAssociated = true;
  build() {
    this.internals = this.attachInternals();
  }
  render() {
    this.internals.setFormValue(String(counter.count));
  }
}
```

#### Props via getters / setters

Prefer `static props` for the common case. Use manual accessors when you need custom coercion or attribute reflection.

`attributeChangedCallback` already calls `update()`. Mirror attributes with setters:

```js
class XLabel extends JodsElement {
  static observedAttributes = ["caption"];
  get caption() {
    return this.getAttribute("caption") || "";
  }
  set caption(v) {
    this.setAttribute("caption", v); // → attributeChangedCallback → update()
  }
  render() {
    this.textContent = this.caption;
  }
}
```

For non-attribute props, call `this.update()` from the setter yourself.

#### Declarative Shadow DOM (DSD)

If the host already has a `shadowRoot` (from SSR / `<template shadowrootmode="open">`), `JodsElement` reuses it and does not call `attachShadow` again. Put markup in that template. `build(root)` still runs once to wire listeners and cache nodes.

Set `static shadow = true` when you intend to render into that shadow root. In development (`process.env.NODE_ENV !== "production"`), if `connectedCallback` finds an open `shadowRoot` and `static shadow` is unset, `jods/element` warns that `render()` is targeting Light DOM while the Declarative Shadow DOM root hides it. Production builds strip the warning (**0 B**).

#### Static-first hydrate {#static-hydrate}

Opt in with `static hydrate = true` (default `false`) so the browser can show existing Light DOM or open Declarative Shadow DOM before `jods/element` commits `html`. Environment- and renderer-agnostic: the same flag works with static HTML or any server, SSG, or edge renderer.

On the first connect, when the render root already has a `firstElementChild` before `build()` runs, no `html` template has been committed yet, and connect is not dirty, `render()` still runs so auto-tracking records store reads, but the returned `html` result is not committed. Whitespace-only empty shells still render immediately, even if `build()` appends a child. Parser and `innerHTML` attributes do not dirty hydrate. Pre-connect prop writes, programmatic `setAttribute()`, `onconnect()` attribute, prop, or store updates, and any reconnect commit fresh DOM. Listener-only `onconnect()` keeps the static tree. The first later paint (`store` mutation, prop or attribute change, or `this.update()`) commits `html` once, then later updates patch in place. Without `static hydrate = true`, connect still replaces static markup immediately.

Light DOM:

```html
<counter-el><b>0</b></counter-el>
```

```js
class CounterEl extends JodsElement {
  static hydrate = true;
  render() {
    return html`<b>${counter.count}</b>`;
  }
}
CounterEl.define("counter-el");
```

Open Declarative Shadow DOM (pair with `static shadow = true`):

```html
<counter-el>
  <template shadowrootmode="open"><b>0</b></template>
</counter-el>
```

```js
class CounterEl extends JodsElement {
  static shadow = true;
  static hydrate = true;
  render() {
    return html`<b>${counter.count}</b>`;
  }
}
CounterEl.define("counter-el");
```

Caveats:

- Delegated listeners on the host keep working across the first commit. Listeners attached directly to static child nodes are lost when that first commit replaces those nodes.
- Values typed into form fields before upgrade are not copied into the first `html` commit. Read live input state in `render()`, or delay the first commit until after you capture those values.
- Hydrate skips the first commit only on the initial connect. A reconnect always commits current state.
- Listener-only `onconnect()` keeps static SSR DOM. Store writes, prop writes, or `setAttribute()` inside `onconnect()` commit fresh DOM.

### Lit interop

```js
import { LitElement, html } from "lit";

class LitCounter extends LitElement {
  connectedCallback() {
    super.connectedCallback();
    this.stop = counter.subscribe(() => this.requestUpdate());
  }
  disconnectedCallback() {
    this.stop?.();
    super.disconnectedCallback();
  }
  render() {
    return html`<button @click=${() => counter.count++}>${counter.count}</button>`;
  }
}
```

### Still your job

- Read the **live** store in `render()` (`counter.count`), not the snapshot args from `subscribe`. Reading a snapshot (or reading no keys) tracks nothing, so you re-render on every change until a paint records fine-grained deps.
- Dependencies are **re-tracked on every notification** (and on each `JodsElement` paint). Keys you start reading after a condition flips later are tracked on that run, and keys you stop reading no longer notify that subscriber.
- Patch nodes in `render()`, return `html\`...\``, or return a `Node` / `Node[]` from `h(...)`. Do not reassign `innerHTML` (loses focus / input state). Prefer keyed list updates over wiping children. Returning `undefined` keeps an imperative paint. Returning `null` / `false` clears `this.root`. Returning `Node` / `Node[]` replaces `build(root)` style nodes; use `adoptedStyleSheets` or return the style node in the array.
- Put user text in `textContent`, never as HTML.
- In shadow DOM, listen on nodes inside `root`, not on the host (`event.target` is retargeted).
- Call `this.update()` from custom property setters. `static props` setters and observed attributes already do this.

A `render()` that throws is caught and logged with `console.error`. Fix the bug. If it threw before any store read, call `update()` (or change an observed attribute) so the element can subscribe and paint again. Connect-paint timing edge cases live under [Auto-tracking caveats](#several-stores).

### Plain `HTMLElement` {#1-plain-htmlelement}

Minimal recipe (~15 lines). You own the build guard and batching. **0 B** from `jods/element`.

```js
class XCounter extends HTMLElement {
  connectedCallback() {
    if (!this.built) {
      this.built = true;
      this.innerHTML = `<button id="dec">-</button><b></b><button id="inc">+</button>`;
      this.querySelector("#inc").onclick = () => counter.count++;
      this.querySelector("#dec").onclick = () => counter.count--;
    }
    this.stop = counter.subscribe(() => this.render());
  }
  disconnectedCallback() {
    this.stop?.();
  }
  render() {
    this.querySelector("b").textContent = counter.count;
  }
}
customElements.define("x-counter", XCounter);
```

`subscribe()` calls back immediately, so the first render is sync. Batching (coalescing several mutations into one render) is something you'd add yourself with `queueMicrotask`.

## Test a component {#testing}

Tests can run in Node, without a browser. `linkedom` and `jsdom` both work. Set three globals before you import the component:

```js
// counter.test.js, run with: node --test
import { parseHTML } from "linkedom";
import assert from "node:assert/strict";
import { test } from "node:test";

const { document, HTMLElement, customElements } = parseHTML(
  "<html><body></body></html>"
);
Object.assign(globalThis, { document, HTMLElement, customElements });
await import("./my-counter.js"); // after the globals exist

test("the counter counts", async () => {
  const el = document.createElement("my-counter");
  document.body.append(el);
  el.querySelector("button").click();
  await Promise.resolve(); // renders are batched into the next microtask
  assert.equal(el.textContent.trim(), "1");
});
```

Use a real browser for focus, layout and animation. `linkedom` does not have them.

## See also

- [Styling](#styling): Light DOM apps, Shadow DOM widgets, Vite `?inline` / `?url`
- [Framework Integrations](https://jods.run/guides/framework-integrations.md): React, Preact, Remix
- [Fine-Grained Reactivity](https://jods.run/fine-grained-reactivity.md): what `subscribe` tracks
- [Batch Updates](https://jods.run/batch.md): `batch(store, fn)` from `jods/batch`
- [Comparison](https://jods.run/comparison.md)

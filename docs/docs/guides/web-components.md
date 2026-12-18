---
title: Using jods with Web Components
description: Plain custom elements with a jods store — zero helper, JodsElement, or shadow
---

# Using jods with Web Components

A jods store is a plain object you mutate (`counter.count++`). A custom element is a plain class. Connect them with `subscribe` — no hooks, no compiler.

One shared store for the examples below:

```js
import { store } from "jods";
const counter = store({ count: 0 });
```

## 1. Plain `HTMLElement`

Minimal recipe (~15 lines). You own the build guard and batching.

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

## 2. `JodsElement`

Same counter. `build(root)` runs **once** per instance; listeners live on the buttons; cache the `<b>`.

```js
import { JodsElement, define } from "jods/element";

class XCounter extends JodsElement {
  store = counter;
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
define("x-counter", XCounter);
```

What the base class does for you:

- **build-once** — `build(root)` on first connect only (moves / reconnects skip it)
- **subscribe / unsubscribe** — wired in `connectedCallback` / `disconnectedCallback`
- **batching** — several sync mutations (and `count++`) coalesce into one microtask render

Use `onconnect` / `ondisconnect` for outside resources (window listeners, timers) — not for DOM setup.

## 3. `JodsElement` + shadow

Only one line changes: `static shadow = true`. Scoped styles stay inside.

```js
class XCounter extends JodsElement {
  static shadow = true;
  store = counter;
  build(root) {
    root.innerHTML = `<style>b{font:600 1.2rem system-ui}</style>`;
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
```

`true` means `{ mode: "open" }`. Pass a full `ShadowRootInit` for closed mode. An existing `shadowRoot` (declarative shadow DOM) is reused.

## When to use which

| Choice | Use when |
| --- | --- |
| Plain `HTMLElement` | You want zero dependency on `jods/element` |
| `JodsElement` | You want build-once + subscribe + batching for free |
| `+ static shadow` | You want style / DOM encapsulation |
| Already on Lit | Call `store.subscribe(() => this.requestUpdate())` — skip `JodsElement` |

## What gets encapsulated

| | Light DOM | Shadow DOM |
| --- | --- | --- |
| Page CSS reaches in | yes | no (unless `::part` / `::slotted`) |
| Your styles leak out | yes | no |
| `document.querySelector` finds children | yes | no |
| Existing children / slots | easy | use `<slot>` |
| Event `target` retargeting | no | yes — listen on nodes inside `root`, not the host |

`JodsElement` encapsulates the **lifecycle** only — not state, not styles. A module-level `const counter = store(...)` is shared by every instance. For per-instance state:

```js
class XCounter extends JodsElement {
  store = store({ count: 0 }); // one store per element
  // ...
}
```

## Lifecycle

```
first connect:  build(root) → onconnect → subscribe → render (sync)
store change:   schedule → render (one microtask)
disconnect:     unsubscribe → ondisconnect
reconnect:      onconnect → subscribe → render (sync)   // build skipped
```

## Several stores

```js
class Summary extends JodsElement {
  stores = [counter, todos];
  render() {
    this.textContent = `${counter.count} / ${todos.left}`;
  }
}
```

Connect paints once across all bound stores. Each store tracks fine-grained
dependencies from that paint (and later renders), so unread keys do not
repaint. A change in a read key on either store schedules one re-render.

## Lists and inputs

Keyed list: reuse `<li>` nodes by id so an `<input>` inside a row keeps focus. Put user text in `textContent`. Write the draft input only when the value changed.

```js
const todos = store({
  items: [{ id: 1, text: "Try jods", done: false }],
  draft: "",
  nextId: 2,
});

class TodoList extends JodsElement {
  store = todos;
  rows = new Map(); // id → <li>
  build(root) {
    this.form = document.createElement("form");
    this.input = document.createElement("input");
    this.ul = document.createElement("ul");
    this.form.append(this.input);
    this.form.onsubmit = (e) => {
      e.preventDefault();
      if (!todos.draft.trim()) return;
      todos.batch(() => {
        todos.items.push({
          id: todos.nextId++,
          text: todos.draft,
          done: false,
        });
        todos.draft = "";
      });
    };
    this.input.oninput = () => (todos.draft = this.input.value);
    this.ul.onclick = (e) => {
      const li = e.target.closest("li");
      if (!li) return;
      const t = todos.items.find((i) => i.id === +li.dataset.id);
      if (t) t.done = !t.done;
    };
    root.append(this.form, this.ul);
  }
  render() {
    if (this.input.value !== todos.draft) this.input.value = todos.draft;
    const seen = new Set();
    for (const t of todos.items) {
      seen.add(t.id);
      let li = this.rows.get(t.id);
      if (!li) {
        li = document.createElement("li");
        li.dataset.id = t.id;
        this.rows.set(t.id, li);
        this.ul.append(li);
      }
      if (li.firstChild?.nodeValue !== t.text) li.textContent = t.text;
      li.classList.toggle("done", t.done);
    }
    for (const [id, li] of this.rows) {
      if (!seen.has(id)) {
        li.remove();
        this.rows.delete(id);
      }
    }
  }
}
```

## Recipes

These stay in your component — not in `jods/element`.

### `requestAnimationFrame` scheduling

Microtask batching is the default. Prefer rAF when you want to align with paint (e.g. scroll-linked UI).
`update()` is the supported override point; the fields below are implementation details of `JodsElement`
and may change — prefer copying this recipe carefully or opening an issue if you need a public scheduler hook.
An overridden `update()` must call `this._paint()` (not `this.render()`) so conditional reads in `render()` are re-tracked:

```js
// in a subclass — replace update's microtask with rAF
update() {
  // `_subs.k` is set during the connect paint. `_subs` is already assigned
  // then, so the `_queued || !_subs` check alone would schedule another paint.
  if (this._queued || !this._subs || (this._subs as any).k) return;
  this._queued = true;
  requestAnimationFrame(() => {
    if (!this._queued) return;
    this._queued = false;
    this._paint();
  });
}
```

### `AbortSignal` cleanup

```js
onconnect() {
  this.ac = new AbortController();
  window.addEventListener("resize", () => this.update(), {
    signal: this.ac.signal,
  });
  fetch("/api", { signal: this.ac.signal });
}
ondisconnect() {
  this.ac.abort();
}
```

### `adoptedStyleSheets`

```js
const sheet = new CSSStyleSheet();
sheet.replaceSync(`b { font-weight: 600 }`);

class XCounter extends JodsElement {
  static shadow = true;
  build(root) {
    root.adoptedStyleSheets = [sheet];
    // ...
  }
}
```

### `ElementInternals` (form-associated)

```js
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

### Props via getters / setters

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

### Declarative Shadow DOM (DSD)

If the host already has a `shadowRoot` (from SSR / `<template shadowrootmode="open">`), `JodsElement` reuses it — it does not call `attachShadow` again. Put markup in that template; `build(root)` still runs once to wire listeners and cache nodes.

## Lit interop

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

## Still your job

- Read the **live** store in `render()` (`counter.count`), not the snapshot args from `subscribe`. Reading a snapshot (or reading no keys) tracks nothing, so you re-render on every change until a paint records fine-grained deps.
- Dependencies are **re-tracked on every notification** (and on each `JodsElement` paint). Conditional branches that start reading a key later will receive updates for that key.
- Patch nodes in `render()` — don't reassign `innerHTML` (loses focus / input state). Prefer keyed list updates over wiping children.
- Put user text in `textContent`, never as HTML.
- In shadow DOM, listen on nodes inside `root`, not on the host (`event.target` is retargeted).
- Call `this.update()` from custom property setters; observed attributes are already wired.
- A `render()` that throws is caught (`console.error`); fix the bug — the element keeps working. `update()` and observed attributes during the connect paint do not schedule another paint. A jods store write during the first connect paint does not repaint, so the display can stay behind that store. A custom store that notifies during `subscribe()` and is written during the first connect paint follows up, so the display matches. A reconnect or later paint that writes a store it reads follows up once. Prefer writing from event handlers. The spin cap (8) still stops a later `render()` that keeps calling `update()`.

## See also

- [Framework Integrations](./framework-integrations) — React, Preact, Remix
- [Fine-Grained Reactivity](../fine-grained-reactivity) — what `subscribe` tracks
- [Batch Updates](../batch) — `store.batch()`
- [Comparison](../comparison)

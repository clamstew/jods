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

A change in either store schedules one re-render per microtask.

## Lists and inputs

Compact todo: rebuild the list with `replaceChildren`, put user text in `textContent`, write the input only when the value changed, one listener on the `<ul>`.

```js
const todos = store({
  items: [{ text: "Try jods", done: false }],
  draft: "",
});

class TodoList extends JodsElement {
  store = todos;
  build(root) {
    this.form = document.createElement("form");
    this.input = document.createElement("input");
    this.ul = document.createElement("ul");
    this.form.append(this.input);
    this.form.onsubmit = (e) => {
      e.preventDefault();
      if (!todos.draft.trim()) return;
      todos.batch(() => {
        todos.items.push({ text: todos.draft, done: false });
        todos.draft = "";
      });
    };
    this.input.oninput = () => (todos.draft = this.input.value);
    this.ul.onclick = (e) => {
      const li = e.target.closest("li");
      if (li) todos.items[+li.dataset.i].done = !todos.items[+li.dataset.i].done;
    };
    root.append(this.form, this.ul);
  }
  render() {
    if (this.input.value !== todos.draft) this.input.value = todos.draft;
    this.ul.replaceChildren(
      ...todos.items.map((t, i) => {
        const li = document.createElement("li");
        li.dataset.i = i;
        li.textContent = t.text;
        li.classList.toggle("done", t.done);
        return li;
      })
    );
  }
}
```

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

- Read the **live** store in `render()` (`counter.count`), not the snapshot args from `subscribe`. Reading the snapshot tracks nothing, so you re-render on every change.
- Dependencies are recorded on the **first** subscribe call. Keys you only start reading after a condition flips later are not tracked.
- Patch nodes in `render()` — don't reassign `innerHTML` (loses focus / input state).
- Put user text in `textContent`, never as HTML.
- In shadow DOM, listen on nodes inside `root`, not on the host (`event.target` is retargeted).

## See also

- [Framework Integrations](./framework-integrations) — React, Preact, Remix
- [Fine-Grained Reactivity](../fine-grained-reactivity) — what `subscribe` tracks
- [Batch Updates](../batch) — `store.batch()`
- [Comparison](../comparison)

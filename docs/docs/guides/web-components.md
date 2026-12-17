---
title: Using jods with Web Components
description: Plain custom elements with jods stores — zero helper, or the optional jods/element base class
---

# Using jods with Web Components

jods is plain object mutation. A web component is a plain class. Connect them with `store.subscribe()`, and mutate the store directly from events. No hooks, no template compiler.

## The idea

1. Build the DOM once when the element connects.
2. Subscribe to the store; `subscribe()` calls back immediately, so the first render is synchronous.
3. Coalesce later updates into one microtask so several sync mutations (or `count++`) render once.
4. Unsubscribe on disconnect. Guard one-time setup — moving a node disconnects and reconnects it.

## Counter (zero helper)

```js
import { store, computed } from "jods";

const counter = store({ count: 0 });
counter.double = computed(() => counter.count * 2);

class XCounter extends HTMLElement {
  connectedCallback() {
    if (!this.built) {
      this.built = true;
      this.innerHTML = `
        <button data-dec>-</button> <b></b> <button data-inc>+</button>
        <small></small>`;
      this.onclick = (e) => {
        if ("inc" in e.target.dataset) counter.count++;
        if ("dec" in e.target.dataset) counter.count--;
      };
    }
    // subscribe() calls back right away, so the first render is synchronous
    let first = true;
    this.stop = counter.subscribe(() =>
      first ? this.render() : this.schedule()
    );
    first = false;
  }

  disconnectedCallback() {
    this.stop?.();
    this.stop = null;
    this.queued = false;
  }

  schedule() {
    if (this.queued) return;
    this.queued = true;
    queueMicrotask(() => {
      if (!this.queued) return; // disconnected meanwhile
      this.queued = false;
      this.render();
    });
  }

  render() {
    this.querySelector("b").textContent = counter.count;
    this.querySelector("small").textContent = `double: ${counter.double}`;
  }
}

customElements.define("x-counter", XCounter);
```

The lifecycle boilerplate is about 15 lines and identical in every component. Everything else is plain class code.

## Todo list

Lists, inputs, delegated events on the host, and `store.batch()`:

```js
import { store, computed } from "jods";

const todos = store({
  items: [{ text: "Try jods", done: false }],
  draft: "",
});
todos.left = computed(() => todos.items.filter((t) => !t.done).length);

class TodoList extends HTMLElement {
  connectedCallback() {
    if (!this.built) {
      this.built = true;
      this.innerHTML = `<form><input name="draft"></form><ul></ul><p></p>`;
      this.oninput = (e) => (todos.draft = e.target.value);
      this.onsubmit = (e) => {
        e.preventDefault();
        if (!todos.draft.trim()) return;
        todos.batch(() => {
          todos.items.push({ text: todos.draft, done: false });
          todos.draft = "";
        });
      };
      this.onclick = (e) => {
        const li = e.target.closest("li");
        if (li) {
          const t = todos.items[li.dataset.i];
          t.done = !t.done;
        }
      };
    }
    let first = true;
    this.stop = todos.subscribe(() =>
      first ? this.render() : this.schedule()
    );
    first = false;
  }

  disconnectedCallback() {
    this.stop?.();
    this.stop = null;
    this.queued = false;
  }

  schedule() {
    if (this.queued) return;
    this.queued = true;
    queueMicrotask(() => {
      if (!this.queued) return;
      this.queued = false;
      this.render();
    });
  }

  render() {
    const input = this.querySelector("input");
    // Only write when the value differs — keeps focus and caret
    if (input.value !== todos.draft) input.value = todos.draft;
    this.querySelector("ul").replaceChildren(
      ...todos.items.map((t, i) => {
        const li = document.createElement("li");
        li.dataset.i = i;
        li.textContent = t.text; // textContent — user text is never parsed as HTML
        li.classList.toggle("done", t.done);
        return li;
      })
    );
    this.querySelector("p").textContent = `${todos.left} left`;
  }
}

customElements.define("todo-list", TodoList);
```

## Gotchas

- **Read the live store in `render()`.** In `store.subscribe((state) => ...)`, `state` is a snapshot. Reading it does not track dependencies, so the callback runs on every change. Read `s.count` (the live store) inside `render()`, and the element only re-renders when something it read changes.
- **Don't replace `innerHTML` on every render** if the component has inputs. Patch the nodes that changed.
- **Put listeners on the host** (delegation) so re-rendering children does not drop them.
- **Always unsubscribe** in `disconnectedCallback`. Guard one-time DOM setup with `this.built`, because moving a node reconnects it.
- **`subscribe()` calls back immediately**, so the initial render happens on connect.
- On current jods, `s.count++` notifies subscribers twice (`++s.count` and `s.count += 1` notify once). Microtask coalescing makes that a single render.

## Several elements, one store

Shared state needs nothing extra — subscribe each element to the same store:

```js
class Summary extends HTMLElement {
  connectedCallback() {
    this.stop = counter.subscribe(() => {
      this.textContent = String(counter.count);
    });
  }
  disconnectedCallback() {
    this.stop?.();
  }
}
```

## Computed values

`computed()` works the same way. Read `counter.double` (or `todos.left`) in `render()`; the element re-renders when the underlying inputs change.

## Optional: `jods/element`

If you prefer the boilerplate in a base class, import `JodsElement` from the separate `jods/element` entry (tree-shaken; does not grow `{ store }`):

```js
import { store } from "jods";
import { JodsElement, define } from "jods/element";

const counter = store({ count: 0 });

class XCounter extends JodsElement {
  store = counter;

  onconnect() {
    if (this.built) return;
    this.built = true;
    this.innerHTML =
      '<button data-dec>-</button> <b></b> <button data-inc>+</button>';
    this.onclick = (e) => {
      if ("inc" in e.target.dataset) counter.count++;
      if ("dec" in e.target.dataset) counter.count--;
    };
  }

  render() {
    this.querySelector("b").textContent = counter.count;
  }
}

define("x-counter", XCounter);
```

Prefer `onconnect` / `ondisconnect` over overriding `connectedCallback` so you never need `super`. For several stores:

```js
class Summary extends JodsElement {
  stores = [counter, todos];
  render() {
    this.textContent = `${counter.count} / ${todos.left}`;
  }
}
```

## Shadow DOM vs light DOM

Both work. The examples use **light DOM** by default — page CSS applies, and the component can reuse server-rendered children. Shadow DOM is unchanged if a component wants encapsulation; call `this.attachShadow({ mode: "open" })` in `onconnect` and query inside the shadow root in `render()`.

## Using Lit (or another WC library)

A Lit element can call `store.subscribe()` and `this.requestUpdate()` the same way:

```js
import { LitElement, html } from "lit";
import { store } from "jods";

const counter = store({ count: 0 });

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
    return html`
      <button @click=${() => counter.count++}>${counter.count}</button>
    `;
  }
}
```

## See also

- [Framework Integrations](./framework-integrations) — React, Preact, Remix
- [Fine-Grained Reactivity](../fine-grained-reactivity) — what `subscribe` tracks
- [Batch Updates](../batch) — `store.batch()`
- [Comparison](../comparison) — where web components fit in the ecosystem

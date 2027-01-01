---
title: Web Components reference
description: Rules, details and edge cases of jods/element, jods/html and jods/h
---

# Web Components reference

The details. New here? Start with [Build Web Components](./web-components).

## Shared idioms {#shared-idioms}

These hold for every component:

- **Own files.** Keep each `JodsElement` class in its own file.
- **Define order.** Prefer `MyEl.define("x-tag")` after the class body (zero ordering footgun). `define("x-tag", MyEl)` also works. If you register inside the class body, place `static { this.define("x-tag"); }` **below** `static props` and `static shadow`. Reversing that order breaks reactive props (and can skip shadow for DOM nodes already in the document). In development (`process.env.NODE_ENV !== "production"`), `jods/element` logs a warning. `MyEl.define(tag)` and `static { this.define(tag); }` return the subclass constructor and no-op when the tag is already registered.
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
  () => todos.items.filter(item => !item.done).length
);
```

## `jods/html` {#html}

The default choice: HTML in a template. See [When to use which](./web-components#when-to-use-which) for sizes.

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
| `` html`<p>${v}</p>` `` | Text / child. Strings, numbers, `Node`, nested `html` results, nested arrays. Skips `null` / `undefined` / `false` / `true`, but shows `0`. |
| `` attr=${v} `` / `` attr="${v}" `` | Whole-value attribute. `null` / `undefined` / `false` remove it; `true` sets `""`. An `aria-` attribute writes `true` and `false` as `"true"` and `"false"`; `null` / `undefined` still remove it. |
| `` class="card ${active ? "on" : ""}" `` | Partial / multi-hole attribute. Static segments + stringified values; `null` / `undefined` / `false` become `""`. Also `style="width:${w}%"` and `href="/items/${id}/${slug}"`. |
| `` ?disabled=${cond} `` | Boolean attribute. Truthy sets `""`; falsy removes. |
| `` .value=${v} `` / `` .checked=${v} `` | DOM property, applied after children (`<select .value=${v}>`). `.value=` sets the field on each render. While an input has focus and `.value=` is a number, jods keeps the typed text when that text is still the same number, so `1.` stays while the store is `1`. A value that is not a number still sets the field. An empty field, including a lone `-` that the browser stores as empty, stays when the store is `NaN`, or when the store is `0` and the previous store value was a number. A different store value replaces the field, even while it has focus. Blur itself writes nothing. The next render after the field loses focus shows the store value. Reverts rejected user edits on re-render while preserving focus, and keeps the caret behind the same letter when the text changes. A caret at the end stays at the end. Attribute forms (`value=${v}`) leave user edits alone. |
| `` @click=${fn} `` | Event listener. A new function on each `render()` costs nothing: the listener stays, and calls the new one. `null`, `undefined` or `false` removes it. On a `<form>` without `action` or `method`, `@submit` also stops the page reload; write `action=""` to keep it. |

Child arrays reconcile **by position** unless the row template has a `key`. Put `key=${id}` on the row's first element and the row keeps its DOM nodes across reorder, insert, and delete:

```js
html`<ul>
  ${todos.items.map(item => html`<li key=${item.id}>${item.text}</li>`)}
</ul>`;
```

`key` is identity only and is never written to the DOM. Keys should be unique within one child hole. With duplicates every row still renders, but typed text can end up in the wrong one. The key must be one value: write `` key=${`${a}-${b}`} ``, not `key="${a}-${b}"`, which stays a normal attribute.

From 5.0 on, a `key` also works on an element further inside: with a new key, jods makes that element again, so typed text and its own state are gone. Before 5.0, it is a normal attribute there.

### `jods/html` caveats {#jodshtml-caveats}

- **Call-site identity.** Parsing is cached on the `TemplateStringsArray` object. Keep the template at one call site. See [Shared idioms](#shared-idioms).
- **Unkeyed lists.** Child arrays without `key` move content by index. Add `key=${id}` when rows must keep identity across reorder.
- **Moved rows.** The row that has the focus keeps it, with its caret: it stays in the page, and the others move around it. As few rows as possible move. In browsers without `moveBefore()`, such as Safari, components in the rows that move disconnect and connect again, and an `<iframe>` loads again. If a list changes its order by itself and the page scrolls along with a row, give the element that scrolls `overflow-anchor: none`.
- **Rendering inside a render.** If a component's code calls `render()` on a container that is being rendered, that call runs when the current one is done. With several such calls, only the last one counts.
- **Input methods.** If `.value` changes while someone is composing a word (Japanese, Chinese), the browser ends that word.
- **Caret in `type="email"`.** When `.value` changes, the caret goes to the end, because browsers do not tell where it is in such a field.
- **Raw-text elements.** Holes between the tags of `<textarea>`, `<style>`, `<title>`, and `<script>` show nothing. Write `value=${…}` on a `<textarea>` (before 5.0, `.defaultValue=`), and `.textContent=${…}` on the others.
- **`<template>` content.** Holes inside a nested `<template>` element are not walked.
- **Comment markers.** From 5.0 on, `jods/html` leaves none in the page. `jods/html/hydrate` strips SSR markers on the first walk and then leaves none either.
- **Browser-only.** `render` needs `document`.
- **Trusted Types.** Mounting assigns `innerHTML` on a `<template>`. A Trusted Types CSP must allow that assignment (or a policy that can produce the markup).
- **Cleared containers.** If something else calls `container.replaceChildren()` or sets `innerHTML = ""`, the next `render` with the same template remounts instead of updating detached nodes.

## `jods/h` {#h}

Smaller than `jods/html`, and more work to write: you make the elements in `build()` and change them in `render()`. See [When to use which](./web-components#when-to-use-which) for sizes. Keep classes in their own files ([Shared idioms](#shared-idioms)).

```js
// counter-card.ts
import { h } from "jods/h";
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XCounter extends JodsElement {
  declare b: HTMLElement;

  // Runs once, so the buttons keep their focus.
  build(root: HTMLElement | ShadowRoot) {
    this.b = h("b");
    root.append(
      h("button", { onclick: () => counter.count-- }, "-"),
      " ",
      this.b,
      " ",
      h("button", { onclick: () => counter.count++ }, "+")
    );
  }

  render() {
    this.b.textContent = String(counter.count);
  }
}
XCounter.define("x-counter");
```

`JodsElement.render()` may return a `Node` or `Node[]`. The element mounts that value into `this.root` with `replaceChildren(...)`. `null` / `false` clear children. Returning `undefined` (the default for an imperative `render()`) leaves the DOM as `render()` mutated it. Returning a fresh `h(...)` tree remounts those nodes, so keep focused `<input>` / `<textarea>` / `<select>` in `build(root)` and patch them in `render()`, or use `jods/html`. Returning `Node` / `Node[]` also replaces style nodes that `build(root)` appended. Use `adoptedStyleSheets`, or return the style node in the array.

`h(tag, props?, ...children)`:

- Pass `null` for `props` when you only have children: `h("div", null, "hi")`.
- `on*` keys with a function value call `addEventListener(name.slice(2), fn)` (`onclick` → `"click"`). Use lowercase event names (`onclick`, not `onClick`).
- Keys starting with `"."` set a DOM property **after** children are appended, so `h("select", { ".value": "b" }, optionA, optionB)` works.
- Other keys are HTML attributes: `null` / `undefined` / `false` remove the attribute; `true` sets `""`; otherwise `String(value)`. An `aria-` key writes `true` and `false` as `"true"` and `"false"`; `null` / `undefined` still remove it. `style` is a string attribute (`style: "color:red"`), not a style object.
- Children: `null` / `undefined` / `false` / `true` are skipped (so `cond && h(...)` renders nothing). Arrays flatten at any depth. `Node`s append as-is. Other primitives become text nodes.

`jods/h` creates **HTML elements only**. For SVG, use `jods/html` or `document.createElementNS`. Do not pass untrusted strings to `onclick` or `.innerHTML`. Put user text in children / `textContent`.

## Plain `jods/element` {#element}

Same counter with raw DOM and no markup helper. `build(root)` runs **once** per instance; listeners live on the buttons; cache the `<b>`. Registration: [Shared idioms](#shared-idioms).

```js
// counter-card.ts
import { JodsElement } from "jods/element";
import { counter } from "./stores";

class XCounter extends JodsElement {
  build(root: HTMLElement | ShadowRoot) {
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

## `static props` {#static-props}

Declare per-instance props with a plain object of default values. Types come from `typeof` on each default. Primitive keys become reactive instance properties and kebab-case observed attributes. Object, `null`, `undefined`, and function keys stay JS-only. Use this for parent-to-child prop passing.

```js
// badge-card.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";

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

  render({ label, maxItems }) {
    return html`${label} (${maxItems})`;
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
badge.onSelect = id => console.log(id);
```

In TypeScript, `render({ label }: typeof XBadge.props)` is all a component needs for itself. If other code sets its props, as above, add two lines below the class. They give `badge.label` and `this.label` their types, so you need no `declare` fields:

```ts
export class XBadge extends JodsElement {
  static props = {
    label: "",
    maxItems: 10,
    user: null as { name: string } | null,
    onSelect: (_id: number): void => {},
  };
  render({ label, user }: Props) {
    return html`${label}: ${user?.name}`;
  }
}

type Props = typeof XBadge.props;
export interface XBadge extends Props {}
```

The defaults carry the types, so write them out for lists, objects and functions. If you use typescript-eslint, switch off `no-unsafe-declaration-merging` and `no-empty-object-type` in files that do this.

From 4.6 on, there is a shorter way for a class that extends `JodsElement` directly. It needs no lines below the class and no lint exception:

```ts
export class XBadge extends JodsElement<typeof XBadge.props> {
  static props = { label: "", maxItems: 10 };
  render({ label }: XBadge) {
    return html`${label}`;
  }
}
```

In JavaScript with type checking (`// @ts-check`), write it as a comment above the class: `/** @extends {JodsElement<typeof XBadge.props>} */`.

TypeScript says "Base constructor return type 'never'"? Then a prop has the name of a built-in property but another type, such as `hidden: ""`. With `title: 5` there is no message, but `this.title` has the type `never`. Give the prop another name.

In both ways, `document.querySelector("x-badge")` knows the type when you add the tag to `HTMLElementTagNameMap`:

```ts
declare global {
  interface HTMLElementTagNameMap {
    "x-badge": XBadge;
  }
}
```

Coercion for observed primitives:

| Default type | Attribute behavior |
| --- | --- |
| `string` | Observed. Missing attribute keeps the default. |
| `number` | Observed. `null`, `""`, and `NaN` fall back to the default. `"0"`, `"-5"`, and `"3.14"` coerce with `Number`. |
| `boolean` | HTML presence. Present means `true`, including `disabled="false"`. Missing means `false`. |

The attribute of `maxItems` is `max-items`. Written as `maxItems="20"` it works too.

Setting `el.maxItems = 20` or `el.user = next` skips `Object.is` no-ops and calls `update()`. Attributes do not reflect by default. JS writes stay off the DOM.

Boolean default `true` caveat: removing the attribute yields `false`, even if the default was `true`. That is standard HTML presence behavior.

Array and object defaults are shared by reference across instances. `static props` is a shallow primitive bag. Replace arrays and objects. In-place mutation such as `.push()` does not call `update()`.

```js
// Avoid: mutates the shared default and skips update()
this.items.push(x);

// Prefer: immutable replace triggers update()
this.items = [...this.items, x];
```

This is about the default list. A list that comes from a store is different: change it directly with `this.items.push(x)`.

For mutable collections or per-instance reactive state, prefer `store()`:

```js
// list-card.ts
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

class XList extends JodsElement {
  state = store({ items: [] });
  render({ state }) {
    return html`${state.items.join(",")}`;
  }
}
XList.define("x-list");
```

<details>
<summary>Edge cases and rules</summary>

- Pre-upgrade own properties (`el.items = [...]` before `customElements.define()`) are rescued on connect.
- A JS property set before connect wins over the default.
- Initial HTML attributes are read before the first paint. Connect still paints once.
- In development, plain-object and array defaults in `static props` are deep-frozen, and `jods/element` warns once per mutable default. Nested objects and arrays are frozen too. `store()` proxies, callbacks, and class instances (`Date`, `Map`, `Set`, DOM nodes, custom classes) stay untouched. Node and bundlers load `dist/element.dev.js` through the `development` export condition. Production `jods/element` stays stripped.
- A subclass without its own `static props` inherits the parent object. A subclass that declares `static props` replaces it. Spread the parent object to extend: `static props = { ...Parent.props, extra: "" }`.
- If the subclass already defines a getter or setter for a key, `JodsElement` leaves that accessor alone.
- Avoid `HTMLElement` built-in names such as `id`, `title`, and `hidden`.
- Frozen shared defaults in development example:

```js
class XItems extends JodsElement {
  static props = { items: [] };
  render({ items }) {
    return html`${items.join(",")}`;
  }
}
const a = new XItems();
const b = new XItems();
a.items.push("x"); // TypeError in development (frozen shared default)
a.items = [...a.items, "x"]; // reactive replace
```

</details>

## Shadow DOM widgets {#shadow}

Use **Shadow DOM** (`static shadow = true`) when you need zero-clash encapsulation for embeddable or portable widgets. Scoped styles stay inside. Prefer real `.css` files over inline `<style>` strings.

`static styles` takes CSS text, a `CSSStyleSheet` (for example from `import sheet from "./x.css" with { type: "css" }`), or a list: `static styles = [baseStyles, counterStyles]`. Elements with the same text share one stylesheet. `@import` inside the text does not work, which is a rule of the browser. A subclass adds to the styles of its base with `static styles = [Base.styles ?? "", more]`, also if the base has none. In TypeScript, write `static styles: any = …` in the subclass. Do not write `...Base.styles`: that takes a text apart into letters. The browser drops these styles when you move an element into another document, such as an iframe.

`true` means `{ mode: "open" }`. Pass a full `ShadowRootInit` for closed mode. An existing `shadowRoot` (declarative shadow DOM) is reused.

```js
// x-counter.js
import { JodsElement } from "jods/element";
import { counter } from "./stores";
import counterStyles from "./counter.css?inline";

class XCounter extends JodsElement {
  static shadow = true;
  static styles = counterStyles;
  build(root: HTMLElement | ShadowRoot) {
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

### Vite `?url` + `<link rel="stylesheet">`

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

## What gets encapsulated {#what-gets-encapsulated}

| | Light DOM | Shadow DOM |
| --- | --- | --- |
| Page CSS reaches in | yes | no (unless `::part` / `::slotted`) |
| Your styles leak out | yes | no |
| `document.querySelector` finds children | yes | no |
| Existing children / slots | easy | use `<slot>` |
| Event `target` retargeting | no | yes. Listen on nodes inside `root`, or read `event.composedPath()[0]` |

`JodsElement` encapsulates the **lifecycle** only, not state, not styles. A module-level `const counter = store(...)` is shared by every instance. For per-instance state, make a store a class field in its own file:

```js
// x-counter.js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

class XCounter extends JodsElement {
  state = store({ count: 0 }); // one store per element
  render({ state }) {
    return html`${state.count}`;
  }
}
XCounter.define("x-counter");
```

Plain class fields such as `open = false` are not reactive. Put the value in a store with `state = store({ open: false })`. Or call `this.update()` after each change to a plain field. For timers, cached nodes, and other bookkeeping that should not re-render, use `_field` or `#field`. `jods/element` warns about this only in development builds. The warning fires only when `render()` read an own class field on a `JodsElement`, you later assigned a value to that field, and nothing re-rendered. It appears once per class and field. In-place changes do not warn. Examples are `this.items.push(x)` and `this.draft.text = "hi"`. Production builds strip that hint, so it adds 0 B. Example for `XToggle.open` on `<x-toggle>`:

```text
[jods/element] <x-toggle> XToggle.open changed and nothing re-rendered. Own fields are not reactive, and neither are in-place changes to an array or object. This warning only detects assignments to the field itself. Use state = store({ open: ... }) and this.state.open. For bookkeeping, use _open or #open.
```

See [Build Web Components](./web-components#own-fields-not-reactive) and [Hints in development](../api-reference#development-hints).

## Lifecycle

```
first connect:  build(root) → onconnect → subscribe → render (sync)
store change:   schedule → render (one microtask)
disconnect:     unsubscribe → ondisconnect → abort this.signal
reconnect:      onconnect → subscribe → render (sync)   // build skipped
```

From 4.6 on, `onrender()` runs right after each render, before the browser paints. It is skipped when `render()` throws, an error in it is logged, and a loop of store writes in it stops after 8 renders. [Example](./web-components#after-render).

## Several stores {#several-stores}

```js
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { counter, todos } from "./stores";

class Summary extends JodsElement {
  render() {
    return html`${counter.count} / ${todos.left}`;
  }
}
Summary.define("x-summary");
```

`render()` auto-tracks every jods store it reads. Each store tracks fine-grained
dependencies from that paint (and later renders), so unread keys do not
repaint. A change in a read key on either store schedules one re-render.

A field `stores = [counter, todos]` still works. Use it for custom `subscribe()` stores, or when a store should
repaint even if a given `render()` does not read it.

:::note ⚠️ Auto-tracking caveats

- `json(store)` and `store.getState()` inside `render()` read the whole store, so the element renders after every change to it. Before 5.0, they are not followed: declare `store` or `stores` there.
- If `render()` throws before any store read, the element has not subscribed yet and will not recover automatically on later store writes until you call `update()` or an observed attribute changes.
- A read-modify-write inside `render()` (such as `telemetry.renders += 1`) reads the key and subscribes the element to its own write, so keep writes in event handlers or local counters.
- `update()` and observed attributes during the connect paint do not schedule another paint. A jods store write during the first connect paint also does not repaint (the display can stay behind that store). Prefer writing from event handlers. A custom store that notifies during `subscribe()` and is written during the first connect paint follows up so the display matches. A reconnect or later paint that writes a store it reads follows up once. The spin cap of 8 still stops a later `render()` that keeps calling `update()`.

:::

## Recipes

These stay in your component, not in `jods/element`.

### `requestAnimationFrame` scheduling

Renders are grouped in a microtask by default. Override `update()` to wait for the next frame instead, for example for scroll-linked UI. It is a public method, and calling `super.update()` keeps tracking and cleanup working:

```js
// in a subclass
update() {
  this.frame ||= requestAnimationFrame(() => {
    this.frame = 0;
    super.update();
  });
}
```

### `AbortSignal` cleanup

`this.signal` is a connect-scoped `AbortSignal`. `JodsElement` creates the controller lazily on the first read while the element is connected, aborts it on disconnect, right after `ondisconnect()`, and returns a fresh signal after reconnect. Pass it to `addEventListener`, `fetch`, `scheduler.postTask`, or `signal.addEventListener("abort", cleanup)`.

```js
onconnect() {
  const { signal } = this;
  window.addEventListener("resize", () => this.update(), { signal });
  fetch("/api", { signal });
}
```

Read `this.signal` in `onconnect()` or an event handler. A read before connect, inside `build()`, or after disconnect returns an already-aborted signal and logs a development warning (stripped from production builds). A `static props` key named `signal` replaces it, but TypeScript no longer lets a subclass declare a member with that name. Assigning `this.signal = ...` yourself throws, because it is read-only. Keep each `JodsElement` class in its own file.

### `ElementInternals` (form-associated)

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

### Props via getters / setters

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

### Declarative Shadow DOM (DSD)

If the host already has a `shadowRoot` (from SSR / `<template shadowrootmode="open">`), `JodsElement` reuses it and does not call `attachShadow` again. Put markup in that template. `build(root)` still runs once to wire listeners and cache nodes.

Set `static shadow = true` when you intend to render into that shadow root. In development (`process.env.NODE_ENV !== "production"`), if `connectedCallback` finds an open `shadowRoot` and `static shadow` is unset, `jods/element` warns that `render()` is targeting Light DOM while the Declarative Shadow DOM root hides it. Production builds strip the warning.

### HTML from a server {#static-hydrate}

**Is the HTML already right, and you only change parts of it? Then you do not need this option.** Change the elements that are there. They keep their focus and their listeners:

```js
class NavLinks extends JodsElement {
  render() {
    for (const link of this.querySelectorAll("a")) {
      link.ariaCurrent = link.getAttribute("href") === site.page ? "page" : null;
    }
  }
}
NavLinks.define("nav-links");
```

`static hydrate = true` is for the other case: `render()` returns an `html` template from `jods/html/hydrate`, and the server already wrote matching markup. On the first connect, jods adopts those nodes in place, attaches `@event` handlers, and writes the current values into the existing holes. Later updates patch the same nodes, so focus on a button or field stays. Import `html` from `jods/html` when the app does not hydrate: that entry stays the smaller default.

If the server HTML does not match the template structure, jods replaces it with a fresh render so the controls still work. In development it warns that the HTML did not match. Elements and fixed texts are compared. Spaces and comments can be different: the page gets those of the template. What another component drew inside itself is not compared either. Fixed attributes are not compared. Can one be different in the browser? Then make it a value, such as `?disabled=${!ready}`.

`render()` that returns a `Node` still keeps the server HTML until the first change, because there is no template to adopt.

With this option, `onrender()` (from 4.6 on) first runs before `onconnect()`. After a successful adopt it sees the hydrated HTML.

**The exact rules.** On the first connect, when the render root already has a `firstElementChild` before `build()` runs, and connect is not dirty, `render()` runs so auto-tracking records store reads. If it returns an `html` result, jods tries to adopt the existing nodes. Whitespace-only empty shells still render immediately, even if `build()` appends a child. Parser and `innerHTML` attributes do not dirty hydrate. Pre-connect prop writes, programmatic `setAttribute()`, and any reconnect skip adoption and commit fresh DOM. Listener-only `onconnect()` keeps the adopted tree. Store writes, prop writes, or `setAttribute()` inside `onconnect()` update the adopted tree in place. Without `static hydrate = true`, connect still replaces static markup immediately.

Light DOM:

```html
<counter-el><b>0</b></counter-el>
```

```js
import { html } from "jods/html/hydrate";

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
import { html } from "jods/html/hydrate";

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

- Adoption matches tag names and hole positions. Extra or missing elements count as a mismatch and fall back to a fresh render.
- Static attributes from the template, such as `class="live"`, are not rewritten on adopt. Server HTML should already use the same static attributes.
- Values typed into form fields before upgrade can be overwritten when hydration writes `.value` from the store. Keep the typed value in the store, or read the live field in `render()`.
- Adoption runs only on the first connect. A reconnect commits current state. If the adopted nodes are still in the root, that commit patches them in place.
- Listener-only `onconnect()` keeps the adopted SSR DOM.

## Lit interop {#lit}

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

- Read the store in `render()`, such as `counter.count`. `subscribe()` passes no arguments (from 5.0 on). A callback that reads nothing runs after every change.
- Dependencies are **re-tracked on every notification** (and on each `JodsElement` paint). Keys you start reading after a condition flips later are tracked on that run, and keys you stop reading no longer notify that subscriber.
- Patch nodes in `render()`, return `html\`...\``, or return a `Node` / `Node[]` from `h(...)`. Do not reassign `innerHTML` (loses focus / input state). Prefer keyed list updates over wiping children. Returning `undefined` keeps an imperative paint. Returning `null` / `false` clears `this.root`. Returning `Node` / `Node[]` replaces `build(root)` style nodes; use `adoptedStyleSheets` or return the style node in the array.
- Put user text in `textContent`, never as HTML.
- In shadow DOM, listen on nodes inside `root`, not on the host (`event.target` is retargeted).
- Call `this.update()` from custom property setters. `static props` setters and observed attributes already do this.

A `render()` that throws is caught and logged with `console.error`. Fix the bug. If it threw before any store read, call `update()` (or change an observed attribute) so the element can subscribe and paint again. Connect-paint timing edge cases live under [Auto-tracking caveats](#several-stores).

## Plain `HTMLElement` {#html-element}

Minimal recipe (~15 lines). You own the build guard and batching. It does not use `jods/element`.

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

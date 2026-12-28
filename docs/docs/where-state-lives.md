---
title: Where should state live?
description: Choose an imported store, a prop, ancestor(), CSS variables, or @lit/context
---

# Where should state live?

`jods/context` is removed in 6.0 ([#604](https://github.com/clamstew/jods/issues/604)). Pick one of the options below instead.

| Situation | Use |
| --- | --- |
| One copy per page (cart, user, theme, locale) | Imported module store: `import { cart } from "./stores"` |
| Multiple widgets on one page, parent renders children | Per-instance store passed as a property: `.tabs=${this.tabs}` |
| Multiple compound widgets written in HTML (`<x-tabs><x-tab>`) | `ancestor(this, XTabs)` from `jods/element` |
| Scoped colors or spacing across Shadow DOM | CSS custom properties (`--accent`) |
| Mixing Jods with Lit over `context-request` | [`@lit/context`](https://lit.dev/docs/data/context/) ([#622](https://github.com/clamstew/jods/issues/622)) |

## Per-instance stores passed as properties {#props}

When the parent renders its children in `jods/html`, pass the store as a property. Each widget keeps its own store. There is no shared global key, so two tab bars on one page never collide. `JodsElement` already tracks the store keys that `render()` reads, including across Shadow DOM.

```js
// tab-panel.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";

class TabPanel extends JodsElement {
  static shadow = true;
  static props = { tabs: null, name: "" };
  render({ tabs, name }) {
    return html`
      <button
        ?data-active=${tabs.active === name}
        @click=${() => (tabs.active = name)}
      >
        <slot></slot>
      </button>
    `;
  }
}
TabPanel.define("tab-panel");
```

```js
// tab-group.ts
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import "./tab-panel";

class TabGroup extends JodsElement {
  static shadow = true;
  tabs = store({ active: "a" });
  render() {
    return html`
      <tab-panel .tabs=${this.tabs} name="a">A</tab-panel>
      <tab-panel .tabs=${this.tabs} name="b">B</tab-panel>
    `;
  }
}
TabGroup.define("tab-group");
```

## `ancestor(this, ParentClass)` for declarative compound elements {#ancestor}

When the markup is written in HTML (`<x-tabs><x-tab>`), the parent does not render the children. Use `ancestor()` from `jods/element` so a child can find the parent across Shadow DOM.

Always pass the parent class (`ancestor(this, XTabs)`). Never pass a string tag selector like `"x-tabs"`. Importing `XTabs` avoids the silent upgrade-order trap and gives full TypeScript inference.

Fail loudly when the parent is missing. Do not hide it behind `?.`:

```js
const host = ancestor(this, XTabs);
if (!host) throw new Error("<x-tab> must be placed inside <x-tabs>");
```

In 6.0, `ancestor()` walks `n.assignedSlot || n.parentNode || n.host`. A slotted child finds a wrapper around `<slot>` inside an open shadow root. Closed shadow roots still fall back to `parentNode` / `host` because `assignedSlot` is `null`.

```js
// x-tabs.ts
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

export class XTabs extends JodsElement {
  static shadow = true;
  tabs = store({ active: "a" });
  render() {
    return html`<slot></slot>`;
  }
}
XTabs.define("x-tabs");
```

```js
// x-tab.ts
import { ancestor, JodsElement } from "jods/element";
import { html } from "jods/html";
import { XTabs } from "./x-tabs";

class XTab extends JodsElement {
  static shadow = true;
  static props = { name: "" };
  render({ name }) {
    const host = ancestor(this, XTabs);
    if (!host) throw new Error("<x-tab> must be placed inside <x-tabs>");
    const { tabs } = host;
    return html`
      <button
        ?data-active=${tabs.active === name}
        @click=${() => (tabs.active = name)}
      >
        <slot></slot>
      </button>
    `;
  }
}
XTab.define("x-tab");
```

## Imported module stores (one per page) {#module-store}

For state that has one copy on the page (cart, user, theme, locale), put the store in a module and import it.

```js
// stores.ts
import { store } from "jods";

export const cart = store({ count: 0 });
```

```js
// cart-badge.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { cart } from "./stores";

class CartBadge extends JodsElement {
  render() {
    return html`<span>${cart.count}</span>`;
  }
}
CartBadge.define("cart-badge");
```

On a React or Preact server, create a fresh store per request so concurrent users do not share one module store.

In tests or Storybook, reset the fields in `beforeEach`, or export a `createCartStore()` factory instead of a singleton.

## Interop with Lit (`@lit/context`) {#lit}

Real Lit `context-request` interop belongs in [`@lit/context`](https://lit.dev/docs/data/context/), not in Jods core. See [#622](https://github.com/clamstew/jods/issues/622).

# Context (`jods/context`)

> Share one store with the descendants of a component, including across Shadow DOM. `provide` answers the W3C `context-request` event. `consume` asks for the nearest provider. A jods store keeps the same object, so `JodsElement` already re-renders when a key that `render()` read changes. You do not add a second subscription.

# Context (`jods/context`)

```js
// x-tabs.ts
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { provide } from "jods/context";

const TABS = "tabs";

class XTabs extends JodsElement {
  static shadow = true;
  tabs = store({ active: "a" });
  onconnect() {
    provide(this, TABS, this.tabs, { signal: this.signal });
  }
  render() {
    return html`<slot></slot>`;
  }
}
XTabs.define("x-tabs");
```

```js
// x-tab.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { consume } from "jods/context";

const TABS = "tabs";

class XTab extends JodsElement {
  static props = { name: "" };
  render({ name }) {
    const tabs = consume(this, TABS);
    return html`<button @click=${() => { if (tabs) tabs.active = name; }}>
      ${name}${tabs?.active === name ? " (on)" : ""}
    </button>`;
  }
}
XTab.define("x-tab");
```

Two `<x-tabs>` on one page keep their own stores. `this.closest("x-tabs")` cannot see through a shadow root. `consume` can.

If nobody provides the key, `consume(el, key)` is `undefined`. `consume(el, key, fallback)` returns `fallback`.

`provide` returns a function that stops providing. `{ signal: this.signal }` does the same when the element leaves the page.

A matching provider calls `stopImmediatePropagation()`. That matches the W3C Context Community Group (2025-05) and `@lit/context`: two providers for the same key on one host do not both answer.

`jods/element` does not export these helpers. Import them from `jods/context` when you need them.

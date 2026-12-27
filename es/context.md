# Context (`jods/context`)

> Comparte un store con los descendientes de un componente, también a través del Shadow DOM. `provide` responde al evento W3C `context-request`. `consume` pide el proveedor más cercano. Un store de jods es el mismo objeto, así que `JodsElement` ya vuelve a renderizar cuando cambia una clave que `render()` leyó. No hace falta una segunda suscripción.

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

Dos `<x-tabs>` en una página mantienen sus propios stores. `this.closest("x-tabs")` no ve a través de un shadow root. `consume` sí.

Si nadie proporciona la clave, `consume(el, key)` es `undefined`. `consume(el, key, fallback)` devuelve `fallback`.

`provide` devuelve una función que deja de proporcionar. `{ signal: this.signal }` hace lo mismo cuando el elemento sale de la página.

Un proveedor que coincide llama a `stopImmediatePropagation()`. Eso sigue al W3C Context Community Group (2025-05) y a `@lit/context`: dos proveedores de la misma clave en un host no responden los dos.

`jods/element` no exporta estos helpers. Impórtalos de `jods/context` cuando los necesites.

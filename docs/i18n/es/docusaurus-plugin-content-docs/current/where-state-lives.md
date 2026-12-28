---
title: ¿Dónde debe vivir el estado?
description: Elige un store importado, una prop, ancestor(), variables CSS o @lit/context
---

# ¿Dónde debe vivir el estado?

`jods/context` se elimina en la 6.0 ([#604](https://github.com/clamstew/jods/issues/604)). Elige una de las opciones de abajo en su lugar.

| Situación | Usa |
| --- | --- |
| Una copia por página (carrito, usuario, tema, idioma) | Store de módulo importado: `import { cart } from "./stores"` |
| Varios widgets en una página, el padre renderiza a los hijos | Store por instancia pasado como propiedad: `.tabs=${this.tabs}` |
| Varios widgets compuestos escritos en HTML (`<x-tabs><x-tab>`) | `ancestor(this, XTabs)` de `jods/element` |
| Colores o espaciado acotados a través del Shadow DOM | Propiedades personalizadas CSS (`--accent`) |
| Mezclar Jods con Lit sobre `context-request` | [`@lit/context`](https://lit.dev/docs/data/context/) ([#622](https://github.com/clamstew/jods/issues/622)) |

## Stores por instancia pasados como propiedades {#props}

Cuando el padre renderiza a sus hijos con `jods/html`, pasa el store como propiedad. Cada widget guarda su propio store. No hay una clave global compartida, así que dos barras de pestañas en una página nunca chocan. `JodsElement` ya sigue las claves del store que lee `render()`, también a través del Shadow DOM.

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

## `ancestor(this, ParentClass)` para elementos compuestos declarativos {#ancestor}

Cuando el marcado se escribe en HTML (`<x-tabs><x-tab>`), el padre no renderiza a los hijos. Usa `ancestor()` de `jods/element` para que un hijo encuentre al padre a través del Shadow DOM.

Pasa siempre la clase del padre (`ancestor(this, XTabs)`). Nunca pases un selector de etiqueta como `"x-tabs"`. Importar `XTabs` evita la trampa silenciosa del orden de actualización y da inferencia completa de TypeScript.

Falla en alto cuando falta el padre. No lo ocultes detrás de `?.`:

```js
const host = ancestor(this, XTabs);
if (!host) throw new Error("<x-tab> must be placed inside <x-tabs>");
```

En la 6.0, `ancestor()` recorre `n.assignedSlot || n.parentNode || n.host`. Un hijo en un slot encuentra un envoltorio alrededor de `<slot>` dentro de un shadow root abierto. Los shadow roots cerrados siguen cayendo en `parentNode` / `host` porque `assignedSlot` es `null`.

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

## Stores de módulo importados (uno por página) {#module-store}

Para un estado con una sola copia en la página (carrito, usuario, tema, idioma), pon el store en un módulo e impórtalo.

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

En un servidor React o Preact, crea un store nuevo por petición para que los usuarios concurrentes no compartan un store de módulo.

En tests o Storybook, reinicia los campos en `beforeEach`, o exporta una fábrica `createCartStore()` en lugar de un singleton.

## Interoperar con Lit (`@lit/context`) {#lit}

La interoperabilidad real de Lit con `context-request` pertenece a [`@lit/context`](https://lit.dev/docs/data/context/), no al núcleo de Jods. Ver [#622](https://github.com/clamstew/jods/issues/622).

---
title: Où doit vivre l'état ?
description: Choisissez un store importé, une prop, ancestor(), des variables CSS ou @lit/context
---

# Où doit vivre l'état ?

`jods/context` est retiré en 6.0 ([#604](https://github.com/clamstew/jods/issues/604)). Choisissez une des options ci-dessous à la place.

| Situation | Utilisez |
| --- | --- |
| Une copie par page (panier, utilisateur, thème, langue) | Store de module importé : `import { cart } from "./stores"` |
| Plusieurs widgets sur une page, le parent rend les enfants | Store par instance passé en propriété : `.tabs=${this.tabs}` |
| Plusieurs widgets composés écrits en HTML (`<x-tabs><x-tab>`) | `ancestor(this, XTabs)` depuis `jods/element` |
| Couleurs ou espacements limités à travers le Shadow DOM | Propriétés personnalisées CSS (`--accent`) |
| Mélanger Jods avec Lit via `context-request` | [`@lit/context`](https://lit.dev/docs/data/context/) ([#622](https://github.com/clamstew/jods/issues/622)) |

## Stores par instance passés en propriétés {#props}

Quand le parent rend ses enfants avec `jods/html`, passez le store en propriété. Chaque widget garde son propre store. Il n'y a pas de clé globale partagée, donc deux barres d'onglets sur une page ne se heurtent jamais. `JodsElement` suit déjà les clés du store lues par `render()`, y compris à travers le Shadow DOM.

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

## `ancestor(this, ParentClass)` pour les éléments composés déclaratifs {#ancestor}

Quand le markup est écrit en HTML (`<x-tabs><x-tab>`), le parent ne rend pas les enfants. Utilisez `ancestor()` de `jods/element` pour qu'un enfant trouve le parent à travers le Shadow DOM.

Passez toujours la classe du parent (`ancestor(this, XTabs)`). Ne passez jamais un sélecteur de balise comme `"x-tabs"`. Importer `XTabs` évite le piège silencieux de l'ordre de mise à jour et donne une inférence TypeScript complète.

Échouez clairement quand le parent manque. Ne le cachez pas derrière `?.` :

```js
const host = ancestor(this, XTabs);
if (!host) throw new Error("<x-tab> must be placed inside <x-tabs>");
```

En 6.0, `ancestor()` parcourt `n.assignedSlot || n.parentNode || n.host`. Un enfant placé dans un slot trouve une enveloppe autour de `<slot>` dans un shadow root ouvert. Les shadow roots fermés retombent encore sur `parentNode` / `host` car `assignedSlot` est `null`.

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

## Stores de module importés (un par page) {#module-store}

Pour un état avec une seule copie sur la page (panier, utilisateur, thème, langue), mettez le store dans un module et importez-le.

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

Sur un serveur React ou Preact, créez un store frais par requête pour que des utilisateurs concurrents ne partagent pas un store de module.

Dans les tests ou Storybook, réinitialisez les champs dans `beforeEach`, ou exportez une fabrique `createCartStore()` au lieu d'un singleton.

## Interopérer avec Lit (`@lit/context`) {#lit}

La vraie interop Lit `context-request` appartient à [`@lit/context`](https://lit.dev/docs/data/context/), pas au cœur de Jods. Voir [#622](https://github.com/clamstew/jods/issues/622).

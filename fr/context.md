# Context (`jods/context`)

> Partagez un store avec les descendants d'un composant, y compris à travers le Shadow DOM. `provide` répond à l'événement W3C `context-request`. `consume` demande le fournisseur le plus proche. Un store jods reste le même objet, donc `JodsElement` se re-rend déjà quand une clé lue dans `render()` change. Vous n'ajoutez pas une seconde souscription.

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

Deux `<x-tabs>` sur une page gardent leurs propres stores. `this.closest("x-tabs")` ne voit pas à travers un shadow root. `consume` le peut.

Si personne ne fournit la clé, `consume(el, key)` vaut `undefined`. `consume(el, key, fallback)` renvoie `fallback`.

`provide` renvoie une fonction qui arrête de fournir. `{ signal: this.signal }` fait la même chose quand l'élément quitte la page.

Un fournisseur correspondant appelle `stopImmediatePropagation()`. Cela suit le W3C Context Community Group (2025-05) et `@lit/context` : deux fournisseurs de la même clé sur un hôte ne répondent pas tous les deux.

`jods/element` n'exporte pas ces helpers. Importez-les depuis `jods/context` quand vous en avez besoin.

---
title: Web Components
description: Créer des composants avec un store jods, sans framework
---

# Créer des Web Components

Un composant est une classe avec une méthode `render()`. Lisez-y un store, et le composant se met à jour quand cette valeur change.

```js
// my-counter.js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const counter = store({ count: 0 });

class MyCounter extends JodsElement {
  render() {
    return html`
      <button @click=${() => counter.count++}>+</button>
      <b>${counter.count}</b>
    `;
  }
}
MyCounter.define("my-counter");
```

Utilisez-le comme une balise HTML, dans une page ordinaire ou dans React, Vue ou Svelte :

```html
<my-counter></my-counter>
```

Pas d'abonnement ni de nettoyage. Plusieurs changements dans un événement donnent un seul rendu, et seules les parties modifiées de la page sont touchées : le focus et le texte saisi restent.

## L'état d'un composant ou de plusieurs

Un store hors de la classe, comme ci-dessus, est partagé par tous les `<my-counter>`. Pour un état propre à chaque élément, faites du store un champ :

```js
class MyCounter extends JodsElement {
  state = store({ count: 0 });
  render() {
    return html`<button @click=${() => this.state.count++}>${this.state.count}</button>`;
  }
}
```

## Écrire le HTML

Dans `` html`...` `` :

| Vous écrivez | Effet |
| --- | --- |
| `${value}` | Affiche du texte, un nœud, un autre modèle ou une liste. `null` et `false` n'affichent rien. |
| `@click=${fn}` | Écoute un événement |
| `.value=${text}` | Définit une propriété. À utiliser pour les inputs, objets et listes. |
| `class="card ${size}"` | Définit un attribut |
| `?disabled=${busy}` | Ajoute ou retire un attribut |
| `key=${id}` | Sur une ligne de liste : garde ses éléments quand l'ordre change |

Le texte est toujours affiché comme du texte : une saisie ne peut pas ajouter de HTML.

## Passer des données {#props}

Listez les entrées et leurs valeurs par défaut dans `static props` :

```js
class UserCard extends JodsElement {
  static props = { user: null, size: 40, compact: false };
  render() {
    return html`<img width=${this.size} src=${this.user.photo} /> ${this.user.name}`;
  }
}
UserCard.define("user-card");

// in another component
html`<user-card .user=${team.lead} size="64"></user-card>`;
```

Les objets, listes et fonctions se passent avec un point : `.user=${...}`. Les textes, nombres et interrupteurs peuvent aussi être de simples attributs. Pour changer une liste reçue, affectez-en une nouvelle : `this.items = [...this.items, x]`.

## Listes et inputs {#lists-and-inputs}

```js
const todos = store({ items: [{ id: 1, text: "Try jods", done: false }], draft: "" });

class TodoList extends JodsElement {
  add(event) {
    event.preventDefault();
    todos.items.push({ id: Date.now(), text: todos.draft, done: false });
    todos.draft = "";
  }
  render() {
    return html`
      <form @submit=${(event) => this.add(event)}>
        <input .value=${todos.draft} @input=${(event) => (todos.draft = event.target.value)} />
      </form>
      <ul>
        ${todos.items.map(
          (item) => html`<li key=${item.id}>
            <input type="checkbox" .checked=${item.done} @change=${() => (item.done = !item.done)} />
            ${item.text}
          </li>`
        )}
      </ul>
    `;
  }
}
TodoList.define("todo-list");
```

`push()` et `item.done = ...` mettent la page à jour. Avec `key`, une ligne garde son focus et son texte quand d'autres sont ajoutées ou déplacées.

## Démarrer et arrêter le reste

Utilisez `onconnect()` pour les minuteurs, les événements de la page et les requêtes. Passez `this.signal`, et ils s'arrêtent quand l'élément est retiré :

```js
class LiveClock extends JodsElement {
  state = store({ now: new Date().toLocaleTimeString() });
  onconnect() {
    this.timer = setInterval(() => (this.state.now = new Date().toLocaleTimeString()), 1000);
    window.addEventListener("focus", () => this.update(), { signal: this.signal });
  }
  ondisconnect() {
    clearInterval(this.timer);
  }
  render() {
    return html`<time>${this.state.now}</time>`;
  }
}
```

Pour ce qui n'accepte pas de signal, nettoyez dans `ondisconnect()`.

## Styles {#styling}

Les composants utilisent le CSS normal de la page : vos feuilles de style, thèmes et Tailwind fonctionnent. Pour garder une règle dans un composant, utilisez `@scope` :

```css
@scope (todo-list) {
  li { display: flex; gap: 0.5rem; }
}
```

Pour un widget destiné aux pages d'autres personnes, utilisez Shadow DOM. Les styles de la page n'entrent pas, et les vôtres ne sortent pas :

```js
import styles from "./my-widget.css?inline"; // Vite

const sheet = new CSSStyleSheet();
sheet.replaceSync(styles);

class MyWidget extends JodsElement {
  static shadow = true;
  build(root) {
    root.adoptedStyleSheets = [sheet];
  }
  render() {
    return html`<p>Page styles do not reach me.</p>`;
  }
}
```

## Tester un composant {#testing}

Les tests peuvent tourner dans Node, sans navigateur. `linkedom` et `jsdom` conviennent tous les deux. Définissez trois variables globales avant d'importer le composant :

```js
// counter.test.js, run with: node --test
import { parseHTML } from "linkedom";
import assert from "node:assert/strict";
import { test } from "node:test";

const { document, HTMLElement, customElements } = parseHTML(
  "<html><body></body></html>"
);
Object.assign(globalThis, { document, HTMLElement, customElements });
await import("./my-counter.js"); // after the globals exist

test("the counter counts", async () => {
  const el = document.createElement("my-counter");
  document.body.append(el);
  el.querySelector("button").click();
  await Promise.resolve(); // renders are batched into the next microtask
  assert.equal(el.querySelector("b").textContent, "1");
});
```

Utilisez un vrai navigateur pour le focus, la mise en page et les animations. `linkedom` ne les a pas. Il ne peut pas non plus définir `.value` sur un `<select>` ; `jsdom` le peut.

## Quand utiliser quoi {#when-to-use-which}

Commencez par `jods/html`. Les autres servent quand la taille compte davantage.

| Choix | Taille totale (gzip), avec votre store | À utiliser quand |
| --- | ---: | --- |
| `jods/html` | **9.53 kB** | Vous voulez du HTML normal. Le meilleur choix pour la plupart des applications. |
| `jods/h` | **6.95 kB** | Vous voulez le plus petit bundle. Vous écrivez `h("b", null, text)`. Il crée de nouveaux éléments à chaque rendu : gardez les inputs, boutons et liens dans `build()`, sinon ils perdent le focus. |
| `jods/element` | **6.70 kB** | Vous modifiez la page vous-même. |
| `jods/list` | **+554 B** | En plus. Lignes à clé pour `jods/h`, ou pour les listes que vous construisez. |

**Pourquoi certains composants ont-ils `build()` ?** `jods/html` met à jour les éléments sur place : `render()` suffit donc. Avec les deux autres, vous gardez les éléments vous-même : `build(root)` s'exécute une fois et les crée, et `render()` s'exécute à chaque changement et les met à jour.

Vous utilisez déjà Lit ? Gardez-le : appelez `this.requestUpdate()` depuis `store.subscribe()`. Voir [Lit](./web-components-reference#lit).

## Pour aller plus loin

- [Référence des Web Components](./web-components-reference) : toutes les règles, le HTML du serveur, les éléments de formulaire, les cas limites
- [Organiser votre état](./complex-state-patterns) quand l'application grandit
- [Quel outil choisir](./performance-best-practices), sur une page

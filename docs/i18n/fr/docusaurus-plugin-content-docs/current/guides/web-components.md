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

## L'état d'un composant ou de plusieurs {#state-for-one-component-or-for-many}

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

Pour n'afficher qu'une liste, mettez-la dans un template : renvoyez `` html`${rows}` ``.

Le texte est toujours affiché comme du texte : une saisie ne peut pas ajouter de HTML.

## Passer des données {#props}

Listez les entrées et leurs valeurs par défaut dans `static props` :

```js
class UserCard extends JodsElement {
  static props = { user: null, size: 40, compact: false };
  render({ user, size }) {
    return html`<img width=${size} src=${user.photo} /> ${user.name}`;
  }
}
UserCard.define("user-card");

// in another component
html`<user-card .user=${team.lead} size="64"></user-card>`;
```

L'élément est passé à `render()`, vous pouvez donc en extraire les props voulues. Extrayez des valeurs, pas des méthodes : appelez une méthode avec `this.save()`.

En TypeScript, `static props` donne aussi les types :

```ts
class UserCard extends JodsElement {
  static props = { user: null as User | null, size: 40 };
  render({ user, size }: typeof UserCard.props) {
    return html`<img width=${size} src=${user?.photo} /> ${user?.name}`;
  }
}
```

À partir de la 4.6, `extends JodsElement<typeof UserCard.props>` type aussi l'élément lui-même. `this.size` et `card.size = 64` depuis un autre code sont alors vérifiés :

```ts
class UserCard extends JodsElement<typeof UserCard.props> {
  static props = { user: null as User | null, size: 40 };
  render({ user, size }: UserCard) {
    return html`<img width=${size} src=${user?.photo} /> ${user?.name}`;
  }
}
```

Les objets, listes et fonctions se passent avec un point : `.user=${...}`. Les textes, nombres et interrupteurs peuvent aussi être de simples attributs. Pour changer une liste reçue, affectez-en une nouvelle : `this.items = [...this.items, x]`.

### Les props vont-elles dans le state ? {#props-or-state}

En général, non. Passez l'objet du store lui-même et modifiez-le directement. Tout ce qui l'affiche se met à jour :

```js
class TodoRow extends JodsElement {
  static props = { todo: null };
  render({ todo }) {
    return html`
      <button @click=${() => (todo.done = !todo.done)}>
        ${todo.done ? "✅" : "⬜"} ${todo.text}
      </button>
    `;
  }
}
TodoRow.define("todo-row");
```

```js
html`<todo-row .todo=${list.todos[0]}></todo-row>`;
```

Les valeurs simples, comme `size` ou un libellé, sont aussi des props. Le parent les modifie, et l'élément se redessine.

**Copiez une prop dans le state seulement quand l'utilisateur modifie un brouillon**, par exemple un formulaire avec un bouton Enregistrer. L'original ne change alors qu'à l'enregistrement :

```js
class TodoEdit extends JodsElement {
  static props = { todo: null };
  draft = store({ text: "" });
  copied = null;

  render({ todo }) {
    const { draft } = this;
    // Another todo: start a new draft.
    if (this.copied !== todo) {
      this.copied = todo;
      draft.text = todo.text;
    }
    return html`
      <input
        .value=${draft.text}
        @input=${(e) => (draft.text = e.target.value)}
      />
      <button @click=${() => (todo.text = draft.text)}>
        Save
      </button>
    `;
  }
}
TodoEdit.define("todo-edit");
```

Dans une liste, donnez une `key` à chaque ligne : le brouillon reste ainsi avec elle.

## Listes et inputs {#lists-and-inputs}

```js
const todos = store({ items: [{ id: 1, text: "Try jods", done: false }], draft: "" });

class TodoList extends JodsElement {
  add() {
    todos.items.push({ id: Date.now(), text: todos.draft, done: false });
    todos.draft = "";
  }
  render() {
    return html`
      <form @submit=${() => this.add()}>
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

La page ne se recharge pas : `@submit` sur un formulaire sans `action` ni `method` appelle `preventDefault()` pour vous. Un bouton qui ne doit pas envoyer le formulaire a besoin de `type="button"`.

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

## Agir après un rendu {#after-render}

À partir de la 4.6, `onrender()` s'exécute après chaque rendu, le premier aussi. Les nouveaux éléments sont alors dans la page. Ici, n'importe quel code peut ouvrir la boîte de dialogue avec `state.open = true` :

```js
const state = store({ open: false });

class HelpDialog extends JodsElement {
  render() {
    return html`
      <dialog @close=${() => (state.open = false)}>
        <form method="dialog"><button>Fermer</button></form>
      </dialog>
    `;
  }
  onrender() {
    const dialog = this.querySelector("dialog");
    if (state.open && !dialog.open) dialog.showModal();
    if (!state.open) dialog.close();
  }
}
```

Une valeur du store lue dans cette méthode relance le rendu de l'élément, comme dans `render()`. Elle s'exécute souvent : vérifiez d'abord s'il y a quelque chose à faire.

Pour donner le focus à un champ une seule fois, après un clic, vous n'en avez pas besoin. Attendez le rendu dans le gestionnaire :

```js
html`<button @click=${async () => {
  state.editing = true;
  await null;
  this.querySelector("input").focus();
}}>Modifier</button>`;
```

Cela fonctionne quand le champ est dans le même composant. S'il est dans un composant enfant, utilisez-y `onrender()`.

## Styles {#styling}

Les composants utilisent le CSS normal de la page : vos feuilles de style, thèmes et Tailwind fonctionnent. Pour garder une règle dans un composant, utilisez `@scope` :

```css
@scope (todo-list) {
  li { display: flex; gap: 0.5rem; }
}
```

Pour un widget destiné aux pages d'autres personnes, utilisez Shadow DOM. Les styles de la page n'entrent pas, et les vôtres ne sortent pas :

```js
import widgetStyles from "./my-widget.css?inline"; // Vite

class MyWidget extends JodsElement {
  static shadow = true;
  static styles = widgetStyles;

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
| `jods/html` | **9,67 ko** | Vous voulez du HTML normal. Le meilleur choix pour la plupart des applications. |
| `jods/h` | **7,00 ko** | Vous voulez le plus petit bundle. Vous écrivez `h("b", null, text)`. Il crée de nouveaux éléments à chaque rendu : gardez les inputs, boutons et liens dans `build()`, sinon ils perdent le focus. |
| `jods/element` | **6,75 ko** | Vous modifiez la page vous-même. |
| `jods/list` | **+389 o** | En plus. Lignes à clé pour `jods/h`, ou pour les listes que vous construisez. |

**Pourquoi certains composants ont-ils `build()` ?** `jods/html` met à jour les éléments sur place : `render()` suffit donc. Avec les deux autres, vous gardez les éléments vous-même : `build(root)` s'exécute une fois et les crée, et `render()` s'exécute à chaque changement et les met à jour.

Vous utilisez déjà Lit ? Gardez-le : appelez `this.requestUpdate()` depuis `store.subscribe()`. Voir [Lit](./web-components-reference#lit).

## Comparé à l'écriture à la main {#by-hand}

Vous pouvez créer des custom elements avec le seul navigateur. Voici le même `<user-card>`, des deux façons :

```js
// À la main
class UserCard extends HTMLElement {
  static observedAttributes = ["size"];
  #user = null;
  get user() { return this.#user; }
  set user(user) { this.#user = user; this.render(); }
  get size() { return Number(this.getAttribute("size")) || 40; }
  set size(size) { this.setAttribute("size", size); }
  attributeChangedCallback() { this.render(); }
  connectedCallback() {
    this.innerHTML = `<img alt=""> <b></b>`;
    for (const name of ["user", "size"]) {
      if (!Object.hasOwn(this, name)) continue;
      const value = this[name]; // définie avant define()
      delete this[name];
      this[name] = value;
    }
    this.render();
  }
  render() {
    if (!this.firstChild) return;
    this.querySelector("img").width = this.size;
    this.querySelector("img").src = this.user?.photo ?? "";
    this.querySelector("b").textContent = this.user?.name;
  }
}
customElements.define("user-card", UserCard);
```

```js
// Avec jods
import { JodsElement } from "jods/element";
import { html } from "jods/html";

class UserCard extends JodsElement {
  static props = { user: null, size: 40 };
  render({ user, size }) {
    return html`
      <img alt="" width=${size} src=${user?.photo}> <b>${user?.name}</b>
    `;
  }
}
UserCard.define("user-card");
```

Nous avons écrit trois composants des deux façons (un compteur, une liste de tâches et une carte d'utilisateur) et lancé les mêmes tests sur chacun :

| | À la main | jods |
| --- | ---: | ---: |
| Lignes de code | 227 à 252 | **93 à 109** |
| Taille (gzip), les trois | **1,8 ko** | 10,7 ko |
| Changer une ligne sur 1 000 | **0,7 ms** | 3 à 6 ms |
| Pareil, si chaque ligne est un élément à part | - | **0,6 ms** |

Le nombre de lignes dépend de la façon de compter : à la main, avec ou sans petite classe de base ; avec jods, selon que Prettier découpe ou non les templates.

**Vous y gagnez moins de code et moins d'erreurs.** jods s'occupe de ceci : le texte de l'utilisateur ne peut pas devenir du HTML, une propriété définie avant l'existence de l'élément fonctionne quand même, plusieurs changements donnent un seul rendu et les abonnements au store s'arrêtent quand l'élément est retiré.

**À la main, c'est plus petit et plus rapide.** Pour un seul petit widget sur la page de quelqu'un d'autre, c'est le meilleur choix. Cela permet aussi de refléter les propriétés dans les attributs, ce que jods ne fait pas.

## Pour aller plus loin

- [Référence des Web Components](./web-components-reference) : toutes les règles, le HTML du serveur, les éléments de formulaire, les cas limites
- [Organiser votre état](./complex-state-patterns) quand l'application grandit
- [Quel outil choisir](./performance-best-practices), sur une page

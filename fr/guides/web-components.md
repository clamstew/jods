# Web Components

> Créer des composants avec un store jods, sans framework

# Créer des Web Components

Un composant est une classe avec une méthode `render()`, ou [juste une fonction](#without-a-class). Lisez-y un store, et le composant se met à jour quand cette valeur change.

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

## Sans classe {#without-a-class}

Un composant qui ne fait qu'afficher quelque chose peut être une fonction. Voici le même compteur :

```js
import { store } from "jods";
import { define } from "jods/element";
import { html } from "jods/html";

const counter = store({ count: 0 });

define("my-counter", () => html`
  <button @click=${() => counter.count++}>+</button>
  <b>${counter.count}</b>
`);
```

Avec des props, leurs premières valeurs viennent avant la fonction. Elles fonctionnent comme les [`static props`](#props) d'une classe :

```js
define("user-card", { user: null, size: 40 }, ({ user, size }) => html`
  <img width=${size} src=${user.photo} /> ${user.name}
`);
```

La fonction est le `render()` du composant : elle reçoit l'élément, et s'exécute à nouveau quand quelque chose qu'elle a lu a changé. Créez le store à côté, pas à l'intérieur. Tous les éléments de ce nom partagent ce store.

Écrivez une classe quand chaque élément a besoin de son propre état, ou pour `onconnect()`, une méthode ou un shadow root.

## L'état d'un composant ou de plusieurs {#state-for-one-component-or-for-many}

Un store hors de la classe, comme ci-dessus, est partagé par tous les `<my-counter>`. Pour un état propre à chaque élément, faites du store un champ de la classe. Gardez le composant dans son propre fichier, importez ce que vous utilisez, et appelez `define()` juste après la classe :

```js
// own-counter.js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

class OwnCounter extends JodsElement {
  state = store({ count: 0 });
  render({ state }) {
    return html`<button @click=${() => state.count++}>${state.count}</button>`;
  }
}
OwnCounter.define("own-counter");
```

`render()` reçoit l'élément, vous pouvez donc prendre `state` comme ci-dessus, ou écrire `this.state.count`. Deux copies sur une page ont chacune leur propre store.

### Les champs de classe ordinaires ne sont pas réactifs {#own-fields-not-reactive}

Un champ tel que `open = false` est du JavaScript ordinaire. Écrire `this.open = !this.open` change la valeur et la page reste la même. Mettez la valeur dans un store avec `state = store({ open: false })`, puis utilisez `this.state.open` ou `render({ state })`. Ou appelez `this.update()` après cette affectation si vous voulez un re-render manuel. Cela ne couvre que cette affectation.

Pour la comptabilité qui ne doit pas re-render, nommez le champ avec un `_` en tête ou rendez-le privé avec `#` : minuteries, nœuds DOM en cache, compteurs réservés aux tests. Exemples : `_timer`, `#dialog`, `_renders`.

`jods/element` avertit de ce cas uniquement dans les builds de développement. L'avertissement n'apparaît que si `render()` a lu un champ de classe propre à un `JodsElement`, que vous avez ensuite affecté une valeur à ce champ et qu'aucun nouveau rendu n'a eu lieu. Il apparaît une fois par classe et par champ. Les modifications sur place ne déclenchent aucun avertissement. C'est le cas de `this.items.push(x)` et de `this.draft.text = "hi"`. Le build de production retire l'avertissement, donc il ajoute 0 B là. Pour une classe `XToggle` avec `open = false` sur la balise `x-toggle`, la console affiche :

```text
[jods/element] <x-toggle> XToggle.open changed and nothing re-rendered. Own fields are not reactive, and neither are in-place changes to an array or object. This warning only detects assignments to the field itself. Use state = store({ open: ... }) and this.state.open. For bookkeeping, use _open or #open.
```

Voir [Conseils en développement](https://jods.run/fr/api-reference.md#development-hints).

Deux copies d'un widget sur une page ont besoin de leur propre store. Pour un widget avec des composants enfants, gardez le store sur le parent. `this.closest("x-tabs")` ne traverse pas un shadow root. Utilisez `ancestor()` de `jods/element` pour trouver le parent à travers le Shadow DOM. Préférez la classe du parent (`ancestor(this, XTabs)`), pas une balise en string. `ancestor()` lève une erreur quand aucun parent ne correspond. Passez `{ optional: true }` pour obtenir `null` à la place. En 6.0, `ancestor()` parcourt les nœuds `<slot>` assignés (`n.assignedSlot || n.parentNode || n.host`), donc un enfant placé dans un slot trouve une enveloppe autour de `<slot>` dans un shadow root ouvert. Pour le tableau de décision complet (props, stores de module, Lit), voir [Où doit vivre l'état ?](https://jods.run/fr/where-state-lives.md).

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
    const { tabs } = ancestor(this, XTabs);
    return html`<button ?data-active=${tabs.active === name} @click=${() => { tabs.active = name; }}><slot></slot></button>`;
  }
}
XTab.define("x-tab");
```

## Écrire le HTML

Dans `` html`...` `` :

| Vous écrivez | Effet |
| --- | --- |
| `${value}` | Affiche du texte, un nœud, un autre modèle ou une liste. `null`, `false` et `""` n'affichent rien, mais `0` s'affiche. |
| `@click=${fn}` | Écoute un événement |
| `.value=${text}` | Définit une propriété. À utiliser pour les inputs, objets et listes. |
| `class="card ${size}"` | Définit un attribut |
| `?disabled=${busy}` | Ajoute ou retire un attribut |
| `key=${id}` | Sur une ligne de liste : garde ses éléments quand l'ordre change |

Pour n'afficher qu'une liste, mettez-la dans un template : renvoyez `` html`${rows}` ``. Pour n'afficher quelque chose que s'il existe, écrivez `` ${user.note && html`<p>${user.note}</p>`} ``. Avec un nombre, comparez : `count > 0 && …`, sinon la page affiche `0`.

**Une partie sans état propre peut être une fonction.** Son rendu se fait avec celui du composant qui l'appelle. Faites-en un élément quand elle a son propre état, ou quand c'est une ligne d'une [grande liste très active](https://jods.run/fr/guides/performance-best-practices.md#rows).

```js
const priceTag = price => html`<b>${price} €</b>`;
html`<p>Total: ${priceTag(cart.total)}</p>`;
```

Le texte est toujours affiché comme du texte : une saisie ne peut pas ajouter de HTML. Pour afficher du HTML de confiance, comme votre propre Markdown converti, utilisez la propriété : `` html`<div .innerHTML=${article.html}></div>` ``. Le texte d'autres personnes doit d'abord passer par un nettoyeur comme [DOMPurify](https://github.com/cure53/DOMPurify).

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

// dans un autre composant
html`<user-card .user=${team.lead} size="64"></user-card>`;
```

L'élément est passé à `render()`, vous pouvez donc en extraire les props voulues. Extrayez des valeurs, pas des méthodes : appelez une méthode avec `this.save()`.

En TypeScript, nommez encore une fois les props après `extends` (à partir de la 4.6). `this.size`, `render()` et `card.size = 64` depuis un autre code sont alors vérifiés :

```ts
class UserCard extends JodsElement<typeof UserCard.props> {
  static props = { user: null as User | null, size: 40 };
  render({ user, size }: UserCard) {
    return html`<img width=${size} src=${user?.photo} /> ${user?.name}`;
  }
}
```

Les objets, listes et fonctions se passent avec un point : `.user=${...}`. Les textes, nombres et interrupteurs peuvent aussi être de simples attributs. Une liste qui vient d'un store se modifie directement : `this.items.push(x)`. Si vous en affectez une nouvelle, `this.items = [...]`, le store ne la reçoit pas.

### Les props vont-elles dans le state ? {#props-or-state}

En général, non. Passez l'objet du store lui-même et modifiez-le directement. Tout ce qui l'affiche se met à jour :

```js
class TodoRow extends JodsElement {
  static props = { todo: null };
  render({ todo }) {
    return html`
      <button @click=${() => todo.done = !todo.done}>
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

**Un formulaire avec un bouton Enregistrer n'a pas besoin de copie non plus.** Le champ garde ce qui est saisi jusqu'à l'enregistrement :

```js
class TodoEdit extends JodsElement {
  static props = { todo: null };
  render({ todo }) {
    const save = event => {
      todo.text = event.target.elements.text.value;
      event.target.reset();
    };
    return html`
      <form @submit=${save}>
        <input name="text" value=${todo.text} />
        <button>Save</button>
      </form>
    `;
  }
}
TodoEdit.define("todo-edit");
```

`value=` n'est que la valeur de départ : un rendu ne remplace donc pas le texte saisi. Le `reset()` après l'enregistrement compte si vous modifiez d'abord le texte, par exemple avec `trim()` : sans lui, le champ n'affiche plus les changements suivants du store. Avant la 5.0, il compte toujours.

Donnez une `key` à l'élément, pour que le texte saisi reste avec sa tâche. Faites-le dans une liste, et aussi quand un même endroit affiche d'abord une tâche, puis une autre :

```js
html`${list.todos.map(todo => html`<todo-edit key=${todo.id} .todo=${todo}></todo-edit>`)}`;
html`<main><todo-edit key=${todo.id} .todo=${todo}></todo-edit></main>`;
```

Sans la `key`, le texte saisi pour la première est enregistré dans la seconde. Avant la 5.0, une `key` à l'intérieur d'un autre HTML ne fait rien : écrivez alors `` <main>${html`<todo-edit key=…></todo-edit>`}</main> ``.

### Prévenir la page que quelque chose s'est passé {#events}

Souvent, il suffit de modifier le store, et tout le monde le voit. Pour un élément que d'autres utilisent sans votre store, envoyez un événement :

```js
class ColorPick extends JodsElement {
  pick(color) {
    this.dispatchEvent(new CustomEvent("pick", { detail: color, bubbles: true }));
  }
  render() {
    return html`<button @click=${() => this.pick("red")}>Red</button>`;
  }
}
ColorPick.define("color-pick");

// dans un autre composant
html`<color-pick @pick=${e => theme.color = e.detail}></color-pick>`;
```

Hors de jods, `element.addEventListener("pick", …)` l'entend aussi. Si l'élément se trouve dans un shadow root, ajoutez `composed: true` pour que l'événement en sorte.

## Listes et inputs {#lists-and-inputs}

```js
const todos = store({ items: [{ id: 1, text: "Try jods", done: false }], draft: "" });

function add() {
  todos.items.push({ id: Date.now(), text: todos.draft, done: false });
  todos.draft = "";
}

class TodoList extends JodsElement {
  render() {
    return html`
      <form @submit=${add}>
        <input .value=${todos.draft} @input=${event => todos.draft = event.target.value} />
      </form>
      <ul>
        ${todos.items.map(
          item => html`<li key=${item.id}>
            <input type="checkbox" .checked=${item.done} @change=${() => item.done = !item.done} />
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

**Un composant est aussi un élément HTML,** et chaque élément a déjà des méthodes comme `remove()`, `append()` et `closest()`. Nommez donc la vôtre `removeItem()`, et non `remove()`.

### Les champs lus seulement à l'envoi {#form-fields}

`.value=` définit le champ à chaque rendu. Tant que le champ a le focus, le texte qui donne le même nombre (`1.`, `1.0`) reste, et aussi une saisie inachevée comme `-` quand le store vaut NaN. Un autre nombre, ou toute valeur qui n'est pas un nombre, est écrit comme d'habitude. Il y a quelques exceptions tant que le champ a le focus. Un champ numérique qui montre `-` peut le garder quand une autre partie de l'application met le store à 0. Un champ texte garde le texte tapé qui n'est pas un nombre, comme `abc`, tant que le store vaut `NaN`. Un champ texte qui ne contient que des espaces les garde tant que le store vaut `0`. Quitter le champ n'écrit rien. Le rendu suivant, quand le champ n'a plus le focus, montre la valeur du store. Si le store ne suit pas avec `@input` ou `@change`, le rendu suivant remet l'ancienne valeur, et un `<select>` revient à son ancien choix. Dans un `<select multiple>`, chaque option a le sien : `<option .selected=${s.tags.includes(tag)}>`, et `@change` prend `Array.from(event.target.selectedOptions, (o) => o.value)`.

**Une écriture qui ne change rien ne rend rien.** Avec `s.count = Math.min(10, event.target.valueAsNumber)` et déjà 10 dans le store, le champ garde le 500 que quelqu'un a tapé. Écrivez ensuite `event.target.value = s.count`.

Pour un formulaire avec un bouton Enregistrer, ne donnez que la valeur de départ, avec `value=` et `?selected=`, et lisez les champs à l'envoi. Le formulaire peut alors aussi afficher d'autres choses qui changent :

```js
function save(event) {
  Object.assign(settings, Object.fromEntries(new FormData(event.target)));
  event.target.reset();
}

class SettingsForm extends JodsElement {
  render() {
    return html`
      <form @submit=${save}>
        <input name="name" value=${settings.name} />
        <select name="size">
          ${["small", "large"].map(
            size => html`<option ?selected=${size === settings.size}>${size}</option>`
          )}
        </select>
        <button>Save</button>
      </form>
    `;
  }
}
SettingsForm.define("settings-form");
```

`FormData` prend chaque champ qui a un `name`, sous forme de texte : convertissez donc les nombres vous-même. Une case non cochée y manque : ajoutez `settings.news = event.target.elements.news.checked`. `value=` marche aussi sur un `<textarea>`. Avant la 5.0, utilisez-y `.defaultValue=`.

Avec `reset()` après l'enregistrement, les champs suivent de nouveau le store. Il efface aussi le texte des champs que vous n'avez pas enregistrés.

Les navigateurs ignorent `autofocus` quand quelque chose dans la page a déjà le focus. Pour donner le focus à un champ qui vient d'apparaître, voyez [Agir après un rendu](#after-render).

## Démarrer et arrêter le reste

Utilisez `onconnect()` pour les minuteurs, les événements de la page et les requêtes. Passez `this.signal`, et ils s'arrêtent quand l'élément est retiré :

```js
const clock = store({ now: "" });
const tick = () => clock.now = new Date().toLocaleTimeString();

class LiveClock extends JodsElement {
  onconnect() {
    tick();
    const timer = setInterval(tick, 1000);
    this.signal.addEventListener("abort", () => clearInterval(timer));
    window.addEventListener("focus", tick, { signal: this.signal });
  }
  render() {
    return html`<time>${clock.now}</time>`;
  }
}
LiveClock.define("live-clock");
```

Ce qui n'accepte pas de signal, nettoyez-le quand celui-ci prend fin, comme le minuteur ici. `ondisconnect()` marche aussi.

**Les raccourcis clavier** ne doivent pas agir pendant la saisie. Commencez le gestionnaire par `if (event.composedPath()[0].closest("input, textarea, select, [contenteditable]")) return;` Avec `event.target`, vous manquez un champ dans un shadow root : c'est alors l'élément qui le contient.

## Agir après un rendu {#after-render}

À partir de la 4.6, `onrender()` s'exécute après chaque rendu. Utilisez-la quand il vous faut les vrais éléments, par exemple pour ouvrir un `<dialog>`. N'importe quel code peut ouvrir celui-ci avec `state.open = true` :

```js
const state = store({ open: false });

class HelpDialog extends JodsElement {
  render() {
    return html`
      <dialog @cancel=${() => state.open = false}>
        <button @click=${() => state.open = false}>Fermer</button>
      </dialog>
    `;
  }
  onrender() {
    const dialog = this.querySelector("dialog");
    if (state.open && !dialog.open) dialog.showModal();
    if (!state.open) dialog.close();
  }
}
HelpDialog.define("help-dialog");
```

Une valeur du store lue dans cette méthode relance le rendu de l'élément, comme dans `render()`. Elle s'exécute souvent : vérifiez d'abord s'il y a quelque chose à faire.

Ne la rendez pas `async`. Les valeurs du store lues après un `await` ne sont pas suivies, les erreurs ne sont pas affichées, et une écriture dans le store après un `await` à chaque appel peut bloquer la page.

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

Pour un widget destiné aux pages d'autres personnes, utilisez Shadow DOM. Les styles de la page n'entrent pas, et les vôtres ne sortent pas. Votre reset n'entre pas non plus, répétez-le donc dans ces styles : `*, ::before, ::after { box-sizing: border-box; }`.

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

Les tests peuvent tourner dans Node, sans navigateur. `linkedom` et `jsdom` conviennent tous les deux. Définissez les variables globales avant d'importer le composant.

Avec `linkedom`, définissez trois variables globales :

```js
// counter.test.js, run with: node --test
import { parseHTML } from "linkedom";
import assert from "node:assert/strict";
import { test } from "node:test";
import { flush } from "jods";

const { document, HTMLElement, customElements } = parseHTML(
  "<html><body></body></html>"
);
Object.assign(globalThis, { document, HTMLElement, customElements });
await import("./my-counter.js"); // after the globals exist

test("the counter counts", () => {
  const el = document.createElement("my-counter");
  document.body.append(el);
  el.querySelector("button").click();
  flush(); // draws what the click has changed
  assert.equal(el.querySelector("b").textContent, "1");
});
```

Avec `jsdom`, définissez aussi `AbortController` et `AbortSignal` depuis la même fenêtre. Sinon, `window.addEventListener(..., { signal: this.signal })` dans `onconnect()` lève une `TypeError`, car l'`AbortSignal` de Node vient d'un autre realm :

```js
import { JSDOM } from "jsdom";

const { window } = new JSDOM("<!doctype html><html><body></body></html>");
Object.assign(globalThis, {
  window,
  document: window.document,
  HTMLElement: window.HTMLElement,
  customElements: window.customElements,
  AbortController: window.AbortController,
  AbortSignal: window.AbortSignal,
});
```

Pour voir les avertissements de développement de jods dans les tests Node, lancez `node -C development --test`. Un simple `node --test` charge les exports de production même si `NODE_ENV=development`.

Utilisez un vrai navigateur pour le focus, la mise en page et les animations. `linkedom` ne les a pas. `linkedom` lève aussi une `TypeError` sur `<select .value=...>` et interrompt le rendu du composant : les tests de `<select>` contrôlés demandent donc `jsdom` ou un vrai navigateur.

## Quand utiliser quoi {#when-to-use-which}

Commencez par `jods/html`. Les autres servent quand la taille compte davantage.

| Choix | Taille totale (gzip), avec votre store | À utiliser quand |
| --- | ---: | --- |
| `jods/html` | **7,35 ko** | Vous voulez du HTML normal. Le meilleur choix pour la plupart des applications. |
| `jods/h` | **4,00 ko** | Vous voulez le plus petit bundle. Vous écrivez `h("b", null, text)`. Il crée de nouveaux éléments à chaque rendu : gardez les inputs, boutons et liens dans `build()`, sinon ils perdent le focus. |
| `jods/element` | **3,73 ko** | Vous modifiez la page vous-même. |
| `jods/list` | **+711 o** | En plus. Lignes à clé pour `jods/h`, ou pour les listes que vous construisez. |

**Pourquoi certains composants ont-ils `build()` ?** `jods/html` met à jour les éléments sur place : `render()` suffit donc. Avec les deux autres, vous gardez les éléments vous-même : `build(root)` s'exécute une fois et les crée, et `render()` s'exécute à chaque changement et les met à jour.

Vous utilisez déjà Lit ? Gardez-le : appelez `this.requestUpdate()` dans `onUpdate()`. Voir [Lit](https://jods.run/fr/guides/web-components-reference.md#lit).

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
| Taille (gzip), les trois | **1,8 ko** | 7,73 ko |
| Changer une ligne sur 1 000 | **0,7 ms** | 3 à 6 ms |
| Pareil, si chaque ligne est un élément à part | - | **0,6 ms** |

Le nombre de lignes dépend de la façon de compter : à la main, avec ou sans petite classe de base ; avec jods, selon que Prettier découpe ou non les templates.

**Vous y gagnez moins de code et moins d'erreurs.** jods s'occupe de ceci : le texte de l'utilisateur ne peut pas devenir du HTML, une propriété définie avant l'existence de l'élément fonctionne quand même, plusieurs changements donnent un seul rendu et les abonnements au store s'arrêtent quand l'élément est retiré.

**À la main, c'est plus petit et plus rapide.** Pour un seul petit widget sur la page de quelqu'un d'autre, c'est le meilleur choix. Cela permet aussi de refléter les propriétés dans les attributs, ce que jods ne fait pas.

## Rien ne s'affiche ? {#nothing-shows}

1. Le fichier est-il importé ? `import "./user-card.js"` doit s'exécuter dans la page.
2. `UserCard.define("user-card")` est-il là, après la classe ? Le nom a besoin d'un tiret, et doit être celui de votre HTML.
3. `render()` retourne-t-il le template ? Un `return` suivi d'un saut de ligne ne retourne rien.
4. Y a-t-il une erreur dans la console, par exemple parce qu'une donnée est encore `null` ? Écrivez `user?.name`, ou affichez autre chose en attendant.

## Comparé à d'autres bibliothèques {#compared-with-other-libraries}

Ces bibliothèques s'appuient sur les primitives du navigateur : Custom Elements, Shadow DOM, événements DOM, templates et slots, et callbacks de cycle de vie. Elles ajoutent un état réactif et un rendu déclaratif. jods fait la même chose. jods s'articule autour d'un store partagé, un objet ordinaire. Il vit hors de l'élément, et React et Preact peuvent aussi le lire et l'écrire.

Les propriétés réactives de Lit appartiennent à chaque élément. `@lit/context` peut transmettre des données vers le bas d'un arbre. Avec jods, plusieurs éléments, plus React ou Preact, partagent un `store()` comme une app React partage l'état.

jods utilise aussi une syntaxe d'objet ordinaire. Vous écrivez `state.count++` et `state.user.name = "x"`. Les bibliothèques de signals encapsulent souvent la valeur : Preact signals utilise `.value`, `@lit-labs/signals` utilise `.get()` et `.set()`, et Solid signals utilise des appels de fonction. Comme les signals, jods suit ce que chaque `render()` lit, sans cette syntaxe d'enveloppe. Seuls les éléments qui ont lu une clé modifiée refont un rendu. `jods/html` met ensuite à jour seulement les parties modifiées.

Les tailles ci-dessous sont minifiées + gzip, prises dans [Comparaison](https://jods.run/fr/comparison.md#web-components). Préférez d'abord `jods/html`, puis `jods/h`, puis `jods/element` seul. Chaque taille jods inclut un `store()` complet. Les autres tailles du tableau n'incluent aucun store partagé. Le `store` de Hybrids et `@stencil/store` en sont donc exclus. Pour les compromis, voir [Pourquoi jods pour les Web Components](https://jods.run/fr/guides/why-jods-web-components.md).

| Bibliothèque | Modèle de programmation | Rendu | Store partagé | Syntaxe d'état | Taille |
| --- | --- | --- | --- | --- | --- |
| jods | classe + `render()` | pas de VDOM avec `jods/html` | `store()` de premier plan | objet ordinaire | 7,35 ko avec `jods/html` |
| [Lit](https://lit.dev) | classe + `render()` | pas de VDOM | apportez le vôtre, ou `@lit/context` | props de l'élément | 5,75 ko |
| [FAST Element](https://www.fast.design) | classe + template | pas de VDOM | observables | champs de l'élément | 14,98 ko |
| [Hybrids](https://hybrids.js.org) | objet ordinaire + `define` | pas de VDOM | `store` intégré | descripteurs | 10,10 ko |
| [Atomico](https://atomico.gitbook.io) | fonction + hooks | VDOM | props / hooks | `useProp` | 4,21 ko |
| [Stencil](https://stenciljs.com) | classe + JSX | VDOM à l'exécution | `@stencil/store` en option | `@State` | 4,20 ko |
| [Lume Element](https://github.com/lume/element) | classe + template | pas de VDOM | signals | champs `@signal` | 17,88 ko |
| [Web Component Base](https://webcomponent.io) | classe + `template` | VDOM avec `html` | apportez le vôtre | `this.props` | non listé |

`store` + `jods/element` fait 3,73 ko sans templates. Lit 3.3.3 fait 5,75 ko pour `LitElement` + `html`, sans store partagé dans ce chiffre. Hybrids avec son `store` fait 16,36 ko. La taille de Lume inclut `solid-js/html`. Celle de Stencil est un compteur compilé sans `@stencil/store`.

Lit et FAST mènent sur la taille de l'écosystème, la maturité, l'outillage SSR et les catalogues de composants. Stencil offre un flux centré sur le compilateur. Il peut générer des wrappers pour React, Vue et Angular. jods est plus jeune. Il se concentre sur un store partagé, un objet ordinaire, sans étape de build.

```js
// jods : objet ordinaire partagé
state.count++;
state.user.name = "Ada";

// Preact signals
count.value++;

// @lit-labs/signals
count.set(count.get() + 1);

// Solid signals, utilisés aussi par Lume
setCount(count() + 1);
```

### Frameworks qui produisent des custom elements {#frameworks-that-output-custom-elements}

Svelte, Vue, Solid et Angular peuvent compiler ou envelopper des composants en custom elements. Ce sont d'abord des frameworks complets. React consomme les custom elements, et garde son propre modèle de composants.

| Framework | Chemin vers un custom element |
| --- | --- |
| [Svelte](https://svelte.dev/docs/svelte/custom-elements) | `customElement` dans `<svelte:options>` |
| [Vue](https://vuejs.org/guide/extras/web-components#building-custom-elements-with-vue) | `defineCustomElement` |
| [Solid](https://www.npmjs.com/package/solid-element) | `solid-element` |
| [Angular](https://angular.dev/guide/elements) | `@angular/elements` |
| [React](https://react.dev/blog/2024/12/05/react-19#support-for-custom-elements) | React 19+ consomme les custom elements ; aucune sortie intégrée en custom element |

Le même `store()` jods marche aussi depuis React et Preact avec `useJods()`, donc vous pouvez déplacer un composant à la fois.

## Pour aller plus loin

- [Pourquoi jods pour les Web Components](https://jods.run/fr/guides/why-jods-web-components.md)
- [Comparaison des bibliothèques de Web Components](https://jods.run/fr/comparison.md#web-components)
- [Référence des Web Components](https://jods.run/fr/guides/web-components-reference.md) : toutes les règles, le HTML du serveur, les éléments de formulaire, les cas limites
- [Organiser votre état](https://jods.run/fr/guides/complex-state-patterns.md) quand l'application grandit
- [Quel outil choisir](https://jods.run/fr/guides/performance-best-practices.md), sur une page

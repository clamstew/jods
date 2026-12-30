---
sidebar_position: 2
---

# 📚 🐿️ 🦆 Référence de l'API

Toutes les fonctions de jods, par import. C'est votre première fois ? Commencez par le [démarrage rapide](/tutorials/quickstart).

| Import | Ce qu'il contient |
| --- | --- |
| `jods` | [`store`](#store), [`computed`](#-computedfn), [`onUpdate`](#onupdate), [`json`](#-jsonstore) |
| `jods/diff` | [`diff`](#diff) |
| `jods/html`, `jods/h`, `jods/element`, `jods/list` | [Web Components](#jodselement) |
| `jods/history`, `jods/batch` | [Annuler](#history), et [des changements dont la ligne suivante a besoin](#batch) |
| `jods/persist`, `jods/persist/local`, `/session`, `/indexeddb` | [Enregistrer](#persist) |
| `jods/react`, `jods/preact` | [Hooks](#framework-integration) |
| `jods/live`, `jods/live/server` | [Enregistrer et partager en un](#live) |
| `jods/sync`, `jods/stream` | [Partager](#sync), et [des événements vers un store](#stream) |
| `jods/i18n`, `jods/zod` | [Traductions](#i18n), et [schémas](#zod) |

## 🧰 Fonctions principales

### 📦 `store(initialState)` {#store}

Crée un store : un objet que vous lisez et modifiez comme n'importe quel autre. Tout ce qui le lit est prévenu du changement.

```js
import { store } from "jods";

const counter = store({ count: 0, tags: ["new"] });

counter.count++;
counter.tags.push("even");
counter.note = "On peut ajouter des clés plus tard";
```

**Les dates, les `Map`, les `Set` et les instances de classes** peuvent être dans un store, mais un changement à l'intérieur ne met pas la page à jour. Mettez-en un nouveau : `s.tags = new Set([...s.tags, "red"])`. Les listes et les objets simples n'ont pas besoin de cela, et [s'enregistrent mieux](/state-persistence#what-is-saved).

**Les clés Symbol** servent à vos propres notes. En changer une n'est pas un changement du store : personne n'est prévenu, et `json()` l'omet. Un store imbriqué sous une clé Symbol garde ses propres lecteurs.

En TypeScript, les types viennent des valeurs de départ. Pour une liste vide, dites ce qu'elle contiendra : `store({ items: [] as Item[] })`. `StoreData<T>` est le type de l'état avec les clés `computed()` comme valeurs simples.

### 📷 `json(store)`

Retourne une simple copie de l'état, avec les valeurs `computed()` calculées et les dates en texte.

```js
import { computed, json, store } from "jods";

const user = store({ first: "Pip", last: "Hazel", meta: { role: "scout" } });
user.full = computed(() => `${user.first} ${user.last}`);

const before = json(user);
// { first: "Pip", last: "Hazel", meta: { role: "scout" }, full: "Pip Hazel" }

user.first = "Ash";
json(user).meta === before.meta; // true: les parties inchangées sont le même objet
```

Ne modifiez pas ce qu'il retourne, car les copies suivantes en partagent des parties. Dans `render()`, lisez les clés que vous affichez : avec `json(store)`, le composant se rend après chaque changement du store.

### 👂 `onUpdate(store, callback)` {#onupdate}

Exécute `callback` maintenant, puis quand quelque chose qu'il a lu a changé : une seule fois, quand votre code a fini, quel que soit le nombre de changements. Retourne une fonction qui l'arrête.

```js
import { onUpdate, store } from "jods";

const counter = store({ count: 0, theme: "light" });

// Lit le store : s'exécute quand count change
const stop = onUpdate(counter, () => console.log(counter.count));

// Ne lit rien dans le store : s'exécute quand quelque chose a changé
onUpdate(counter, () => console.log("changed"));

counter.count = 1; // les deux s'exécutent, un instant plus tard

// Quand vous n'en avez plus besoin :
stop();
```

```js
import { flush, onUpdate, store } from "jods";

const light = store({ on: false });
{
  using stop = onUpdate(light, () => console.log(light.on)); // s'arrête à la fin du bloc
  light.on = true;
  flush(); // sans cela, le bloc se termine avant que quelqu'un soit prévenu
}
```

- **Le callback ne reçoit pas d'arguments.** Lisez dans le store. S'il ne lit rien, il s'exécute quand quelque chose a changé.
- **Il ne suit que ce qu'il a lu.** Prendre `counter.user` sans lire une clé à l'intérieur n'entend pas `counter.user.name = "Ash"`. Lisez les clés dont vous avez besoin, ou ne lisez rien pour entendre chaque changement. [Ce qu'il faut changer depuis la 5.x](./upgrading#from-version-5)
- **Pour voir ce qui a changé,** gardez le dernier `json()`, comme dans [cet exemple](/examples#-basic-usage).
- **Une erreur dans un callback** n'arrête ni les autres, ni le code qui a fait le changement. Elle est dans la console.

### ⏱️ `flush()` {#flush}

Exécute tout de suite ce qui s'exécuterait un instant plus tard : tous les callbacks, et tous les éléments qui ont quelque chose de nouveau à dessiner.

```js
import { flush, onUpdate, store } from "jods";

const counter = store({ count: 0 });
onUpdate(counter, () => console.log(counter.count)); // 0

counter.count = 1;
counter.count = 2;
flush(); // 2
```

Il vous le faut quand la ligne suivante demande le résultat : dans un test, ou pour donner le focus à un champ qui vient d'être dessiné. Partout ailleurs, laissez-le de côté.

### 🧮 `computed(fn)`

Une valeur qui dépend d'autres valeurs. Elle est calculée quand quelqu'un la lit, puis de nouveau seulement après un changement de ce qu'elle a utilisé.

Placez-la dans l'objet que vous donnez à `store()`. En JavaScript :

```js
import { computed, store } from "jods";

const cart = store({
  prices: [10, 20],
  total: computed(() => cart.prices.reduce((sum, price) => sum + price, 0)),
});

cart.total; // 30
cart.prices.push(5);
cart.total; // 35
```

En TypeScript, `tsc --strict` a aussi besoin du type de retour, car le callback lit `cart` pendant que `cart` est encore en cours de création :

```ts
import { computed, store } from "jods";

const cart = store({
  prices: [10, 20],
  total: computed((): number => cart.prices.reduce((sum, price) => sum + price, 0)),
});

cart.total; // 30
cart.prices.push(5);
cart.total; // 35
```

Vous pouvez aussi garder un `computed()` autonome hors d'un store. Appelez-le comme une fonction, par exemple `status()` ou `` `${status()}` `` :

```js
const status = computed(() =>
  cart.prices.length === 0 ? "empty" : "ready"
);

status(); // "ready"
```

Un `computed()` sur un store se lit comme n'importe quelle autre clé, sans `()`. Il est en lecture seule : `cart.total = 1` lève une `TypeError`. Il peut aussi lire d'autres stores.

### 🔍 `diff(oldState, newState)` {#diff}

Retourne ce qui a changé, ou `undefined` si rien n'a changé.

```js
import { diff } from "jods/diff";

diff({ name: "Pip", age: 30 }, { name: "Pip", age: 31 });
// { age: { __old: 30, __new: 31 } }
```

Un objet qui se contient lui-même apparaît comme `{ __circular: true }`.

### 🕰️ `history(store, options?)` (`jods/history`) {#history}

Enregistre chaque changement, pour annuler et rétablir. Chaque étape ne garde que ce que ce tour a changé, pas une copie complète du store.

```js
import { store } from "jods";
import { history } from "jods/history";

const note = store({ text: "" });
const noteHistory = history(note);

note.text = "Acorns";
noteHistory.undo(); // ""
noteHistory.redo(); // "Acorns"
```

| Option | Ce qu'elle fait |
| --- | --- |
| `maxEntries` | Combien d'étapes d'annulation garder. 50 par défaut, soit jusqu'à 50 étapes en arrière |
| `throttleMs` | Une seule étape pour tous les changements dans cette durée, comptée à partir du premier. Sans elle, [un tour est une étape](./time-travel-debugging#steps), et le texte saisi est une seule étape |
| `active` | Avec `false`, rien n'est enregistré |

| Membre | Ce qu'il fait |
| --- | --- |
| `undo()`, `redo()` | Une étape. Au bout de la liste, rien ne se passe. Avant la 4.6 : `back()`, `forward()` |
| `canUndo`, `canRedo` | Y a-t-il une étape ? `render()` les suit. Avant la 4.6 : `canBack`, `canForward` |
| `flush()` | Termine l'étape en cours, par exemple quand un champ de texte perd le focus |
| `travelTo(index)` | Va à une étape. `0` est le début. `travelTo(h.length)` est la dernière |
| `currentIndex`, `length` | Réactifs : où vous êtes, et combien d'étapes il y a (y compris celles que `redo()` peut ramener). Pour un compteur : `${h.currentIndex} / ${h.length}` |
| `clear()` | Oublie toutes les étapes et garde l'état actuel |
| `destroy()` | Arrête l'enregistrement |

`undo`, `redo`, `travelTo`, `flush`, `clear` et `destroy` sont des propriétés propres de l'instance. Vous ne pouvez pas redéfinir `undo()` dans une sous-classe. Assigner `h.undo = ...` sur une instance marche encore. Composez ou enveloppez une instance de `History` quand vous avez besoin de votre propre comportement.

Un changement après `undo()` supprime les étapes où `redo()` irait. Voir [Annuler et voyager dans le temps](/time-travel-debugging).

### 🔋 `batch(store, fn)` (`jods/batch`) {#batch}

Exécute `fn`. Quand il a fini, tout le monde est prévenu de ses changements et la page est dessinée. [`flush()`](#flush) après les changements fait la même chose. Vous n'avez besoin d'aucun des deux pour que plusieurs écritures comptent pour une seule : c'est déjà le cas. Retourne ce que `fn` retourne.

```js
import { store } from "jods";
import { batch } from "jods/batch";

const user = store({ first: "Pip", last: "Hazel" });

batch(user, () => {
  user.first = "Ash";
  user.last = "Pond";
});
```

`beginBatch(store)` et `commitBatch()` font la même chose en deux appels. Voir [Mises à jour par lots](/batch).

### 🌍 `i18n(state)` (`jods/i18n`) {#i18n}

Des traductions à partir d'un store. Quand `locale` change, tout ce qui a appelé `t()` se met à jour. Vous pouvez ajouter une langue à `messages` plus tard (par exemple après `await import("./locales/es.json")`) puis fixer `locale` ; voir [Localisation](/i18n) pour le motif JSON paresseux.

```js
import { store } from "jods";
import { i18n } from "jods/i18n";

const i18nStore = store({
  locale: "en",
  fallback: "en",
  messages: {
    en: { hello: "Hello, {name}!" },
    es: { hello: "¡Hola, {name}!" },
  },
});
const t = i18n(i18nStore);

t("hello", { name: "Ada" }); // "Hello, Ada!"
t.currency(19.99, "USD"); // "$19.99"
```

`t` a aussi `number`, `date`, `relativeTime` et `list`. Voir [Localisation](/i18n).

## 💾 Enregistrer {#persist}

[Lequel me faut-il ?](/state-persistence#which-one) montre les différences dans un tableau.

### `persist(store, keyOrOptions?)` (`jods/persist/local`, `jods/persist/session`) {#persist-local}

Charge le store depuis `localStorage` ou `sessionStorage`, et enregistre après chaque changement. Retourne une fonction qui enregistre un changement en attente et s'arrête.

```js
import { store } from "jods";
import { persist } from "jods/persist/local";

const settings = store({ theme: "light", fontSize: 16 });
persist(settings, "app-settings");
// ou avec des options:
// persist(settings, "app-settings", { exclude: ["fontSize"] });
```

| Option | Type | Ce qu'elle fait |
| --- | --- | --- |
| `key` | `string` | Le nom dans le stockage, si vous ne donnez que des options. `"jods"` par défaut |
| `include`, `exclude` | `string[]` | Clés de premier niveau à enregistrer, ou à écarter |
| `version`, `migrate` | `string` ou `number`, `(old) => next` | `migrate` s'exécute quand la version enregistrée est différente |
| `debounceMs` | `number` | Attend cette durée après le dernier changement. 100 par défaut, 0 enregistre tout de suite |
| `validate` | `(saved) => boolean` | Seulement `jods/persist/local` : avec `false` ou une erreur, [rien n'est chargé](/state-persistence#validate-local) |
| `onError` | `(error) => void` | Un enregistrement a échoué, par exemple parce que le stockage est [plein](/state-persistence#error-handling), ou `migrate` a lancé une erreur. `jods/persist/local` à partir de la 4.8, les deux autres à partir de la 4.9 |

Les objets enregistrés sont [fusionnés avec votre valeur de départ](/state-persistence#merge). Sans stockage, par exemple sur un serveur, il ne fait rien.

### `persist(store, keyOrOptions?)` (`jods/persist/indexeddb`) {#persist-indexeddb}

La même chose pour IndexedDB. Il retourne une promesse : attendez-la avant de modifier le store.

```js
import { store } from "jods";
import { persist } from "jods/persist/indexeddb";

const notes = store({ list: [] });
const stop = await persist(notes, "notes", { dbName: "my-app" });
```

Il a les options ci-dessus, sauf `validate`, et deux de plus :

| Option | Type | Ce qu'elle fait |
| --- | --- | --- |
| `dbName` | `string` | La base de données. `"jods"` par défaut |
| `storeName` | `string` | L'object store dans cette base. `"persist"` par défaut. Il est créé s'il manque |

**Retourne :** une promesse de la fonction qui enregistre un changement en attente, s'arrête et ferme la base de données.

### `persist(storage, store, options?)` (`jods/persist`) {#persist-full}

La version complète, pour n'importe quel [stockage](/storage-adapters), plusieurs stores dans une clé, des clés imbriquées et un callback pour les erreurs. **Ici, le stockage vient en premier.**

```js
import { store } from "jods";
import { persist } from "jods/persist";
import { filter } from "jods/persist/filter";

const settings = store({ theme: "light", token: "" });

const stop = persist(localStorage, settings, {
  key: "app-settings",
  filter: filter({ sensitiveKeys: ["token"] }),
  onError: (error, operation) => console.error(operation, error),
});
```

[Toutes les options](/state-persistence#configuration-options) sont dans la page Persistance de l'état. Avec un stockage asynchrone, il retourne une promesse.

| Fonction | Ce qu'elle fait |
| --- | --- |
| `getPersisted(storage, key)` | Retourne les données enregistrées, sans modifier de store |
| `clearPersisted(storage, key)` | Supprime les données enregistrées et leurs copies |
| `isPersisted(store)` | Ce store est-il enregistré ? |
| `isPersistAvailable(storage)` | Peut-on écrire dans ce stockage ? |

## 🧱 Web Components

Le [guide](/guides/web-components) montre comment les utiliser ensemble.

### `JodsElement` (`jods/element`) {#jodselement}

La classe de base des composants. Quand quelque chose que `render()` a lu change, il s'exécute de nouveau, une seule fois pour plusieurs écritures.

```js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const counter = store({ count: 0 });

class XCounter extends JodsElement {
  static props = { label: "Count" };

  render({ label }) {
    return html`
      <button @click=${() => counter.count++}>${label}: ${counter.count}</button>
    `;
  }
}
XCounter.define("x-counter");
```

Appelez `define()` après la classe. Si la balise existe déjà, il ne fait rien.

**Ce que vous écrivez**

| Membre | Ce qu'il fait |
| --- | --- |
| `render(element)` | Retourne `html`, un nœud DOM ou une liste de nœuds. Il reçoit l'élément lui-même : vous pouvez donc écrire `render({ label })`. Avec `null` ou `false`, rien n'est affiché. Avec `undefined`, la page reste telle quelle : pour du code qui modifie lui-même le DOM |
| `build(root: HTMLElement \| ShadowRoot)` | S'exécute une fois, avant le premier `render()`, pour créer le DOM à la main |
| `onconnect()`, `ondisconnect()` | S'exécutent quand l'élément arrive dans la page ou la quitte |
| `onrender()` | S'exécute après chaque rendu, quand les nouveaux éléments sont dans la page. [Exemple](./guides/web-components#after-render). À partir de la 4.6 |

**Ce que vous pouvez régler**

| Membre | Ce qu'il fait |
| --- | --- |
| `static props` | Les props avec leurs valeurs de départ. Les textes, nombres et booléens peuvent aussi être des attributs : `maxItems` devient `max-items`. Pour les types, à partir de la 4.6 : `extends JodsElement<typeof MyCard.props>` |
| `static shadow` | Avec `true`, utilise un shadow root : les styles de la page n'y entrent pas. Accepte aussi les options de `attachShadow()` |
| `static styles` | Le CSS du shadow root : du texte, un `CSSStyleSheet`, ou une liste des deux. Nécessite `static shadow` |
| Champ de classe `state = store({ ... })` | État d'interface réactif par élément. Les champs ordinaires tels que `open = false` ne sont pas réactifs |

**Ce que vous pouvez utiliser**

| Membre | Ce qu'il fait |
| --- | --- |
| `root` | Le shadow root, ou l'élément lui-même |
| `signal` | Un `AbortSignal` qui prend fin quand l'élément quitte la page. Utilisez-le dans `onconnect()` ou dans un gestionnaire, pour `fetch()` et `addEventListener()` |
| `update()` | Demande un nouveau rendu |

Les champs de classe ordinaires ne sont pas réactifs. Préférez `state = store({ open: false })` pour l'état d'interface. Ou appelez `this.update()` après chaque modification d'un champ ordinaire. Utilisez `_field` ou `#field` pour la comptabilité qui ne doit pas re-render. `jods/element` avertit uniquement dans les builds de développement. L'avertissement n'apparaît que si `render()` ou `onrender()` a lu le champ, que vous lui avez ensuite affecté une valeur et qu'aucun nouveau rendu n'a eu lieu. Les modifications sur place comme `this.items.push(x)` ou `this.draft.text = "hi"` ne déclenchent aucun avertissement. L'avertissement ajoute 0 B en production. Voir [Les champs de classe ordinaires ne sont pas réactifs](./guides/web-components#own-fields-not-reactive).

### `ancestor` (`jods/element`) {#ancestor}

Trouve l'ancêtre le plus proche par constructeur ou sélecteur CSS. Contrairement à `closest()`, il traverse le Shadow DOM (`parentNode` ou `host`). Lève une erreur quand rien ne correspond. Le nœud de départ lui-même n'est pas une correspondance.

```js
import { ancestor, JodsElement } from "jods/element";

const tabs = ancestor(this, XTabs); // typé XTabs
const host = ancestor(this, "x-tabs"); // Element
```

Une correspondance par constructeur lève `<x-tab> must be inside <x-tabs>`, en utilisant `customElements.getName(Target)` ou le nom de la classe. Une correspondance par sélecteur lève `<x-foo> has no ancestor matching "div.wrap"`.

Passez `{ optional: true }` pour renvoyer `null` à la place :

```js
const tabs = ancestor(this, XTabs, { optional: true }); // XTabs | null
const host = ancestor(this, "x-tabs", { optional: true }); // Element | null
```

- **Les booléens de `static props` suivent les attributs booléens HTML.** Un attribut absent signifie `false`. Ainsi, `static props = { enabled: true }` passe à `false` au montage si l'attribut est absent. Mettez les booléens à `false` par défaut, et utilisez un nom positif quand l'attribut est présent, comme `disabled: false` ou `open: false`.
- **Les listes et les objets de `static props`** sont partagés par tous les éléments. Mettez-en un nouveau, `this.items = [...this.items, item]`, ou utilisez un store : `state = store({ items: [] })`.
- **En développement,** jods signale les erreurs courantes dans la console.

### 📄 `html` / `render` (`jods/html`)

Du HTML dans votre JavaScript. Seul ce qui a changé est mis à jour dans la page. Retournez-le depuis `render()` dans un `JodsElement`, ou placez-le où vous voulez avec `render(container, …)`. C'est le choix habituel pour qui écrit des composants à la main.

`@submit` empêche la page de se recharger, sauf si le formulaire a un `action` ou une `method`.

```js
import { html, render } from "jods/html";

const view = () => html`
  <div class="card ${counter.count > 0 ? "on" : ""}">
    <button @click=${() => counter.count++}>+</button>
    <b>${counter.count}</b>
  </div>
`;
render(document.body, view());
```

`html` retourne `{ strings, values }` (`HtmlResult`). `render(container, result)` monte une fois et met à jour les zones d'insertion lorsque le même template du site d'appel est réutilisé. Prend en charge les trous d'enfants, les attributs de valeur entière et partiels, `?boolean`, `.property` et `@event`. Les tableaux d'enfants sont positionnels, sauf si le premier élément du template de la ligne a `key=${id}` : chaque ligne garde alors ses nœuds DOM lors d'un réordonnancement, d'une insertion ou d'une suppression. Navigateur uniquement. Voir le [guide Web Components](/guides/web-components) pour les mises en garde (éléments de texte brut, contenu de `<template>`, marqueurs de commentaire, Trusted Types).

Un serveur envoie le HTML que dessine `render()` ? Importez les mêmes `html` et `render` depuis `jods/html/hydrate`. Le premier dessin garde les éléments déjà présents. [Ce qui doit être identique](./guides/web-components-reference#static-hydrate)

Dans un handler écrit dans le template, `event` n'a pas besoin de type en TypeScript (à partir de la 4.6) : `@input=${(event) => (form.name = event.target.value)}`. Ce que vous lisez dans l'événement n'est pas vérifié, sauf si vous lui donnez un type : `(event: KeyboardEvent) => …`. Une fonction pour une propriété, comme `.format=${…}`, a besoin de ses propres types.

### 🧷 `h` (`jods/h`) {#h}

Crée un élément HTML. Préférez ceci quand le bundle doit rester petit : avec votre store, cela fait 5,15 ko, contre 8,33 ko pour `jods/html`. Les agents de code devraient choisir `jods/h` par défaut. Gardez les champs et boutons dans `build()`, sinon ils perdent le focus à chaque rendu.

```js
import { h } from "jods/h";

h("button", { type: "button", onclick: () => counter.count++ }, "+");
h("p", null, "Sans props, seulement du texte");
```

| Dans le deuxième argument | Ce que cela fait |
| --- | --- |
| `onclick: fn` | Écoute un événement. Le nom est en minuscules |
| `".value": "b"` | Définit une propriété, une fois les enfants en place |
| `class: "card"` | Tout le reste est un attribut |

Les enfants `null`, `undefined`, `true` ou `false` sont ignorés. Ne donnez jamais le texte d'autres personnes à `.innerHTML` ni à un `onclick` entre guillemets.

### `reconcileList` (`jods/list`)

Utilitaire facultatif de listes avec clé. Importez-le depuis `jods/list`.

```js
import { reconcileList } from "jods/list";

reconcileList(
  ul,
  todos.items,
  item => item.id,
  (item, _index, node) => {
    const li = node ?? document.createElement("li");
    if (li.textContent !== item.text) li.textContent = item.text;
    return li;
  }
);
```

Seulement pour un DOM fait à la main. Avec `html`, utilisez `key=${item.id}`.

- `ul` ne doit contenir que ces lignes.
- La dernière fonction reçoit la ligne qui existe déjà pour cette clé, ou rien. Elle retourne la ligne : un élément ou un nœud de texte.
- Les lignes gardent leur focus et ce qui a été saisi quand l'ordre change. Un élément sans clé, ou avec une clé en double, est ignoré.

## 🔎 Conseils en développement {#development-hints}

À partir de la version 4.6, `jods`, `jods/element` et `jods/persist/local` préviennent dans la console quand un appel ne ferait rien et ne dirait rien. Chaque conseil nomme le bon appel et n'apparaît qu'une fois.

| Appel | Conseil |
| --- | --- |
| `store([1, 2])`, `store(() => ({ ... }))`, `store("x")` | Donnez un objet avec des clés : `store({ items: [...] })` |
| `total.value` sur un `computed()` | `total()`, ou `store.total` |
| `view.rows` sur `const view = computed(() => ({ rows }))`, qui vaut undefined (à partir de la 4.9.1) | `view().rows`, ou `store.view.rows` |
| `onUpdate(s.items, ...)` | Passez le store lui-même |
| `persist("todos", s)` de `jods/persist/local`, qui lève une erreur | `persist(s, "todos")` |
| `persist(localStorage, [a, b])`, quand les deux stores ont une clé avec des valeurs différentes (à partir de la 4.9) | Un autre nom pour la clé dans un des stores, ou un `persist()` pour chaque store, avec sa propre `key` |
| `render()` qui renvoie une liste de templates ou du HTML en texte | Renvoyez ``html`...` `` |
| `define("my-app", () => ...)` | Une classe : `class MyApp extends JodsElement` |
| `${total}` dans un template, qui affiche le code de la fonction | `${total()}` |
| Un bouton dans un formulaire sans `@submit` qui a rechargé la page | `type="button"`, ou `@submit` |
| `onUpdate(s, state => ...)`, une fonction avec des arguments (à partir de la 5.0) | Lisez dans le store : `onUpdate(s, () => s.count)` |
| Un abonné qui change ce qu'il lit, à chaque exécution (à partir de la 5.0) | Ne l'écrivez que s'il doit changer |
| Un champ propre ordinaire que `render()` ou `onrender()` a lu, puis écrit sans re-render | `[jods/element] <x-toggle> XToggle.open changed and nothing re-rendered. Own fields are not reactive, and neither are in-place changes to an array or object. This warning only detects assignments to the field itself. Use state = store({ open: ... }) and this.state.open. For bookkeeping, use _open or #open.` |

Les versions publiées ne contiennent rien de tout cela. Vite (`vite dev`) et webpack (`mode: "development"`) chargent les conseils d'eux-mêmes. Avec Node, lancez `node -C development app.js`. Sans bundler, importez `dist/index.dev.js` et `dist/element.dev.js`. L'avertissement sur les champs propres ajoute 0 B en production.

## 🔌 Intégration aux frameworks {#framework-integration}

### ⚛️ React et Preact (`jods/react`, `jods/preact`) {#react}

Depuis `jods/react`, `const state = useJods(store)` retourne l'état. Sans sélecteur, le composant ne se rend à nouveau que lorsqu'une valeur qu'il a lue a changé. Les clés imbriquées suivent la même règle que `computed()` et `onUpdate()`. Lire `state.user.name` ne rend pas à nouveau quand `user.age` change. Remplacer `user` le fait. Prendre `state.user` sans lire une clé à l'intérieur ne suit pas `user.name = "Ash"`. `Object.keys(state.user)`, `"age" in state.user` et `{ ...state.user }` suivent les clés string ajoutées ou supprimées. Les clés Symbol ne comptent pas. Voir [Clés Symbol](#store). Seules les lectures pendant le rendu comptent. Une lecture dans un effet ou un gestionnaire de clic ne compte pas.

`useJods(store, selector)` se rend à nouveau lorsque la valeur sélectionnée change. Avec `(s) => s.user`, une écriture sur place comme `user.age = 2` rend à nouveau le composant. Une écriture sur une clé sans rapport ne le fait pas.

Depuis `jods/preact`, `useJods(store)` retourne l'état et suit les mêmes règles que React sans sélecteur. `useJods` de Preact n'a pas de sélecteur.

Dans React et Preact, `json(state)` avec la valeur de `useJods()` lit tout, donc le composant se rend à nouveau après tout changement, même imbriqué. Ne l'utilisez que si c'est ce que vous voulez.

Lisez-y les valeurs, et écrivez dans le store :

```jsx
import { store } from "jods";
import { useJods } from "jods/react"; // ou "jods/preact"

const counter = store({ count: 0 });

function Counter() {
  const { count } = useJods(counter);
  return <button onClick={() => counter.count++}>{count}</button>;
}
```

`usePersist(storage, store, options?)` lance le [`persist()`](#persist-full) complet après le premier rendu et retourne `{ isLoading, error, clear }`. Voir [React et Preact](/state-persistence#framework-integration), et [plus sur les deux hooks](/guides/framework-integrations). Dans [React Router et Remix](/guides/remix-react-router), vous utilisez les deux mêmes.

## 📡 Données de l'extérieur

### 🔗 `sync(to, store)` (`jods/live`) {#live}

Tient un store à jour avec un appareil, d'autres onglets et un serveur. Le guide [Enregistrer et partager](/guides/save-and-share) montre tout, avec les règles pour les données partagées.

```js
import { sync, saved } from "jods/live";

sync(saved("list"), list); // cet appareil et ses onglets
const server = sync("/live", list); // tous les autres
```

`to` est l'un de ceux-ci :

- **Une adresse**, `"/live"` ou `"wss://example.com/live"`. Il se reconnecte tout seul.
- **`saved(key, storage?)`** : `localStorage`, ou le stockage que vous donnez.
- **Un `BroadcastChannel` ou un `MessagePort`** : d'autres fenêtres et workers.
- **Une fonction qui ouvre une connexion**, par exemple `() => new WebSocket(url, "v2")`.

Il rend une fonction qui y met fin. Avec un serveur, cette fonction a aussi `open` (y a-t-il une connexion ?) et `waiting` (combien de changements le serveur n'a pas encore). `render()` et `onUpdate()` suivent les deux.

**Sur le serveur**, depuis `jods/live/server` :

- **`serve(socket, store, options?)`** pour chaque page qui se connecte. `options.canWrite(path, value)` dit quels changements elle peut faire. Une promesse ou une erreur compte comme non. `options.onError(error)` reçoit ces erreurs, à la place de la console.
- **`file(path)`** garde le store dans un fichier : `sync(file("list.jsonl"), list)`, avant le premier `serve()`. Si le fichier ne peut pas être écrit, il lève une erreur : le serveur s'arrête, et aucun changement n'est perdu en silence.

### `stream(source, store, options?)` (`jods/stream`) {#stream}

Place dans un store les messages d'une source : un `WebSocket`, un `EventSource`, un `BroadcastChannel`, un itérable asynchrone ou une fonction. Retourne une fonction qui l'arrête.

```js
import { store } from "jods";
import { fromLineStream, stream } from "jods/stream";

const chat = store({ messages: [] });
const stop = stream(new WebSocket("wss://chat.example.com"), chat, {
  into: "messages",
  transform: event => JSON.parse(event.data),
});

// Un objet JSON par ligne, depuis fetch()
const response = await fetch("/api/events");
stream(fromLineStream(response.body), chat, { into: "messages" });
```

Voir [Streaming](/streaming).

### 🔄 `sync(socket, store, options?)` (`jods/sync`) {#sync}

Garde un store identique dans plusieurs onglets ou sur plusieurs ordinateurs. Voir [Synchroniser un store](/sync/framework-integration) et [ses options](/sync/api-reference). Quand deux personnes modifient le même champ ou texte en même temps, ou modifient hors ligne puis se reconnectent, voir [Yjs + Jods](/guides/yjs-crdt).

### 🧪 `j` (`jods/zod`) {#zod}

[Zod](/zod-integration) sous un nom plus court : `j.object({ … })`. Installez aussi `zod`.

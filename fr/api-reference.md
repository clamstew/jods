# 📚 🐿️ 🦆 Référence de l'API

> Toutes les fonctions de jods, par import. C'est votre première fois ? Commencez par le [démarrage rapide](/tutorials/quickstart).

| Import | Ce qu'il contient |
| --- | --- |
| `jods` | [`store`](#store), [`computed`](#-computedfn), [`onUpdate`](#onupdate), [`json`](#-jsonstore), [`flush`](#flush) |
| `jods/diff` | [`diff`](#diff) |
| `jods/html`, `jods/h`, `jods/element`, `jods/list` | [Web Components](#jodselement) |
| `jods/web` | [Un seul import](#web) pour un composant : `jods`, `jods/element` et `jods/html` |
| `jods/history`, `jods/batch` | [Annuler](#history), et [des changements dont la ligne suivante a besoin](#batch) |
| `jods/react`, `jods/preact` | [Hooks](#framework-integration) |
| `jods/live`, `jods/live/server` | [Enregistrer et partager](#live) |
| `jods/stream` | [Des événements vers un store](#stream) |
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

**Les dates, les `Map`, les `Set` et les instances de classes** peuvent être dans un store, mais un changement à l'intérieur ne met pas la page à jour. Mettez-en un nouveau : `s.tags = new Set([...s.tags, "red"])`. Les listes et les objets simples n'ont pas besoin de cela, et restent tels quels une fois enregistrés. Les objets gelés, par exemple ceux d'Immer ou d'Apollo Client, peuvent aussi être modifiés dans un store : il en prend une copie, et un getter y devient sa valeur. Avec Immer, donnez-lui aussi une copie : `s.rows = produce(json(s.rows), ...)`. Sinon, il gèle ce qui est dans le store.

**Les clés Symbol** servent à vos propres notes. En changer une n'est pas un changement du store : personne n'est prévenu, et `json()` l'omet. Un store imbriqué sous une clé Symbol garde ses propres lecteurs.

En TypeScript, les types viennent des valeurs de départ. Pour une liste vide, dites ce qu'elle contiendra : `store({ items: [] as Item[] })`. `StoreData<T>` est le type de l'état avec les clés `computed()` comme valeurs simples.

`structuredClone()` et `postMessage()` n'acceptent pas une ligne d'un store. Donnez-leur `json(row)`.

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

// Quand vous n'en avez plus besoin : stop()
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
- **Il ne suit que ce qu'il a lu.** Prendre `counter.user` sans lire une clé à l'intérieur n'entend pas `counter.user.name = "Ash"`. Lisez les clés dont vous avez besoin, ou ne lisez rien pour entendre chaque changement. [Ce qu'il faut changer depuis la 5.x](https://jods.run/fr/upgrading.md#from-version-5)
- **Une exécution qui ne lit rien suit tout le store.** Un callback qui revient tôt, ou qui lève une erreur avant de lire, entend encore les écritures suivantes. En version 6, une exécution plus tardive de ce genre gardait les clés qu'elle avait lues avant.
- **Pour voir ce qui a changé,** gardez le dernier `json()`, comme dans [cet exemple](/examples#-basic-usage).
- **Une erreur dans un callback** n'arrête ni les autres, ni le code qui a fait le changement. Elle est dans la console.
- **Quelque chose qui n'est pas un store :** le callback s'exécute une fois. S'il lève une erreur, `onUpdate()` la lève tout de suite. La version 6 enregistrait l'erreur à la place.
- **Les abonnés qui s'écrivent entre eux** s'arrêtent après 100 tours dans un flush et affichent un console.error.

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
| `throttleMs` | Une seule étape pour tous les changements dans cette durée, comptée à partir du premier. Sans elle, [un tour est une étape](https://jods.run/fr/time-travel-debugging.md#steps), et le texte saisi est une seule étape |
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

### 🔋 `batch(fn)` (`jods/batch`) {#batch}

Exécute `fn`. Quand il a fini, tout le monde est prévenu de ses changements et la page est dessinée. [`flush()`](#flush) après les changements fait la même chose. Vous n'avez besoin d'aucun des deux pour que plusieurs écritures comptent pour une seule : c'est déjà le cas. Retourne ce que `fn` retourne.

```js
import { store } from "jods";
import { batch } from "jods/batch";

const user = store({ first: "Pip", last: "Hazel" });

batch(() => {
  user.first = "Ash";
  user.last = "Pond";
});
```

`beginBatch()` et `commitBatch()` font la même chose en deux appels. Voir [Mises à jour par lots](/batch).

### 🌍 `i18n(settings, languages)` (`jods/i18n`) {#i18n}

Seule la langue est dans le store. Quand `locale` change, tout ce qui a appelé `t()` est redessiné. `es: () => import("./locales/es.json")` charge une langue quand quelqu'un la demande. La première sert quand un texte manque.

```js
import { store } from "jods";
import { i18n } from "jods/i18n";

const settings = store({ locale: "en" });
const t = i18n(settings, {
  en: { hello: "Hello, {name}!" },
  es: { hello: "¡Hola, {name}!" },
});

t("hello", { name: "Ada" }); // "Hello, Ada!"
t.currency(19.99, "USD"); // "$19.99"
```

`t` a aussi `number`, `date`, `relativeTime` et `list`. Voir [Localisation](/i18n).

## 💾 Enregistrer et partager {#live}

Depuis `jods/live` pour un store sur cet appareil, et pour un store partagé. Pour le serveur, depuis `jods/live/server`. Le guide [Enregistrer et partager](/guides/save-and-share) montre tout, avec les règles pour les données partagées.

```js
import { persist } from "jods/live";

persist(settings, "settings"); // cet appareil et ses onglets
```

```js
import { persist, sync } from "jods/live";

persist(list, "list"); // cet appareil et ses onglets, aussi ce que le serveur n'a pas encore
const server = sync(list, "/live"); // tous les autres
```

### `persist(store, key, storage?, onError?)` {#persist}

Garde un store sur cet appareil. Ce qui était enregistré est là avant que la fonction rende la main, et ensuite chaque changement est enregistré. Un changement fait juste avant que la page soit masquée est enregistré. Un changement fait pendant la lecture de ces lignes enregistrées, y compris quand la page revient du cache, est gardé. Les onglets avec la même `key` se suivent. `storage` est `localStorage`, ou `sessionStorage` si vous le donnez. `onError` est `onError?: (error: Error) => void`. À l'exécution, il reçoit toujours un `Error` quand une ligne enregistrée est abîmée. Si la copie elle-même ne peut pas être écrite, il reçoit d'abord cet `Error` d'écriture, puis l'`Error` de la ligne abîmée. Si `onError` lève une erreur, les autres lignes enregistrées se chargent quand même.

`jods/live` enregistre chaque changement à part, sous des clés qui commencent par `jods:`, pour que `sync()` puisse l'envoyer plus tard. Si une ligne enregistrée est abîmée, `persist()` copie d'abord cette ligne sous `<key>.backup`, puis la signale par `onError`. La clé de la copie est la clé de persist plus `.backup`, sans le préfixe `jods:`. Lisez-la avec `localStorage.getItem("todos.backup")` quand la clé de persist est `"todos"`. Seule la première copie est gardée. Cela couvre le JSON mauvais, et le JSON qui n'est pas une ligne enregistrée, y compris `{}`, une liste `ops` mauvaise, un `done` qui n'est pas une liste, et `{"of":123}`. Une ligne abîmée est copiée dès que l'appliquer échoue, y compris une ligne comme `{"all":1,"ops":0}`. `persist()` n'écrit pas par-dessus la ligne abîmée tant que rien n'a changé. Si la copie elle-même ne peut pas être écrite, `onError` reçoit d'abord cet `Error` d'écriture, puis l'`Error` de la ligne abîmée, et la ligne abîmée reste. Les changements suivants sont encore enregistrés. Une ligne abîmée venue d'un autre onglet est copiée et signalée de la même façon, et ne lève pas d'erreur.

Elle rend une fonction qui l'arrête. Son `open` vaut `false` tant que le stockage est plein ou bloqué, et `render()` et `onUpdate()` le suivent. Il n'y a pas d'options : [ce qui ne doit pas être enregistré](/guides/save-and-share#on-this-device) va dans un store à part.

### `sync(store, to)` {#sync}

Partage un store. `to` est l'un de ceux-ci :

- **Une adresse**, `"/live"` ou `"wss://example.com/live"`, d'un serveur qui utilise `serve()`. La connexion se rouvre toute seule.
- **Une fonction qui ouvre une connexion**, par exemple `() => new WebSocket(url, "v2")`. Ce qu'elle rend a besoin de `send(text)`, de `close()` et des événements `open`, `message` et `close`, comme un `WebSocket`.
- **Un `BroadcastChannel` ou un `MessagePort`** : d'autres fenêtres et workers, sans serveur.

Elle rend une fonction qui l'arrête. Avec un serveur, cette fonction a aussi `open` (y a-t-il une connexion ?) et `waiting` (combien de changements le serveur n'a pas encore). `render()` et `onUpdate()` suivent les deux.

### Sur le serveur {#serve}

- **`persist(store, path)`** garde le store dans un fichier : `persist(list, "list.jsonl")`, avant le premier `serve()`. Si le fichier ne peut pas être écrit, elle lève une erreur : le serveur s'arrête et aucun changement ne se perd sans un mot. Là où il n'y a pas de fichiers, elle accepte un objet avec `postMessage(text)` et `addEventListener()` qui garde des lignes : [un exemple](/guides/save-and-share#where-it-runs).
- **`serve(store, socket, options?)`** pour chaque page qui se connecte. `options.canWrite(path, value)` dit quels changements elle peut faire. Une Promise ou une erreur comptent comme un non. `options.onError(error)` reçoit ces erreurs, à la place de la console.

## 🧱 Web Components

Le [guide](/guides/web-components) montre comment les utiliser ensemble.

### Un seul import (`jods/web`) {#web}

`jods/web` contient tout ce qu'ont `jods`, `jods/element` et `jods/html` : un fichier de composant n'a donc besoin que d'un import. Ce sont les mêmes fonctions, et le bundle ne grossit pas. À partir de 7.0.

```js
import { define, html, JodsElement, store } from "jods/web";
```

Annuler, enregistrer et partager gardent leurs propres entrées : `jods/history` et `jods/live`. Avec `jods/h` au lieu de `jods/html`, et sans bundler, prenez ces entrées : le navigateur chargerait les deux.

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

**Sans classe**, pour un composant qui ne fait qu'afficher quelque chose : `define(name, render)`, ou `define(name, props, render)`. La fonction est son `render()`, et `props` sont ses `static props`. [Exemple](https://jods.run/fr/guides/web-components.md#without-a-class). À partir de 7.0.

```js
import { define } from "jods/element";

define("x-count", { label: "Count" }, ({ label }) => html`<p>${label}: ${counter.count}</p>`);
```

**Ce que vous écrivez**

| Membre | Ce qu'il fait |
| --- | --- |
| `render(element)` | Retourne `html`, un nœud DOM ou une liste de nœuds. Il reçoit l'élément lui-même : vous pouvez donc écrire `render({ label })`. Avec `null` ou `false`, rien n'est affiché. Avec `undefined`, la page reste telle quelle : pour du code qui modifie lui-même le DOM |
| `build(root: HTMLElement \| ShadowRoot)` | S'exécute une fois, avant le premier `render()`, pour créer le DOM à la main |
| `onconnect()`, `ondisconnect()` | S'exécutent quand l'élément arrive dans la page ou la quitte |
| `onrender()` | S'exécute après chaque rendu, quand les nouveaux éléments sont dans la page. [Exemple](https://jods.run/fr/guides/web-components.md#after-render). À partir de la 4.6 |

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

Les champs de classe ordinaires ne sont pas réactifs. Préférez `state = store({ open: false })` pour l'état d'interface. Ou appelez `this.update()` après chaque modification d'un champ ordinaire. Utilisez `_field` ou `#field` pour la comptabilité qui ne doit pas re-render. `jods/element` avertit uniquement dans les builds de développement. L'avertissement n'apparaît que si `render()` ou `onrender()` a lu le champ, que vous lui avez ensuite affecté une valeur et qu'aucun nouveau rendu n'a eu lieu. Les modifications sur place comme `this.items.push(x)` ou `this.draft.text = "hi"` ne déclenchent aucun avertissement. L'avertissement ajoute 0 B en production. Voir [Les champs de classe ordinaires ne sont pas réactifs](https://jods.run/fr/guides/web-components.md#own-fields-not-reactive).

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
import { onUpdate, store } from "jods";
import { html, render } from "jods/html";

const counter = store({ count: 0 });

const view = () => html`
  <div class="card ${counter.count > 0 ? "on" : ""}">
    <button @click=${() => counter.count++}>+</button>
    <b>${counter.count}</b>
  </div>
`;
onUpdate(counter, () => render(document.body, view())); // now, and after each change
```

`html` retourne `{ strings, values }` (`HtmlResult`). `render(container, result)` monte une fois et met à jour les zones d'insertion lorsque le même template du site d'appel est réutilisé. Prend en charge les trous d'enfants, les attributs de valeur entière et partiels, `?boolean`, `.property` et `@event`. Les tableaux d'enfants sont positionnels, sauf si le premier élément du template de la ligne a `key=${id}` : chaque ligne garde alors ses nœuds DOM lors d'un réordonnancement, d'une insertion ou d'une suppression. Navigateur uniquement. Voir le [guide Web Components](/guides/web-components) pour les mises en garde (éléments de texte brut, contenu de `<template>`, marqueurs de commentaire, Trusted Types).

Un serveur envoie le HTML que dessine `render()` ? Importez les mêmes `html` et `render` depuis `jods/html/hydrate`. Le premier dessin garde les éléments déjà présents. [Ce qui doit être identique](https://jods.run/fr/guides/web-components-reference.md#static-hydrate)

Dans un handler écrit dans le template, `event` n'a pas besoin de type en TypeScript (à partir de la 4.6) : `@input=${(event) => (form.name = event.target.value)}`. Le handler voit tous les événements qu'un élément HTML déclenche, donc `event.key`, `event.deltaY`, `event.touches`, `event.clipboardData`, `event.newState`, `event.propertyName` et `event.animationName` compilent, et une faute comme `event.preventDefualt()` est une erreur. `event.target` est `any`, donc `event.target.value` compile encore. Une fonction pour une propriété, comme `.format=${…}`, a besoin de ses propres types.

### 🧷 `h` (`jods/h`) {#h}

Crée un élément HTML. Préférez ceci quand le bundle doit rester petit : avec votre store, cela fait 4,00 ko, contre 7,35 ko pour `jods/html`. Les agents de code devraient choisir `jods/h` par défaut. Gardez les champs et boutons dans `build()`, sinon ils perdent le focus à chaque rendu.

```js
import { store } from "jods";
import { h } from "jods/h";

const counter = store({ count: 0 });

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

`jods`, `jods/element` et `jods/live` préviennent dans la console quand un appel ne ferait rien et ne dirait rien. Chaque conseil nomme le bon appel et n'apparaît qu'une fois.

| Appel | Conseil |
| --- | --- |
| `store([1, 2])`, `store(() => ({ ... }))`, `store("x")` | Donnez un objet avec des clés : `store({ items: [...] })` |
| `total.value` sur un `computed()` | `total()`, ou `store.total` |
| `view.rows` sur `const view = computed(() => ({ rows }))`, qui vaut undefined (à partir de la 4.9.1) | `view().rows`, ou `store.view.rows` |
| `onUpdate([1, 2], ...)` | Passez le store lui-même |
| `persist("todos", s)` ou `sync("/live", s)`, qui lèvent une erreur | Le store vient en premier : `persist(s, "todos")` |
| `ui.open = board.cards[0]`, avec la carte dans deux stores, et un changement dedans | Gardez seulement l'`id` dans l'autre store : seul le store par lequel vous écrivez apprend le changement |
| Une nouvelle ligne avec l'`id` 4 dans une liste partagée | `id: crypto.randomUUID()` : quelqu'un d'autre peut donner le 4 à une autre ligne au même moment |
| `render()` qui renvoie une liste de templates ou du HTML en texte | Renvoyez ``html`...` `` |
| `define("my-app", () => ..., { size: 40 })`, ou `JodsElement.define("my-app", () => ...)` | Les props viennent avant la fonction : `define("my-app", { size: 40 }, ({ size }) => ...)`, avec `define` de `jods/element` |
| `${total}` dans un template, qui affiche le code de la fonction | `${total()}` |
| Un bouton dans un formulaire sans `@submit` qui a rechargé la page | `type="button"`, ou `@submit` |
| `onUpdate(s, state => ...)`, une fonction avec des arguments (à partir de la 5.0) | Lisez dans le store : `onUpdate(s, () => s.count)` |
| Un abonné qui change ce qu'il lit, à chaque exécution (à partir de la 5.0) | Ne l'écrivez que s'il doit changer |
| Un champ propre ordinaire que `render()` ou `onrender()` a lu, puis écrit sans re-render | `[jods/element] <x-toggle> XToggle.open changed and nothing re-rendered. Own fields are not reactive, and neither are in-place changes to an array or object. This warning only detects assignments to the field itself. Use state = store({ open: ... }) and this.state.open. For bookkeeping, use _open or #open.` |

Les versions publiées ne contiennent rien de tout cela. Vite (`vite dev`) et webpack (`mode: "development"`) chargent les conseils d'eux-mêmes. Avec Node, lancez `node -C development app.js`. Sans bundler, importez `dist/index.dev.js` et `dist/element.dev.js`. L'avertissement sur les champs propres ajoute 0 B en production.

Les avertissements de `jods/html`, `jods/element` et `jods/web` demandent que le bundler résolve la condition d'export `development`. Le serveur de développement de Vite le fait. `vite build --mode development` seul résout encore la production ; il faut `NODE_ENV=development`.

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

Pour enregistrer un store, appelez [`persist()`](#persist) à côté de lui. Il n'y a pas de hook pour cela. [Plus sur `useJods`](/guides/framework-integrations), aussi avec [React Router et Remix](/guides/remix-react-router).

## 📡 Données de l'extérieur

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

### 🧪 `j` (`jods/zod`) {#zod}

[Zod](/zod-integration) sous un nom plus court : `j.object({ … })`. Installez aussi `zod`.

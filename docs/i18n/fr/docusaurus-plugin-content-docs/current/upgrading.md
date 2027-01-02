---
title: Passer à la version 7
description: Ce qu'il faut changer pour passer une application à jods 7
---

# Passer à la version 7 {#upgrading-to-version-7}

```bash
npm install jods@7
```

Presque tout le code de la version 6 marche tel quel. Deux choses sont différentes :

- **Un store n'est que ses données.** `todos.subscribe()` et `todos.getState()` n'existent plus.
- **Qui écoute l'apprend une fois, quand votre code a fini.** En version 6, chaque affectation appelait les abonnés avant que la ligne suivante s'exécute.

## Depuis la version 6 {#from-version-6}

Ceux-ci lèvent une erreur, et TypeScript les montre :

| Vous écrivez | Écrivez à la place |
| --- | --- |
| `todos.subscribe(fn)` | `onUpdate(todos, fn)` |
| `todos.subscribe(fn, { skipInitialCall: true })` | `onUpdate(todos, fn)`, et [sautez la première exécution](#skip-first) vous-même |
| `todos.getState()` | `json(todos)`. C'est une copie, et un `Date` en sort comme texte. Lisez-le dans le store, `todos.due` |
| `createDebugger()` de `jods/react` | Rien. Il ne dessinait qu'un `<div>` vide. Pour avancer et reculer dans les changements, utilisez [`history()`](./time-travel-debugging) |

```js
// version 6
todos.subscribe(() => console.log(todos.count));
```

```js
// 7.0
import { onUpdate } from "jods";
onUpdate(todos, () => console.log(todos.count));
```

`onUpdate(plain, fn)` exécute `fn` une fois. Si `fn` lève une erreur, `onUpdate()` la lève tout de suite. La version 6 enregistrait l'erreur à la place. Passez un store de `store({ ... })`.

```js
// version 6 : enregistre l'erreur
onUpdate({ count: 0 }, () => {
  throw new Error("no");
});
```

Une exécution plus tardive de `onUpdate()` qui ne lit rien suit tout le store. En version 6, elle gardait les clés de l'exécution d'avant.

```js
// 7.0
import { flush, onUpdate, store } from "jods";

const todos = store({ a: 0, b: 0 });
let paused = false;
let runs = 0;
onUpdate(todos, () => {
  runs++;
  if (paused) return;
  void todos.a;
});
paused = true;
todos.a = 1;
flush();
todos.b = 1; // exécute le callback
flush();
```

### Ceux-ci ne donnent pas d'erreur {#no-error}

| Vous avez | Ce qui change en 7.0 |
| --- | --- |
| Une ligne qui a besoin de ce qu'un abonné a fait pour la ligne d'avant | L'abonné ne s'est pas encore exécuté. Appelez `flush()` de `jods` entre les deux. Il exécute tous les abonnés et dessine tous les éléments tout de suite. Ce sont les tests qui en ont le plus besoin |
| `todos.count = 1; stop();` | L'abonné n'apprend plus ce changement. S'il doit l'apprendre, appelez `flush()` avant `stop()` |
| `try { todos.count = 1 } catch …`, pour une erreur dans un abonné | L'affectation ne la lève plus. Elle est dans la console, et les autres abonnés s'exécutent |
| Deux abonnés qui écrivent ce que l'autre lit | S'arrête après 100 tours dans un flush, partagés par ces abonnés, et affiche un console.error. Dans la version 6, ils s'arrêtaient sans message |
| Une exécution de `onUpdate()` qui ne lit rien, comme dans `if (paused) return` | Elle suit tout le store, donc une écriture plus tard l'exécute encore. En version 6, une exécution plus tardive de ce genre gardait les clés qu'elle avait lues avant |
| `store = todos` ou `stores = [todos]` dans un élément | Supprimez-le. Un élément suit ce que lit son `render()` |
| Une variable ordinaire dans `render()`, comme dans `if (!ready) return null` | Si `render()` ne lit rien dans un store, rien ne le redessine. Mettez `ready` dans un store, ou appelez `this.update()` |
| Un `render()` qui écrit une clé du store qu'il a lue, pose un attribut observé, ou appelle `this.update()` | Il peint au plus 3 fois. En version 6, il peignait une fois. En développement, une clé du store que `render()` écrit affiche `[jods] render() changes "n", which it also reads, each time it runs. It ran twice and then stopped, so it has not seen its last change. Write it only when it has to change.` |
| Un `render()` qui continue de demander à dessiner | Il peint au plus 3 fois. En version 6, il s'arrêtait après 8 peintures, et la console affichait `[jods/element] render spin cap`. La version 7 n'avertit pas en production. La build de développement affiche `[jods] render() asks for a new drawing each time it runs: with this.update(), or by setting an attribute of observedAttributes. It ran twice and then stopped.` |
| `store = other`, avec un store d'une autre bibliothèque | Il n'est plus suivi. [Écoutez-le vous-même](#other-store) |
| `static hydrate = true` | Supprimez-le. Avec `html` de `jods/html/hydrate`, chaque élément reprend le HTML qui est là |
| Un attribut composé dans `jods/html`, comme `class="row ${names}"` | Les objets, tableaux et Dates de cet attribut gardent leur dernier texte. Une Date changée sur place met maintenant l'attribut à jour. Si quelque chose hors de jods change `class` et que le tableau lié n'a pas changé, jods ne remet plus la classe |
| Un Symbol utilisé comme texte dans `jods/html` | Il s'affiche comme `Symbol(description)` au lieu de lever une erreur |
| `batch()`, pour que les abonnés s'exécutent une fois | Plus nécessaire pour cela. Nouveau : quand il a fini, la page est dessinée aussi. Utilisez-le là où la ligne suivante a besoin de la nouvelle page, par exemple pour mettre le focus sur un nouveau champ |
| `batch(store, fn)` et `beginBatch(store)` | `batch(fn)` et `beginBatch()`. L'argument du store a disparu |
| `useJods()` ou `onUpdate()` qui lit un élément d'une liste | Il s'exécute quand n'importe quelle place de cette liste change, donc un peu plus souvent |
| `jobs.shift() === job`, ou `structuredClone(jobs.shift())` | Ce que renvoient `shift()`, `pop()` et `splice()` fait toujours partie du store, comme `jobs[0]`. Vous pouvez le modifier et le remettre. Comparez un `id`, et prenez `json(row)` pour une copie |
| `store()` avec un Proxy imbriqué dont les pièges lèvent une erreur | Dans la compilation de production, `store()` revient. L'erreur vient du premier usage du store |

En production, `store()` copie les propriétés de la racine et attend le premier usage pour inspecter l'état imbriqué tel qu'il est alors. Une lecture, une écriture, la liste des clés, `in`, `onUpdate()`, `json()` et un `batch()` qui utilise le store comptent comme cet usage. Les erreurs de lecture des propriétés de la racine se produisent encore dans `store()`. Si l'inspection lève une erreur, une lecture, une écriture, la liste des clés, `in`, `onUpdate()`, `json()` ou un `batch()` qui utilise le store lèvent cette erreur jusqu'à ce que l'état puisse être inspecté. Le store ne fonctionne jamais à moitié initialisé. Quand l'inspection réussit, les parties gelées ou scellées sont copiées et les stores imbriqués sont reliés. Les getters des index d'un tableau, et des objets gelés ou scellés, s'exécutent au premier usage ; les getters des autres objets ne s'exécutent pas. Quand jods s'exécute depuis le code source, `store()` avertit d'une valeur imbriquée que JSON ne peut pas garder, comme un `Map` ou un `Set`, et ne lève pas d'erreur pour cette valeur. Un piège imbriqué, ou un index de tableau que le contrôle lit, peut lever une erreur, et alors `store()` lève cette erreur. Les compilations de développement publiées (`dist/*.dev.js` et `dist/*.dev.cjs`) de `jods` et `jods/web` exécutent le même contrôle avant de créer le store. Elles avertissent, et ne lèvent pas d'erreur pour un `Map` ou un `Set`. Si ce contrôle lève une erreur, la compilation de développement ignore l'erreur et crée le store. Les compilations de production n'incluent pas le contrôle et n'avertissent pas.

Dans la compilation de développement, `store()` regarde le nouveau store, et ce regard est le premier usage. Si l'inspection lève une erreur, ce regard ne la relève pas.

Avant, dans la version 6, `store()` revenait, et lire une autre clé n'inspectait pas le Proxy imbriqué. Lister ses clés, si :

```js
const rows = new Proxy({ a: 1 }, {
  ownKeys() { throw new Error("bad rows"); },
});
const todos = store({ rows, count: 0 });
todos.count; // 0
Object.keys(todos.rows); // lève une erreur
```

En 7.0, la compilation de production inspecte à la première lecture :

```js
const rows = new Proxy({ a: 1 }, {
  ownKeys() { throw new Error("bad rows"); },
});
const todos = store({ rows, count: 0 });
todos.count; // lève une erreur
```


Une exécution qui ne lit rien suit tout le store.
En version 6, une exécution plus tardive qui revenait tôt gardait les clés de l'exécution d'avant :

```js
import { flush, onUpdate, store } from "jods";

const todos = store({ a: 0, b: 0 });
let paused = false;
onUpdate(todos, () => {
  if (paused) return;
  void todos.a;
});
paused = true;
todos.a = 1;
flush();
todos.b = 1; // la 7.0 exécute le callback. En version 6, elle ne le faisait pas
flush();
```

Une exécution plus tardive qui lit une clé suit seulement ce qu'elle lit à nouveau. En 6.2.6 et en 7.0, une exécution plus tardive qui ne lit que `a` n'entend pas `b`.

```js
// version 6
import { onUpdate, store } from "jods";

const todos = store({ a: 0, b: 0 });
let later = false;
let runs = 0;
onUpdate(todos, () => {
  runs++;
  void todos.a;
  if (!later) void todos.b;
});
later = true;
todos.a = 1;
todos.b = 1; // n'exécute pas le callback : cette exécution ne lit que a
```

```js
// 7.0
import { flush, onUpdate, store } from "jods";

const todos = store({ a: 0, b: 0 });
let later = false;
let runs = 0;
onUpdate(todos, () => {
  runs++;
  void todos.a;
  if (!later) void todos.b;
});
later = true;
todos.a = 1;
flush();
todos.b = 1; // n'exécute pas le callback : cette exécution ne lit que a
flush();
```

### `batch()` et `beginBatch()` ne prennent pas de store {#batch-no-store}

Dans la version 6, `batch()` et `beginBatch()` prenaient un store. Cet argument était seulement vérifié. Il devait être la racine d'un store. Un lot couvrait déjà tous les stores écrits dedans. Le TypeError `batch expects a jods store root` a disparu. `commitBatch()` n'a jamais pris de store.

La compilation de développement de `jods/batch` contrôle `batch()`. Appeler `batch(store, fn)` lève alors `TypeError: batch() takes only a function: use batch(fn)`. La compilation de production saute ce contrôle, donc il ajoute 0 B. `batch(store, fn)` utilise le store comme fonction. Un store n'est pas une fonction, donc l'appel lève un TypeError. La fonction passée après le store ne s'exécute pas. `beginBatch(store)` ignore le store et ouvre un lot.

```js
// version 6
batch(cart, () => {
  cart.items = [];
});
beginBatch(cart);
```

```js
// 7.0
batch(() => {
  cart.items = [];
});
beginBatch();
```

### Sauter la première exécution {#skip-first}

`onUpdate()` s'exécute toujours une fois au début, car cette exécution montre ce qu'il lit :

```js
import { json, onUpdate, store } from "jods";

const form = store({ name: "" });

let started = false;
onUpdate(form, () => {
  const data = json(form); // aussi à la première exécution, pour qu'il soit suivi
  if (started) send(data);
});
started = true;
```

### Un store d'une autre bibliothèque {#other-store}

```js
import { JodsElement } from "jods/element";
import { html } from "jods/html";

class CartCount extends JodsElement {
  onconnect() {
    this.stop = cart.subscribe(() => this.update());
  }

  ondisconnect() {
    this.stop();
  }

  render() {
    return html`${cart.getState().count}`;
  }
}
```

### Enregistrer et partager {#save-and-share}

La 7.0 fournit `jods/live` pour enregistrer et partager. Un store qui n'est que sur cet appareil utilise `persist(store, key)` de `jods/live`. `{ persist }` de `jods/live` ajoute 7,01 ko (7 013 o) en plus de `{ store }` (2 526 o). Le petit `jods/persist` ajoutait 1,87 ko. `{ persist, sync }` de `jods/live` ajoute 7,76 ko (7 760 o) en plus de `{ store }`.

| En 6.x | En 7.0 |
| --- | --- |
| `persist(todos, "todos")` de `jods/persist/local` | Pareil depuis `jods/live` |
| `jods/persist/session` | `persist(todos, "todos", sessionStorage)` de `jods/live`. Les clés enregistrées sont dans `sessionStorage` |
| `jods/persist/indexeddb`, ou un stockage de `jods/persist/adapters` | `localStorage`, si c'est moins de 5 Mo. Pour votre propre serveur, `sync()`. Il n'y a pas de migration pour IndexedDB ni pour un adaptateur à vous |
| `persist(localStorage, [user, cart], { key })` de `jods/persist` | `persist(user, "user")` et `persist(cart, "cart")`. Il n'y a pas de migration pour plusieurs stores sous une seule clé |
| `usePersist()` | `persist()` à côté du store. Si votre serveur produit le HTML : `useEffect(() => persist(todos, "todos"), [])` |
| `include`, `exclude`, `filter` de `jods/persist/filter`, `NEVER_PERSIST` | Un store à part pour [ce qui ne doit pas être enregistré](./guides/save-and-share#on-this-device) |
| `getPersisted()` | Lisez le JSON enregistré : `JSON.parse(localStorage.getItem("todos"))` |
| `isPersistAvailable()` | [`open`](./guides/save-and-share#on-this-device) de ce que `persist()` rend vaut `false` tant que rien ne peut être enregistré |
| `version` et `migrate` | [Changez les données](./guides/save-and-share#on-this-device) après `persist()`. Si `version` est dans le JSON enregistré, supprimez cette clé après avoir repris les données |
| `validate` | Mettez les valeurs de départ dans une fonction, et vérifiez après `persist()` : `if (!Array.isArray(board.cards)) Object.assign(board, start())` |
| La copie des données abîmées, `todos.backup` | `persist()` copie d'abord une ligne abîmée sous `<key>.backup`, puis la signale par `onError`. La clé de la copie est la clé de persist plus `.backup`, sans le préfixe `jods:`. Lisez-la avec `localStorage.getItem("todos.backup")`. Seule la première copie est gardée. Cela couvre le JSON mauvais, et le JSON qui n'est pas une ligne enregistrée, y compris `{}`, une liste `ops` mauvaise, un `done` qui n'est pas une liste, et `{"of":123}`. Une ligne abîmée est copiée dès que l'appliquer échoue, y compris une ligne comme `{"all":1,"ops":0}`. Il n'écrit pas par-dessus la ligne abîmée tant que rien n'a changé. Si la copie elle-même ne peut pas être écrite, `onError` reçoit d'abord cet `Error` d'écriture, puis l'`Error` de la ligne abîmée, et la ligne abîmée reste. Les changements suivants sont encore enregistrés. |
| Pas de clé, comme `persist(todos)` | Il faut une clé. La version 6 prenait `"jods"`. `persist(todos, "jods")` de `jods/live` ne charge pas ce JSON. [Reprenez-le](#saved-data) |
| `debounceMs`, `throttleMs` | Rien. Il est enregistré quand le code qui change quelque chose a fini |
| `onError` | `persist(todos, "todos", localStorage, onError)` de `jods/live`. `onError` est `onError?: (error: Error) => void`. À l'exécution, il reçoit toujours un `Error` quand une ligne enregistrée est abîmée. Si la copie elle-même ne peut pas être écrite, il reçoit d'abord cet `Error` d'écriture, puis l'`Error` de la ligne abîmée. Si `onError` lève une erreur, les autres lignes enregistrées se chargent quand même. [`open`](./guides/save-and-share#on-this-device) de ce que `persist()` rend vaut `false` tant que rien ne peut être enregistré |
| `clearPersisted()` | Retirez les clés qui commencent par `jods:` et finissent par `/todos`, retirez aussi `todos.backup`, puis `location.reload()`. Si le même clic change aussi des données, appelez d'abord `flush()` |
| Un test dans Node qui enregistre | Il lui faut une page, par exemple de `jsdom` ou `linkedom`. Sans `document`, `persist()` ne fait rien |
| `sync(socket, todos)` de `jods/sync`, et un serveur qui transmet les messages | `sync(todos, "/live")` sur la page, et `serve(todos, socket)` de `jods/live/server` sur le serveur |
| `protect`, `allowKeys`, `validateSchema` | [`canWrite`](./guides/save-and-share#who-may) sur le serveur. Ce que les autres ne doivent pas voir va dans un autre store |
| `sync(new BroadcastChannel("todos"), todos)`, `syncWithBroadcastChannel()` | `persist()` seul le fait déjà, ou `sync(todos, new BroadcastChannel("todos"))` |
| `createEncryptedStorage()` | Il n'y a pas de remplacement |

Un appel de 6.x avec `validate` et `onError`, écrit pour 7.0 :

```js
import { flush, store } from "jods";
import { persist } from "jods/live";

const start = () => ({ cards: [], view: "board" });
const board = store(start());

const saved = persist(board, "board"); // avant : persist(board, "board", { validate, onError, debounceMs: 300 })
if (globalThis.document) {
  const old = localStorage.getItem("board");
  if (old) {
    try {
      const data = JSON.parse(old);
      const gone = data["jods.gone"];
      delete data["jods.gone"];
      Object.assign(board, data); // remplace les objets imbriqués. En 6.x, persist() les fusionnait
      const drop = (into, gone) => {
        if (into === null || typeof into !== "object" || gone === null || typeof gone !== "object") return;
        for (const key of Object.keys(gone)) {
          if (gone[key] === true) delete into[key];
          else drop(into[key], gone[key]);
        }
      };
      drop(board, gone);
      if (Array.isArray(board.cards)) {
        flush();
        if (saved.open) localStorage.removeItem("board");
      }
    } catch {}
  }
}
if (!Array.isArray(board.cards)) Object.assign(board, start()); // avant : validate. Si cards n'est pas une liste, les valeurs de départ reviennent
// avant : onError. Dans render() : saved.open ? "" : "Non enregistré"
```

#### Ce que la version 6 a enregistré {#saved-data}

`persist()` de `jods/live` ne charge pas ce que la version 6 a enregistré en JSON sous la même clé. Il ne charge pas non plus deux stores enregistrés sous une seule clé, ni ce que `jods/persist/indexeddb` ou un adaptateur à vous a enregistré. Il n'y a pas de migration pour cela, ni pour plusieurs stores sous une seule clé. `createEncryptedStorage()` n'a pas de remplacement. Si vous utilisiez `version`, le store l'a maintenant comme une clé : supprimez `version` après avoir repris les données. Une clé avec laquelle le code commence et que quelqu'un a supprimée ne revient pas après un rechargement. Dans la version 6, elle revenait. Si vous avez enregistré avec `sessionStorage`, lisez et retirez l'ancienne clé là.

Ceci reprend une fois ce que la version 6 ou le petit `jods/persist` a enregistré :

```js
import { flush, store } from "jods";
import { persist } from "jods/live";

const todos = store({ list: [], title: "" });

const saved = persist(todos, "todos");

if (globalThis.document) {
  const old = localStorage.getItem("todos"); // la clé donnée à persist()
  if (old) {
    try {
      const data = JSON.parse(old);
      const gone = data["jods.gone"];
      delete data["jods.gone"];
      Object.assign(todos, data); // remplace les objets imbriqués. En 6.x, persist() les fusionnait
      const drop = (into, gone) => {
        if (into === null || typeof into !== "object" || gone === null || typeof gone !== "object") return;
        for (const key of Object.keys(gone)) {
          if (gone[key] === true) delete into[key];
          else drop(into[key], gone[key]);
        }
      };
      drop(todos, gone);
      flush();
      if (saved.open) localStorage.removeItem("todos");
    } catch {}
  }
}
```

**Mieux en 7.0, sans rien changer :**

- `store` est plus petit d'un cinquième, et une page avec des composants et des modèles de 9 %. Avec l'annulation, elle a la même taille qu'avant.
- Une erreur dans un abonné n'empêche plus les autres de s'exécuter.
- Ce qu'un clic change est dessiné une fois, sans `batch()`.
- Dans React et Preact, `useJods(todos)` donne les mêmes objets jusqu'à ce que change quelque chose que le composant lit. Un effet avec `[rows]` qui change l'état ne s'exécute donc plus sans fin.
- Une page que le navigateur traduit continue de changer. En version 6, ses textes ne bougeaient plus à partir de là.
- `rows.sort((a, b) => a.total - b.total)` fonctionne quand `total` est un `computed()` dans chaque ligne.
- `i18n(settings, { en, es: () => import("./es.json") })` charge une langue quand quelqu'un la demande, et les textes ne sont plus dans le store. L'ancienne forme marche aussi. Voir [Localisation](./i18n).
- Annuler ne retire que ce qui a été fait sur cette page, pas ce qui est venu d'autres onglets ou personnes.
- Deux onglets peuvent changer la même liste au même moment, et les deux changements restent. Dans la version 6, l'un d'eux pouvait se perdre. Chaque objet d'une liste partagée a besoin de son propre id. Sans ids, un changement écrit toute la liste, donc chaque ligne reste une fois et la dernière écriture gagne.

## Depuis la version 5 {#from-version-5}

Presque tout le code de la version 5 marche tel quel. `onUpdate()` ne suit plus que ce qu'il lit, la même règle que `computed()` et `JodsElement`. Un callback qui ne lit rien entend encore chaque changement. Le changement ne donne pas d'erreur : certains callbacks s'exécutent simplement moins souvent.

Ces changements sont venus avec la 6.0. Ce qu'elle a changé dans `jods/persist` et `jods/sync` ne compte plus : [les deux sont nouveaux](#save-and-share).

| Changement | Ce qui a changé en 6.0 |
| --- | --- |
| 1. `onUpdate()` ne suit que ce qu'il lit | En 5.x il entendait chaque écriture sous une clé racine qu'il prenait. À partir de la 6.0 il n'entend que ce qu'il lit. Pas d'erreur. Motifs ci-dessous. |
| 2. `History` basé sur les changements | Plus de copies complètes ni de `entries`. APIs retirées, méthodes propres, un tour par étape d'annulation, et règles pour les `Date` mutés sur place. Voir [ci-dessous](#change-based-history). |
| 3. `diff` vient de `jods/diff` | Importez `diff` et `DiffResult` depuis `jods/diff`, pas depuis `jods`. |
| 4. `jods/context` est retiré | Partagez l'état avec une prop, `ancestor()`, un store de module importé ou `@lit/context`. Voir ci-dessous. |

En 5.x, un abonné qui prenait une liste ou un objet entendait chaque écriture sous cette clé racine. À partir de la 6.0, il n'entend que les valeurs lues pendant l'exécution du callback.

Cherchez ces motifs. Ceux de suivi ne donnent pas d'erreur :

| Vous écrivez | Ce qui a changé en 6.0 |
| --- | --- |
| `onUpdate(s, () => scheduleRender(s.rows))`, ou `const rows = s.rows; setTimeout(() => rows[0].n, 0)` | Le callback a pris la liste et a lu la ligne plus tard. Une écriture dans `s.rows[0].n` ne l'exécute plus. Lisez les valeurs dont vous avez besoin pendant le callback : `onUpdate(s, () => scheduleRender(s.rows[0].n))`. |
| `computed(() => s.items)` qui renvoie la liste sans lire ses éléments | `push()`, `sort()` et une écriture dans une ligne ne changent plus cette valeur calculée. Lisez les éléments, ou lisez `s.items.length` si c'est ce dont vous avez besoin. |
| `{ ...s.obj }` | Une écriture plus loin, comme `s.obj.deep.x = 2`, n'exécute plus le callback. Lisez `s.obj.deep.x`, ou utilisez `json(s.obj)`. |
| `Object.keys(s.map)` | Une nouvelle valeur d'une clé déjà présente, comme `s.map.a = 2`, ne l'exécute plus. Ajouter ou retirer une clé le fait encore. |
| `void outer.inner` | Une écriture dans le store imbriqué, comme `inner.v = 2`, ne l'exécute plus. Lisez `outer.inner.v`, ou ne lisez rien si vous voulez chaque changement. |
| `entry.diff`, `history.entries`, `getEntries()` ou `getCurrentIndex()` | Plus là. Utilisez `h.currentIndex` et `h.length`. Voir [ci-dessous](#change-based-history). |

Importer `diff` ou `DiffResult` depuis l'entrée principale `jods` échoue. Importez-les depuis `jods/diff`.

Ceux-ci entendent encore chaque changement dans ce qu'ils copient : un callback qui ne lit rien (`onUpdate(s, () => save())`), `json(s)` et `JSON.stringify(s.rows)`.

### `jods/context` est retiré {#jods-context-removed}

`provide` et `consume` de `jods/context` n'existent plus. Choisissez une de ces options :

- Le parent rend les enfants : passez le store en propriété, `.tabs=${this.tabs}`.
- Markup en HTML (`<x-tabs><x-tab>`) : `const host = ancestor(this, XTabs); if (!host) throw new Error("...");`. Préférez la classe du parent, pas une balise en string. En 6.0, `ancestor()` parcourt aussi les nœuds `<slot>` assignés (`n.assignedSlot || n.parentNode || n.host`).
- Une copie par page : `import { cart } from "./stores"`.
- Interop Lit `context-request` : utilisez [`@lit/context`](https://lit.dev/docs/data/context/) ([#622](https://github.com/clamstew/jods/issues/622)).

Tableau de décision complet : [Où doit vivre l'état ?](./where-state-lives).

### `history()` basé sur les changements {#change-based-history}

À partir de la 6.0, `history()` ne garde que ce qui a changé à chaque étape, pas une copie complète du store. L'annulation reste rapide sur les grands stores. Voir [Annuler et voyager dans le temps](./time-travel-debugging).

**Retiré de `History` :** `entries`, `getEntries()` et `getCurrentIndex()` n'existent plus. Utilisez les propriétés réactives `currentIndex` et `length` : `${h.currentIndex} / ${h.length}`, et `h.travelTo(h.length)` pour la dernière étape. `debug` est retiré de `HistoryOptions`. Les types exportés `HistoryEntry` et `IHistory` n'existent plus.

**Méthodes propres de l'instance :** `undo`, `redo`, `travelTo`, `flush`, `clear` et `destroy` sont des propriétés propres de l'instance. Vous ne pouvez pas redéfinir `undo()` dans une sous-classe. Assigner `h.undo = ...` sur une instance marche encore. Composez ou enveloppez une instance de `History` quand vous avez besoin de votre propre comportement.

**Un tour = une étape d'annulation :** les écritures d'un tour synchrone de JavaScript forment une seule étape d'annulation, finalisée dans un microtask. `h.canUndo` lit `true` juste après une écriture. Les abonnés tels que `onUpdate` ou `render()` qui suivent `h.canUndo` s'exécutent dans ce microtask. Appelez `h.flush()` quand vous devez sceller une étape tout de suite. Effacer ou coller commence une nouvelle étape, pour que l'annulation puisse rendre le texte.

**Les mutations de `Date` sur place ne sont pas annulées :** muter un `Date` sur place (par exemple `task.due.setHours(9)`) n'est pas vu par le store, donc ce n'est pas une étape. En retour, `undo()` rend le même objet `Date`, comme pour un `Map`. Remplacez le `Date` pour enregistrer une étape.

```js
import { task } from "./stores";

// Avant : le store ne le voit pas, donc ce n'est pas une étape
task.due.setHours(9);

// Après : remplacez le Date pour enregistrer une étape
const next = new Date(task.due);
next.setHours(9);
task.due = next;
```

**Comme en 5.x :** les méthodes ajoutées (`s.save = () => {}`) et les valeurs calculées restent. Elles ne créent pas d'étapes fantômes. Une valeur calculée remplacée revient avec `undo()`. Le texte enregistré qui devient un `Date` au chargement ou à l'hydratation n'est pas une étape.

## Au sein de la version 6 {#within-6}

Ces changements peuvent compter si vous venez de la 6.0 :

| Depuis | Ce qui a changé |
| --- | --- |
| Après 6.0 | `jods/react` a besoin de React 18 ou plus récent. Il utilise `useSyncExternalStore` depuis `"react"`. React 16.8 et 17 ne sont plus pris en charge. Le `useJods(store, selector, isEqual)` optionnel évite les rendus quand la valeur sélectionnée ne change pas. |
| Après 6.0 | `onUpdate()` retourne une fonction avec `Symbol.dispose`, donc `using stop = onUpdate(store, …)` se désabonne à la fin du bloc. |
| Après 6.0 | Sans sélecteur, `useJods(store)` ne se rend à nouveau que lorsqu'une valeur lue par le composant a changé. |
| 6.1 | `ancestor()` lève une erreur quand aucun parent ne correspond. Passez `{ optional: true }` pour obtenir `null`. Préférez `const { tabs } = ancestor(this, XTabs);`. |
| Après 6.1 | Les lectures imbriquées dans `useJods()` suivent la même règle que `computed()` et `onUpdate()`. Lire `user.name` dans la valeur qu'il retourne ne rend pas à nouveau quand `user.age` change. `useJods` de `jods/preact` suit la même règle, donc il ne se rend plus après chaque changement du store. |

## Depuis la version 4 {#from-version-4}

Cherchez ce que vous utilisez :

| Vous utilisez | Ce qui a changé |
| --- | --- |
| `onUpdate(cart, (state, previous) => …)`, ou la même chose avec `cart.subscribe()` | La fonction ne reçoit pas d'arguments. Lisez dans le store : `onUpdate(cart, () => show(cart.total))`. Pour comparer avec l'état d'avant, voir [plus bas](#compare). |
| `cart.setState({ … })` | Elle n'existe plus. Écrivez les clés, `cart.note = "Gift"`, ou plusieurs avec `Object.assign(cart, { … })`. Un tour est déjà une étape d'annulation ; sur plusieurs tours utilisez `history(store, { throttleMs })`. Laissez de côté les clés `computed()` : en écrire une lève une erreur. |
| `jods/remix` ou `jods/react-router` | Les deux n'existent plus. Utilisez les loaders et les actions de votre framework, et un simple `store()` avec `jods/react` : [quoi utiliser maintenant](./guides/remix-react-router#from-version-4). |
| `back()`, `forward()`, `canBack` ou `canForward` de `history()` | Ils n'existent plus. `undo()`, `redo()`, `canUndo` et `canRedo` font la même chose. |
| La même fonction donnée deux fois à `onUpdate()` | Elle s'exécute maintenant deux fois, et chaque appel retourne sa propre fonction pour l'arrêter. Avant, le second appel n'ajoutait rien. |
| `key=${…}` sur un élément à l'intérieur d'un autre HTML | Avec une nouvelle clé, jods recrée maintenant cet élément, donc le texte saisi dedans disparaît. Avant, ce n'était qu'un attribut. S'il vous faut l'attribut, appelez-le `data-key`. |
| `json(store)` dans `render()` | L'élément suit maintenant le store et se rend après chaque changement. [Que faire à la place](./guides/performance-best-practices) |
| Un store dans un autre store | Ce qui écoute le store extérieur, comme `history`, remarque maintenant aussi les changements que vous faites par le store intérieur. |

TypeScript signale les quatre premiers comme des erreurs, mais pas une fonction dont le paramètre est optionnel. En JavaScript, cherchez `jods/remix`, `jods/react-router`, `setState(`, `onUpdate(`, `subscribe(`, `.back(`, `.forward(`, `canBack` et `canForward`.

:::warning Une fonction qui ne fait que transmettre l'état ne lève pas d'erreur

`onUpdate(cart, state => localStorage.setItem("cart", JSON.stringify(state)))` enregistre maintenant le mot `undefined` à la place des données, sans erreur. Écrivez `JSON.stringify(json(cart))`, ou utilisez [`persist`](./guides/save-and-share). En développement, la console nomme l'erreur. Une fonction qui lit `state.count` lève une erreur quand elle s'exécute.

:::

### Comparer avec l'état d'avant {#compare}

Gardez le dernier `json()` :

```js
import { json, onUpdate } from "jods";
import { diff } from "jods/diff";

let before = json(cart);
onUpdate(cart, () => {
  const now = json(cart);
  console.log(diff(before, now));
  before = now;
});
```

**Mieux dans la 5.0, sans rien changer :**

- Un objet à deux endroits, comme après `list.selected = list.rows[0]` : un changement de l'un se voit dans l'autre, aussi dans `json()`. Dans un store enregistré ou partagé, ce sont deux objets, alors [gardez l'id](./faq#selected-item).
- `value=${…}` marche sur un `<textarea>` et un `<select>`. Pour un `<select>` dans un formulaire avec `reset()`, utilisez [`?selected=`](./faq#forms) sur les options.
- Un `onUpdate()` qui ne lit qu'un `computed()` ne s'exécute que lorsque sa valeur change.
- Un getter dans un store, `get total() { … }`, reste à jour. Avant, il gardait sa première valeur. `json(cart)` a sa valeur, et `JSON.stringify(cart)` l'omet, comme avec `computed()`. Dans un objet plus à l'intérieur, comme une ligne, il devient une simple valeur après un rechargement ou une annulation, et avec `jods/live` il disparaît, alors utilisez-y une fonction.

## Au sein de la version 4 {#within-4}

Ces petits changements peuvent compter si vous venez d'une 4.x plus ancienne :

| Depuis | Ce qui a changé |
| --- | --- |
| 4.1 | `render()` reçoit l'élément en argument. Si le vôtre a son propre paramètre facultatif, comme `render(force = false)`, lisez cette valeur dans `this`. |
| 4.3 | `@submit` dans `jods/html` ne recharge plus la page, sauf si le formulaire a un `action` ou une `method`. Pour retrouver le rechargement, écrivez `action=""`. |
| 4.4 | `static styles` est maintenant le CSS du shadow root. Si le vôtre a un autre sens, renommez-le. |
| 4.6 | Dans `jods/history`, `undo()`, `redo()`, `canUndo` et `canRedo` remplacent `back()`, `forward()`, `canBack` et `canForward`. Les anciens noms ont fonctionné jusqu'à la version 5. |
| 4.6 | `onrender()` s'exécute après chaque rendu. Si votre composant a déjà une méthode ou une prop de ce nom, renommez-la. |
| 4.7 | Dans `jods/history`, ce que quelqu'un tape dans un champ est une seule étape, et non une par lettre. `throttleMs` fonctionne comme avant. Pour une étape par lettre, appelez `flush()` après chaque écriture. |
| 4.8 | `diff()` retourne `{ __old, __new }` quand une liste devient un objet, ou un objet une liste. Avant, il énumérait les clés des deux. |
| 4.9 | Avec `moduleResolution: node10`, importer un type depuis un fichier situé dans `dist`, comme `jods/dist/element/index`, ne fonctionne plus. Importez-le depuis `jods/element`. |
| 4.9.1 | En TypeScript, deux cas rares ne compilent plus : une interface qui étend un élément et un autre type avec `remove(this: …)`, et un test de types qui compare aussi le `this` de `remove`. |
| 4.10 | `aria-expanded=${false}` dans `jods/html` et `jods/h` écrit `aria-expanded="false"`, et `true` écrit `"true"`. Avant, `false` retirait l'attribut. Un CSS comme `[aria-expanded]` a maintenant besoin de la valeur : `[aria-expanded="true"]`. Cela vaut pour tous les attributs `aria-`. `aria-current=${here && "page"}` écrit maintenant aussi `"false"`. Pour le retirer, écrivez `here ? "page" : null`. |

**Mieux dans la 4.9, sans rien changer :**

- Le paquet contient 41 fichiers de types au lieu de 263. Les types sont les mêmes.
- `batch()` est plus rapide, tout comme chaque écriture après le premier `batch()`.

## Depuis la version 3 {#from-version-3}

**Utilisiez-vous `sync` avec `sensitiveKeys`, `allowPaths` ou `validateSchema` ?** Avant la version 4, ces options étaient ignorées : des clés privées ont donc pu être envoyées. Si un mot de passe ou un jeton se trouvait dans un tel store, changez-le. [Détails](https://github.com/clamstew/jods/issues/340)

Faites les parties sur la version 4 ci-dessus, et cherchez ce que vous utilisez :

| Vous utilisez | Ce qui a changé |
| --- | --- |
| `jods/zod` | Il vérifie maintenant vraiment les données dans les modules ES, et peut donc refuser des données qui passaient avant. Zod doit être installé. |
| `JodsElement` avec votre propre `signal` | Renommez-le. `this.signal` est désormais un `AbortSignal` qui se termine quand l'élément quitte la page. |
| Vos propres éléments dans un template `jods/html` | Ils reçoivent leurs props avant l'exécution de `connectedCallback()`, et non après. |
| `isBatchActive` depuis `jods` | Importez-le depuis `jods/batch`. |
| Un nom comme dernier argument de `batch()` ou `beginBatch()` | Retirez-le. Il ne servait à rien. |

Certaines fonctions internes ne sont plus exportées. Le [journal des modifications](https://github.com/clamstew/jods/blob/main/CHANGELOG.md) (en anglais) les énumère, avec tout le reste.

## Depuis la version 2 {#from-version-2}

Suivez les étapes de la version 3 et importez `batch` depuis `jods/batch`. Ce n'est plus une méthode du store.

```js
// Avant
cart.batch(() => {
  cart.items = [];
  cart.coupon = "";
});

// Maintenant
import { batch } from "jods/batch";

batch(() => {
  cart.items = [];
  cart.coupon = "";
});
```

`cart.beginBatch()` et `cart.commitBatch()` deviennent `beginBatch()` et `commitBatch()`, depuis le même endroit. En 7.0, `batch()` et `beginBatch()` ne prennent pas de store.

## Depuis la version 1 {#from-version-1}

`history` se trouve maintenant dans `jods/history`. Consultez [l'ancienne page sur la version 2](./migration-2.0.md), puis suivez les étapes ci-dessus.

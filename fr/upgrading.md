# Passer à la version 6

> Ce qu'il faut changer pour passer une application à jods 6

```bash
npm install jods@6
```

Presque tout le code de la version 5 marche tel quel. `onUpdate()` et `subscribe()` ne suivent plus que ce qu'ils lisent, la même règle que `computed()` et `JodsElement`. Un callback qui ne lit rien entend encore chaque changement. Le changement ne donne pas d'erreur : certains callbacks s'exécutent simplement moins souvent.

## Depuis la version 5 {#from-version-5}

Ces six changements sont ce qu'est la 6.0 quand vous venez de la 5.x (y compris la 5.2.1) :

| Changement | Ce qui a changé en 6.0 |
| --- | --- |
| 1. `onUpdate()` et `subscribe()` ne suivent que ce qu'ils lisent | En 5.x ils entendaient chaque écriture sous une clé racine qu'ils prenaient. À partir de la 6.0 ils n'entendent que ce qu'ils lisent. Pas d'erreur. Motifs ci-dessous. |
| 2. Un élément supprimé reste supprimé dans `jods/sync` | Un changement dans un élément manquant est ignoré, donc la suppression l'emporte. Remplissez d'abord un pair vide avec l'état complet. |
| 3. Les filtres de données privées sont un import | Les anciennes options lèvent une erreur. Importez `filter` ou `protect`. Tableau ci-dessous. |
| 4. `History` basé sur les changements | Plus de copies complètes ni de `entries`. APIs retirées, méthodes propres, un tour par étape d'annulation, et règles pour les `Date` mutés sur place. Voir [Changement 4](#change-based-history). |
| 5. `diff` vient de `jods/diff` | Importez `diff` et `DiffResult` depuis `jods/diff`, pas depuis `jods`. |
| 6. `jods/context` est retiré | Partagez l'état avec une prop, `ancestor()`, un store de module importé ou `@lit/context`. Voir ci-dessous. |

En 5.x, un abonné qui prenait une liste ou un objet entendait chaque écriture sous cette clé racine. À partir de la 6.0, il n'entend que les valeurs lues pendant l'exécution du callback.

Cherchez ces motifs. Ceux de suivi ne donnent pas d'erreur :

| Vous écrivez | Ce qui a changé en 6.0 |
| --- | --- |
| `onUpdate(s, () => scheduleRender(s.rows))`, ou `const rows = s.rows; setTimeout(() => rows[0].n, 0)` | Le callback a pris la liste et a lu la ligne plus tard. Une écriture dans `s.rows[0].n` ne l'exécute plus. Lisez les valeurs dont vous avez besoin pendant le callback : `onUpdate(s, () => scheduleRender(s.rows[0].n))`. |
| `computed(() => s.items)` qui renvoie la liste sans lire ses éléments | `push()`, `sort()` et une écriture dans une ligne ne changent plus cette valeur calculée. Lisez les éléments, ou lisez `s.items.length` si c'est ce dont vous avez besoin. |
| `{ ...s.obj }` | Une écriture plus loin, comme `s.obj.deep.x = 2`, n'exécute plus le callback. Lisez `s.obj.deep.x`, ou utilisez `json(s.obj)`. |
| `Object.keys(s.map)` | Une nouvelle valeur d'une clé déjà présente, comme `s.map.a = 2`, ne l'exécute plus. Ajouter ou retirer une clé le fait encore. |
| `void outer.inner` | Une écriture dans le store imbriqué, comme `inner.v = 2`, ne l'exécute plus. Lisez `outer.inner.v`, ou ne lisez rien si vous voulez chaque changement. |
| `entry.diff`, `history.entries`, `getEntries()` ou `getCurrentIndex()` | Plus là. Utilisez `h.currentIndex` et `h.length`. Voir [Changement 4](#change-based-history). |

Importer `diff` ou `DiffResult` depuis l'entrée principale `jods` échoue. Importez-les depuis `jods/diff`.

Ceux-ci entendent encore chaque changement dans ce qu'ils copient : un callback qui ne lit rien (`onUpdate(s, () => save())`), `json(s)`, `JSON.stringify(s.rows)` et `s.getState()`.

Dans `jods/sync`, si un côté supprime un objet pendant qu'un autre y change quelque chose, la suppression l'emporte (changement 2). Un changement dans un objet qui n'est pas là est ignoré, donc personne ne reçoit un demi-élément. Un client qui part vide doit d'abord recevoir l'état complet : envoyez-le dans `changes` sans marqueurs, ou appelez `patch(store, state)` avant `sync()`. Voir [Ce que sync garantit](https://jods.run/fr/sync/api-reference.md#guarantees).

Ces appels lèvent une erreur. L'erreur nomme l'import :

| Vous écrivez | Ce qui a changé en 6.0 |
| --- | --- |
| `persist(storage, user, { denyList: ["password"] })`, ou `allowList`, `sensitiveKeys`, `persistenceFilter` | Importez `filter` depuis `jods/persist/filter`. Écrivez `{ filter: filter({ denyList: ["password"] }) }`. L'ancienne option lève une erreur, et rien n'est enregistré. |
| `user[NEVER_PERSIST] = ["password"]` | Passez aussi `{ filter: filter() }`. Sans cela, `persist()` lève une erreur et n'enregistre rien. |
| `sync(socket, user, { sensitiveKeys: ["token"] })`, ou `allowKeys`, `allowPaths` | Importez `protect` depuis `jods/sync/protect`. Écrivez `{ protect: protect({ sensitiveKeys: ["token"] }) }`. L'ancienne option lève une erreur, et rien n'est envoyé. |

La vérification de `__proto__`, `constructor` et `prototype` reste dans `jods/persist` et `jods/sync`.

### `jods/context` est retiré {#jods-context-removed}

`provide` et `consume` de `jods/context` n'existent plus. Choisissez une de ces options :

- Le parent rend les enfants : passez le store en propriété, `.tabs=${this.tabs}`.
- Markup en HTML (`<x-tabs><x-tab>`) : `const host = ancestor(this, XTabs); if (!host) throw new Error("...");`. Préférez la classe du parent, pas une balise en string. En 6.0, `ancestor()` parcourt aussi les nœuds `<slot>` assignés (`n.assignedSlot || n.parentNode || n.host`).
- Une copie par page : `import { cart } from "./stores"`.
- Interop Lit `context-request` : utilisez [`@lit/context`](https://lit.dev/docs/data/context/) ([#622](https://github.com/clamstew/jods/issues/622)).

Tableau de décision complet : [Où doit vivre l'état ?](https://jods.run/fr/where-state-lives.md).

### `history()` basé sur les changements {#change-based-history}

À partir de la 6.0, `history()` ne garde que ce qui a changé à chaque étape, pas une copie complète du store. L'annulation reste rapide sur les grands stores. Voir [Annuler et voyager dans le temps](https://jods.run/fr/time-travel-debugging.md).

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
| Après 6.0 | `subscribe()` et `onUpdate()` retournent une fonction avec `Symbol.dispose`, donc `using stop = store.subscribe(...)` se désabonne à la fin du bloc. |
| Après 6.0 | Sans sélecteur, `useJods(store)` ne se rend à nouveau que lorsqu'une valeur lue par le composant a changé. |
| 6.1 | `ancestor()` lève une erreur quand aucun parent ne correspond. Passez `{ optional: true }` pour obtenir `null`. Préférez `const { tabs } = ancestor(this, XTabs);`. |
| Après 6.1 | Les lectures imbriquées dans `useJods()` suivent la même règle que `computed()` et `onUpdate()`. Lire `user.name` dans la valeur qu'il retourne ne rend pas à nouveau quand `user.age` change. `useJods` de `jods/preact` suit la même règle, donc il ne se rend plus après chaque changement du store. |
| 6.2 | Les données enregistrées que votre app ne peut pas utiliser sont gardées à chaque fois, pas seulement la première. Une copie suivante va dans `<key>.backup2`, et `clearPersisted()` supprime les deux. Si votre app a une clé à elle avec ce nom, renommez-la. |

## Depuis la version 4 {#from-version-4}

Cherchez ce que vous utilisez :

| Vous utilisez | Ce qui a changé |
| --- | --- |
| `onUpdate(cart, (state, previous) => …)`, ou la même chose avec `cart.subscribe()` | La fonction ne reçoit pas d'arguments. Lisez dans le store : `onUpdate(cart, () => show(cart.total))`. Pour comparer avec l'état d'avant, voir [plus bas](#compare). |
| `cart.setState({ … })` | Elle n'existe plus. Écrivez les clés, `cart.note = "Gift"`, ou plusieurs avec `Object.assign(cart, { … })`. Pour une seule exécution de `onUpdate()`, mettez cela dans [`batch()`](https://jods.run/fr/batch.md). Un tour est déjà une étape d'annulation ; sur plusieurs tours utilisez `history(store, { throttleMs })`. Laissez de côté les clés `computed()` : en écrire une lève une erreur. |
| `jods/remix` ou `jods/react-router` | Les deux n'existent plus. Utilisez les loaders et les actions de votre framework, et un simple `store()` avec `jods/react` : [quoi utiliser maintenant](https://jods.run/fr/guides/remix-react-router.md#from-version-4). |
| `back()`, `forward()`, `canBack` ou `canForward` de `history()` | Ils n'existent plus. `undo()`, `redo()`, `canUndo` et `canRedo` font la même chose. |
| La même fonction donnée deux fois à `onUpdate()` ou `subscribe()` | Elle s'exécute maintenant deux fois, et chaque appel retourne sa propre fonction pour l'arrêter. Avant, le second appel n'ajoutait rien. |
| `key=${…}` sur un élément à l'intérieur d'un autre HTML | Avec une nouvelle clé, jods recrée maintenant cet élément, donc le texte saisi dedans disparaît. Avant, ce n'était qu'un attribut. S'il vous faut l'attribut, appelez-le `data-key`. |
| `json(store)` ou `store.getState()` dans `render()` | L'élément suit maintenant le store et se rend après chaque changement. [Que faire à la place](https://jods.run/fr/guides/performance-best-practices.md) |
| Un store dans un autre store | Ce qui écoute le store extérieur, comme `history` et `jods/persist/local`, remarque maintenant aussi les changements que vous faites par le store intérieur. |

TypeScript signale les quatre premiers comme des erreurs, mais pas une fonction dont le paramètre est optionnel. En JavaScript, cherchez `jods/remix`, `jods/react-router`, `setState(`, `onUpdate(`, `subscribe(`, `.back(`, `.forward(`, `canBack` et `canForward`.

:::warning Une fonction qui ne fait que transmettre l'état ne lève pas d'erreur

`cart.subscribe(state => localStorage.setItem("cart", JSON.stringify(state)))` enregistre maintenant le mot `undefined` à la place des données, sans erreur. Écrivez `JSON.stringify(json(cart))`, ou utilisez [`persist`](https://jods.run/fr/state-persistence.md). En développement, la console nomme l'erreur. Une fonction qui lit `state.count` lève une erreur quand elle s'exécute.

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

- Un objet à deux endroits, comme après `list.selected = list.rows[0]` : un changement de l'un se voit dans l'autre, aussi dans `json()`, `persist` et `sync`. Après un rechargement ou une annulation, ce sont toujours deux objets, alors [gardez l'id](https://jods.run/fr/faq.md#selected-item).
- `value=${…}` marche sur un `<textarea>` et un `<select>`. Pour un `<select>` dans un formulaire avec `reset()`, utilisez [`?selected=`](https://jods.run/fr/faq.md#forms) sur les options.
- Un `onUpdate()` qui ne lit qu'un `computed()` ne s'exécute que lorsque sa valeur change.
- Un getter dans un store, `get total() { … }`, reste à jour. Avant, il gardait sa première valeur. `json(cart)` a sa valeur, et `JSON.stringify(cart)` l'omet, comme avec `computed()`. Dans un objet plus à l'intérieur, comme une ligne, il devient une simple valeur après un rechargement ou une annulation, alors utilisez-y une fonction.

## Au sein de la version 4 {#within-4}

Ces petits changements peuvent compter si vous venez d'une 4.x plus ancienne :

| Depuis | Ce qui a changé |
| --- | --- |
| 4.1 | `render()` reçoit l'élément en argument. Si le vôtre a son propre paramètre facultatif, comme `render(force = false)`, lisez cette valeur dans `this`. |
| 4.3 | `@submit` dans `jods/html` ne recharge plus la page, sauf si le formulaire a un `action` ou une `method`. Pour retrouver le rechargement, écrivez `action=""`. |
| 4.4 | `static styles` est maintenant le CSS du shadow root. Si le vôtre a un autre sens, renommez-le. |
| 4.6 | Dans `jods/history`, `undo()`, `redo()`, `canUndo` et `canRedo` remplacent `back()`, `forward()`, `canBack` et `canForward`. Les anciens noms ont fonctionné jusqu'à la version 5. |
| 4.6 | `onrender()` s'exécute après chaque rendu. Si votre composant a déjà une méthode ou une prop de ce nom, renommez-la. |
| 4.6 | Dans `jods/sync`, les messages et `patch()` ne peuvent plus changer la longueur d'une liste. Pour la vider, écrivez `list: []`. |
| 4.7 | Dans `jods/history`, ce que quelqu'un tape dans un champ est une seule étape, et non une par lettre. `throttleMs` fonctionne comme avant. Pour une étape par lettre, appelez `flush()` après chaque écriture. |
| 4.8 | `diff()` retourne `{ __old, __new }` quand une liste devient un objet, ou un objet une liste. Avant, il énumérait les clés des deux. |
| 4.8 | Dans `jods/sync`, `sync(new BroadcastChannel("board"), board)` envoie aussi les changements. Avant, il ne faisait que les recevoir. Si c'est ce que vous voulez, mettez `receiveOnly: true`. |
| 4.9 | Avec `jods/persist/session` et `jods/persist/indexeddb`, le premier enregistrement qui échoue s'affiche dans la console, tout comme les données enregistrées qui ne peuvent pas être chargées. Avant, rien ne s'affichait. Pour le traiter vous-même, utilisez [`onError`](https://jods.run/fr/state-persistence.md#error-handling). |
| 4.9 | Avec `jods/persist/local`, un enregistrement prend plus de temps quand un autre onglet vient de modifier la même liste. Lors d'une mesure : 11 ms au lieu de 1,3 avec 1 000 éléments, et 150 ms au lieu de 13 avec 10 000. |
| 4.9 | Avec `moduleResolution: node10`, importer un type depuis un fichier situé dans `dist`, comme `jods/dist/element/index`, ne fonctionne plus. Importez-le depuis `jods/element`. |
| 4.9.1 | Un store enregistré avec `jods/persist/session` ou `jods/persist/indexeddb` reste en mémoire jusqu'à ce que vous appeliez la fonction que `persist()` retourne : environ 8 ko pour un petit store. Cela ne compte que si votre application crée beaucoup de stores de ce type. En TypeScript, deux cas rares ne compilent plus : une interface qui étend un élément et un autre type avec `remove(this: …)`, et un test de types qui compare aussi le `this` de `remove`. |
| 4.10 | `aria-expanded=${false}` dans `jods/html` et `jods/h` écrit `aria-expanded="false"`, et `true` écrit `"true"`. Avant, `false` retirait l'attribut. Un CSS comme `[aria-expanded]` a maintenant besoin de la valeur : `[aria-expanded="true"]`. Cela vaut pour tous les attributs `aria-` : `aria-current=${here && "page"}` écrit maintenant aussi `"false"`. Pour le retirer, écrivez `here ? "page" : null`. |
| 4.10 | Avec React, `usePersist()` indique `isLoading: true` sur le serveur aussi. Donc, avec `if (isLoading) return <p>Chargement…</p>`, le HTML du serveur est ce texte, et non vos valeurs de départ. |

**Mieux dans la 4.9, sans rien changer :**

- Avec `jods/persist/local`, deux onglets peuvent modifier des éléments différents d'une même liste, et les deux modifications restent. Une modification peut encore être perdue si les deux modifient le même élément ou en ajoutent un, si l'un ajoute, retire ou déplace un élément devant celui que l'autre modifie, ou si les deux enregistrent au même moment. [Détails](https://jods.run/fr/state-persistence.md#two-tabs-with-jodspersistlocal)
- En développement, `persist(storage, [a, b], { key })` signale que deux de ses stores ont [la même clé](https://jods.run/fr/state-persistence.md#multiple-stores) avec des valeurs différentes. Une seule des deux est enregistrée.
- Le paquet contient 41 fichiers de types au lieu de 263. Les types sont les mêmes.
- À partir de la 4.9.1, une page réaffichée après le bouton Retour prend ce que la page suivante a enregistré, aussi avec `jods/persist/session`, `jods/persist/indexeddb` et le `jods/persist` complet. À partir de la 6.2.8, ces trois-là regardent encore 200 ms plus tard, pour qu'un Retour dans les 100 ms environ après un changement voie encore cet enregistrement. Avec `jods/persist/session`, un changement qui n'a pas été enregistré avant de quitter la page peut encore le remplacer. Un changement tapé pendant ces 200 ms attend ce regard, puis est enregistré. À partir de la 6.3.1, quitter pendant ces 200 ms regarde d'abord, puis enregistre, et une modification plus tard de la même clé reste. Arrêter puis effacer le stockage ne réécrit pas les données. Un enregistrement après l'arrêt arrive encore, sauf si une clé qui était stockée a été effacée. [Détails](https://jods.run/fr/state-persistence.md#what-is-saved). `batch()` est plus rapide, tout comme chaque écriture après le premier `batch()`.

## Depuis la version 3 {#from-version-3}

**Utilisiez-vous `sync` avec `sensitiveKeys`, `allowPaths` ou `validateSchema` ?** Avant la version 4, ces options étaient ignorées : des clés privées ont donc pu être envoyées. Si un mot de passe ou un jeton se trouvait dans un tel store, changez-le. [Détails](https://github.com/clamstew/jods/issues/340)

Faites les parties sur la version 4 ci-dessus, et cherchez ce que vous utilisez :

| Vous utilisez | Ce qui a changé |
| --- | --- |
| `persist` | Rien n'est enregistré tant que l'application ne modifie pas le store. Le premier chargement n'écrit plus les valeurs par défaut. |
| `persist` avec un stockage asynchrone | Ce que l'application écrit pendant le chargement est fusionné avec la valeur stockée. Si vous affichez des valeurs provisoires, faites d'abord `await persist()`. |
| `persist` avec `allowList`, `denyList`, `sensitiveKeys` ou `persistenceFilter` | Ils s'appliquent aussi à l'intérieur des tableaux. Un filtre qui énumère les clés à garder doit aussi vérifier `path`. |
| `createAPIStorage`, `createEncryptedStorage`, `createFallbackStorage` | Une lecture qui échoue lève une erreur et ne renvoie plus `null`. `persist()` transmet l'erreur à `onError`. |
| `jods/zod` | Il vérifie maintenant vraiment les données dans les modules ES, et peut donc refuser des données qui passaient avant. Zod doit être installé. |
| `JodsElement` avec votre propre `signal` | Renommez-le. `this.signal` est désormais un `AbortSignal` qui se termine quand l'élément quitte la page. |
| Vos propres éléments dans un template `jods/html` | Ils reçoivent leurs props avant l'exécution de `connectedCallback()`, et non après. |
| `sync` avec `throttleMs` | L'option fonctionne maintenant. Avant, elle était ignorée. |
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

batch(cart, () => {
  cart.items = [];
  cart.coupon = "";
});
```

`cart.beginBatch()` et `cart.commitBatch()` deviennent `beginBatch(cart)` et `commitBatch()`, depuis le même endroit.

## Depuis la version 1 {#from-version-1}

`history`, `persist` et `sync` se trouvent maintenant dans `jods/history`, `jods/persist` et `jods/sync`. Consultez [l'ancienne page sur la version 2](https://jods.run/fr/migration-2.0.md), puis suivez les étapes ci-dessus.

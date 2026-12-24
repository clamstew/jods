---
sidebar_position: 2
---

# 📚 🐿️ 🦆 Référence de l'API

jods fournit une API petite mais puissante pour la gestion d'état.

## 🧰 Fonctions principales

### 📦 `store(initialState)`

Crée un store réactif avec l'état initial fourni.

**Paramètres :**

| Nom            | Type     | Description                              |
| -------------- | -------- | ---------------------------------------- |
| `initialState` | `Object` | Objet d'état initial du store            |

**Retourne :** Un objet store réactif que l'on peut modifier directement

**Exemple :**

```js
import { store } from "jods";

const counter = store({ count: 0 });
console.log(counter.count); // 0

counter.count = 1; // Met à jour le store
console.log(counter.count); // 1
```

### 📷 `json(store)`

Retourne un instantané JSON simple du store, en évaluant toutes les propriétés calculées. Les clés supprimées sont omises, y compris celles dont le signal reste en tombstone pour le rebind des abonnés. Les tombstones `__del` inactifs sont élagués lorsqu'aucun abonné ne retient encore la clé (y compris après un unsubscribe), ainsi la rotation de clés dynamiques reste bornée.

Les instantanés sont **mis en cache** et utilisent le **partage structurel** : après une écriture, les objets imbriqués inchangés conservent la même identité que dans l'instantané précédent, et des appels répétés à `json(store)` sans écriture retournent le même objet racine. Les stores avec `computed()` réévaluent ces propriétés à chaque appel, y compris lorsque seul un store externe a changé, et renvoient toujours le même objet racine lorsque les valeurs calculées sont inchangées. Traitez les instantanés comme en lecture seule. Muter un sous-arbre partagé peut affecter les instantanés suivants.

**Paramètres :**

| Nom     | Type     | Description                           |
| ------- | -------- | ------------------------------------- |
| `store` | `Object` | Un store jods créé avec `store()`     |

**Retourne :** Un objet JavaScript simple contenant l'état du store

**Exemple :**

```js
import { store, json, computed } from "jods";

const user = store({
  firstName: "Pip",
  lastName: "Hazel",
  meta: { role: "squirrel" },
});

// Ajouter une propriété calculée
user.fullName = computed(() => `${user.firstName} ${user.lastName}`);

// Obtenir un instantané JSON
const snapshot = json(user);
console.log(snapshot);
// { firstName: 'Pip', lastName: 'Hazel', meta: { role: 'squirrel' }, fullName: 'Pip Hazel' }

user.firstName = "Michael";
const next = json(user);
// next.meta === snapshot.meta (sous-arbre inchangé réutilisé)
```

### 👂 `onUpdate(store, callback)`

Enregistre une fonction de rappel déclenchée chaque fois que le store change.

`onUpdate` est une fine enveloppe autour de `store.subscribe()`. Le callback reçoit des instantanés `(newState, oldState)`. Les clés `computed()` de premier niveau sur ces instantanés sont des **valeurs évaluées**, comme les lectures directes du proxy telles que `store.total`. Les clés `computed()` imbriquées ne sont pas parcourues sur les instantanés `onUpdate` ; utilisez `json(store)` lorsque vous avez besoin de valeurs calculées imbriquées évaluées. Les propriétés qui sont des fonctions simples restent des fonctions et ne sont pas invoquées. `getState()` reste brut et peut encore contenir des fonctions enveloppe computed.

**Paramètres :**

| Nom        | Type       | Description                                                                         |
| ---------- | ---------- | ----------------------------------------------------------------------------------- |
| `store`    | `Object`   | Un store jods créé avec `store()`                                                   |
| `callback` | `Function` | Fonction appelée lorsque l'état du store change, avec le nouvel état et l'état précédent |

**Retourne :** Une fonction de désabonnement que l'on peut appeler pour cesser d'écouter les mises à jour

**Suivi des dépendances :** L'évaluation de l'instantané n'abonne pas le callback. jods suit les propriétés que le callback lit sur le **proxy vivant du store**. Lire `newState.total` utilise la valeur évaluée de l'instantané, mais ne s'abonne pas aux stores externes dont dépend le computed. Un `onUpdate(analytics, () => ...)` nu qui ne lit jamais `analytics.total` sur le proxy ne se déclenchera pas lorsque ces stores externes changent. Pour réagir aux mises à jour computed inter-stores, lisez le computed sur le proxy dans le callback (`analytics.total`).

**Avertissement `prev` avec stores externes :** `prev` est le dernier instantané livré pour ce callback. Si le callback ne lit pas le computed sur le proxy, les écritures sur des stores externes ne le notifient pas. Après une écriture ultérieure sur le propre store, `prev.total` est la valeur de ce dernier instantané livré. Il n'inclut pas les mises à jour intermédiaires des stores externes.

**Exemple :**

```js
import { store, onUpdate, diff } from "jods";

const counter = store({ count: 0 });

// S'abonner aux changements avec accès au nouvel état et à l'ancien
const unsubscribe = onUpdate(counter, (newState, oldState) => {
  console.log("Changement de", oldState.count, "à", newState.count);

  // Vous pouvez utiliser diff directement pour suivre les changements
  const changes = diff(oldState, newState);
  console.log("Changements :", changes);
});

counter.count = 1; // Journalise les changements et les informations de diff

// Pour cesser d'écouter les mises à jour
unsubscribe();
```

```js
import { store, computed, onUpdate } from "jods";

const orders = store({ subtotal: 200 });
const analytics = store({ total: 0 });
analytics.total = computed(() => orders.subtotal * 1.1);

onUpdate(analytics, (snap) => {
  console.log(snap.total); // 220, pas l'enveloppe computed brute
});

// Les écritures sur des stores externes notifient ce callback car il lit le proxy :
onUpdate(analytics, () => {
  console.log(analytics.total);
});
```

### 🧮 `computed(fn)`

Crée une propriété calculée qui se met à jour automatiquement lorsque ses dépendances changent. Lorsque `computed()` fait partie de l'objet passé à `store()`, TypeScript infère cette clé comme une propriété requise en lecture seule du type de retour calculé (`number`, `string`, et ainsi de suite). Les écritures telles que `store.doubled = 5` sont une erreur à la compilation.

**Paramètres :**

| Nom  | Type       | Description                                                        |
| ---- | ---------- | ------------------------------------------------------------------ |
| `fn` | `Function` | Fonction qui calcule une valeur à partir des propriétés du store   |

**Retourne :** Un marqueur qui définit une propriété sur le store. La valeur calculée s'accède directement comme une propriété (par ex. `store.computedProperty`), pas comme un appel de fonction.

**👀 Important :** Les propriétés calculées sont **en lecture seule** par conception. Tenter d'assigner une valeur directement à une propriété calculée lève une erreur. `setState` ignore les clés `computed()` en lecture seule et, dans les builds de développement, avertit lorsqu'une mise à jour partielle en cible une. Pour mettre à jour une valeur calculée, vous devez modifier les propriétés sources dont elle dépend.

**Exemple :**

```js
import { store, computed } from "jods";

const prices = store({
  items: [10, 20, 30],
});

// Ajouter une propriété calculée
prices.total = computed(() =>
  prices.items.reduce((sum, price) => sum + price, 0)
);

console.log(prices.total); // 60

// Mettre à jour les éléments
prices.items.push(40);
console.log(prices.total); // 100

// Ceci lèverait une erreur :
// prices.total = 200; // Error: Attempted to set non-settable computed property
```

### 🔍 `diff(oldState, newState)`

Génère un objet de différence détaillé montrant les changements entre deux états.

**Paramètres :**

| Nom        | Type     | Description                |
| ---------- | -------- | -------------------------- |
| `oldState` | `Object` | État précédent à comparer  |
| `newState` | `Object` | État actuel à comparer     |

**Retourne :** Un objet détaillant les différences entre les états, ou `undefined` lorsque les entrées sont profondément égales.

`diff()` parcourt les cycles avec un suivi des ancêtres, donc une propriété circulaire est signalée comme `{ __circular: true }` sous n'importe quel nom de clé. Les références partagées non cycliques (le même objet sous deux clés sœurs) sont comparées sur chaque chemin.

**Exemple :**

```js
import { store, diff } from "jods";

const before = store({ name: "Pip", age: 30 });
const after = store({ name: "Pip", age: 31 });

const changes = diff(before, after);
console.log(changes);
// { age: { __old: 30, __new: 31 } }
```

### 🕰️ `history(store, options?)` (`jods/history`)

Crée un suivi d'historique avec des capacités de voyage dans le temps pour un store. Importez-le depuis l'entrée séparée `jods/history`. L'enregistrement est **actif par défaut** (`active: true`) ; passez `{ active: false }` pour le désactiver.

**Paramètres :**

| Nom                  | Type      | Description                                              |
| -------------------- | --------- | -------------------------------------------------------- |
| `store`              | `Object`  | Un store jods créé avec `store()`                        |
| `options`            | `Object`  | Options de configuration facultatives                    |
| `options.maxEntries` | `number`  | Nombre maximal d'entrées d'historique à conserver (par défaut : 50) |
| `options.active`     | `boolean` | Indique s'il faut enregistrer les changements (par défaut : `true`) |
| `options.throttleMs` | `number`  | Regroupe les mutations rapides en une entrée par fenêtre (`<= 0`, omis ou non fini enregistre immédiatement) |
| `options.debug`      | `boolean` | Journaux de débogage supplémentaires de l'historique (par défaut : `false`) |

Lorsque `throttleMs > 0`, les mutations à l'intérieur de la fenêtre partagent une entrée finale qui se compare au dernier instantané enregistré. `back()`, `forward()`, `travelTo()` et `clear()` vident d'abord une fenêtre en attente. `destroy()` abandonne tout minuteur en attente afin qu'il ne puisse pas écrire plus tard. Appelez `flush()` pour terminer une étape plus tôt, par exemple quand un champ de texte perd le focus.

L'historique enregistre les écritures imbriquées sur place et les mutateurs de tableaux (`push`, `splice`, `pop` et similaires) comme des entrées distinctes. Utilisez `batch()` pour regrouper plusieurs de ces mutations en une seule étape d'historique.

**Retourne :** Un contrôleur `IHistory<T>` :

- ⏮️ `back()` : Reculer d'un pas (sans effet au début)
- ⏭️ `forward()` : Avancer d'un pas (sans effet à la fin)
- 🔢 `travelTo(index)` : Aller à un index précis
- 📜 `getEntries()` / `entries` : Entrées d'historique (`{ state, timestamp, diff? }`). Les deux renvoient le tableau live, pas un instantané
- 📍 `getCurrentIndex()` / `currentIndex` : Index actuel dans la liste d'entrées
- ↩️ `canBack` : Vrai lorsque `back()` peut se déplacer
- ↪️ `canForward` : Vrai lorsque `forward()` peut se déplacer
- ✅ `flush()` : Termine l'étape en cours tout de suite, si `throttleMs` attend
- 🧹 `clear()` : Réinitialiser l'historique à l'état actuel
- 🗑️ `destroy()` : Se désabonner et libérer les ressources

`canBack`, `canForward`, `currentIndex` et `entries` sont réactifs. `JodsElement.render()`, `computed()` et `onUpdate()` se relancent lorsque ces valeurs changent. Les abonnés du même store voient le nouveau `currentIndex`, `canBack` et `entries` sur l'écriture qui les enregistre.

**Exemple :**

```js
import { store, json } from "jods";
import { history } from "jods/history";

const counter = store({ count: 0 });
const counterHistory = history(counter, { throttleMs: 50 });

counter.count = 1;
counter.count = 2;
counter.count = 3;
// Après 50 ms : instantané initial + une entrée avec count 3

counterHistory.travelTo(0);
console.log(json(counter)); // { count: 0 }

counterHistory.forward();
console.log(json(counter)); // { count: 3 }
```

Pour plus de détails sur le débogage par voyage dans le temps, voir la page [Débogage par voyage dans le temps](/time-travel-debugging).

### 🔋 `batch(store, fn)` (`jods/batch`)

Exécute une fonction qui effectue plusieurs mises à jour du store, en les traitant comme une seule mise à jour atomique. Les abonnés ne sont notifiés qu'une seule fois après la fin de tous les changements. Importez depuis `jods/batch`.

**Paramètres :**

| Nom         | Type       | Description                                        |
| ----------- | ---------- | -------------------------------------------------- |
| `store`     | `Store`    | Store dont les écritures doivent être coalescées   |
| `fn`        | `Function` | Fonction contenant plusieurs mises à jour du store |

**Renvoie :** La valeur de retour de la fonction fournie

`batch()` et `beginBatch()` lèvent un `TypeError` (`batch expects a jods store root`) lorsque le premier argument n'est pas une racine de store issue de `store()`.

**Exemple :**

```js
import { store } from "jods";
import { batch } from "jods/batch";

const user = store({
  firstName: "John",
  lastName: "Doe",
  isActive: false,
});

batch(user, () => {
  user.firstName = "Jane";
  user.lastName = "Smith";
  user.isActive = true;
});
```

Pour plus de détails sur les opérations par lots, consultez la page [Mises à jour par lots](/batch).

### 🔋 `beginBatch(store)` et `commitBatch()` (`jods/batch`)

Fonctions de contrôle manuel pour démarrer et valider des opérations par lots.

**Exemple :**

```js
import { store } from "jods";
import { beginBatch, commitBatch } from "jods/batch";

const cart = store({ items: [], total: 0 });

beginBatch(cart);

cart.items.push({ id: 1, name: "Widget", price: 10 });
cart.items.push({ id: 2, name: "Gadget", price: 20 });
cart.total = 30;

commitBatch();
```

### 💾 `persist(storage, store, options?)` (`jods/persist`)

Persiste les instantanés du store et **enregistre automatiquement lors des écritures du proxy** après le chargement initial. Importez-le depuis l'entrée séparée `jods/persist`. Les adaptateurs de stockage se trouvent dans `jods/persist/adapters` (`localStorage` / `sessionStorage` directement, plus `createIndexedDBStorage`, `createFallbackStorage`, `createAPIStorage`, …). Les helpers légers se trouvent dans `jods/persist/local`, `jods/persist/session` et `jods/persist/indexeddb`. Le REST/CRUD général reste avec `fetch`.

**Paramètres :**

| Nom                      | Type                   | Description                                                                 |
| ------------------------ | ---------------------- | --------------------------------------------------------------------------- |
| `storage`                | `Storage`              | Mécanisme de stockage (localStorage, sessionStorage ou personnalisé)        |
| `store`                  | `Object` or `Object[]` | Un store ou un tableau de stores à persister                                |
| `options`                | `Object`               | Options de configuration facultatives                                       |
| `options.key`            | `string`               | Clé à utiliser dans le stockage (par défaut : `"jods"`)                     |
| `options.version`        | `string` or `number`   | Version du schéma pour les migrations                                       |
| `options.migrate`        | `Function`             | Fonction de migration `(oldState) => newState` (lit la version précédente depuis `oldState.version`) |
| `options.partial`        | `Function`             | Sélectionner un sous-ensemble à persister : `(state) => Partial<State>`     |
| `options.allowList`      | `string[]`             | Si fourni, seules ces clés sont persistées                                  |
| `options.denyList`       | `string[]`             | Clés à exclure de la persistance                                            |
| `options.sensitiveKeys`  | `string[]`             | Clés qui ne doivent jamais être persistées (prend en charge la notation pointée) |
| `options.debounceMs`     | `number`               | Intervalle de debounce pour les écritures en ms (par défaut : `100`)        |
| `options.throttleMs`     | `number`               | Intervalle alternatif de throttle pour les écritures en ms                  |
| `options.loadOnlyMode`   | `boolean`              | Charger uniquement depuis le stockage, sans enregistrer les changements     |
| `options.onError`        | `Function`             | Gestionnaire d'erreurs de stockage ou d'analyse                             |

**Retourne :** Fonction de nettoyage pour arrêter la persistance

**Exemple :**

```js
import { store } from "jods";
import { persist } from "jods/persist";

// Créer un store
const settings = store({
  theme: "light",
  fontSize: 16,
  notifications: true,
});

// Persistance de base avec localStorage
const cleanup = persist(localStorage, settings, {
  key: "app-settings",
});

// Plus tard, arrêter la persistance
cleanup();
```

### 💾 `persist(store, keyOrOptions?)` (`jods/persist/local`, `jods/persist/session`)

Helpers Web Storage légers pour les apps qui n'ont besoin que de `localStorage` ou `sessionStorage`. Importez-les depuis `jods/persist/local` ou `jods/persist/session`. Le store vient en premier. Passez une clé string ou un objet d'options. Un stockage absent ou bloqué (y compris en SSR) renvoie un désabonnement no-op. Les instantanés utilisent `JSON.stringify(store)`, qui omet les fonctions `computed()`. Le chargement fusionne les objets imbriqués et les éléments de tableaux pour que les propriétés `computed()` vivantes restent en place, ignore `__proto__`, `constructor` et `prototype` à tous les niveaux, et ignore le JSON corrompu, `null`, les primitives et les tableaux. `version` est traité comme métadonnée de persistance seulement lorsque `options.version` est défini ; sinon une clé `version` du store est sauvegardée et restaurée comme toute autre propriété.

**Paramètres :**

| Nom | Type | Description |
| --- | --- | --- |
| `store` | `Object` | Store à persister |
| `key` | `string` | Clé de stockage positionnelle optionnelle (par défaut : `"jods"`) |
| `options.key` | `string` | Clé de stockage lorsque le second argument est un objet d'options |
| `options.debounceMs` | `number` | Intervalle de debounce pour les écritures en ms (par défaut : `100` ; `0` enregistre immédiatement) |
| `options.include` | `string[]` | Clés de premier niveau à persister |
| `options.exclude` | `string[]` | Clés de premier niveau à omettre |
| `options.version` | `string` ou `number` | Version de schéma stockée avec l'instantané |
| `options.migrate` | `Function` | `(stored) => next` lorsque la version stockée diffère |
| `options.validate` | `Function` | Seulement `jods/persist/local` : `(stored) => boolean` ou `{ valid }`. `false` ou une erreur ne charge rien |

**Retourne :** Fonction de nettoyage qui se désabonne, efface tout minuteur en attente et vide une sauvegarde en attente une fois.

```js
import { store } from "jods";
import { persist } from "jods/persist/local";

const settings = store({ theme: "light", fontSize: 16 });
const cleanup = persist(settings, "app-settings");
cleanup();
```

Utilisez le `jods/persist` complet pour les adaptateurs personnalisés, les clés multi-store, la validation et les filtres imbriqués.

### 💾 `persist(store, keyOrOptions?)` (`jods/persist/indexeddb`)

Helper IndexedDB léger avec les mêmes options store-first que `jods/persist/local`. Importez-le depuis `jods/persist/indexeddb`. `persist()` renvoie une `Promise` résolue après le chargement initial. Faites `await persist(...)` avant de muter pour que le chargement se termine. Un `indexedDB` absent ou bloqué par `SecurityError` (y compris en SSR) se résout en un désabonnement no-op. Valeurs par défaut : `key` `"jods"`, `dbName` `"jods"`, `storeName` `"persist"`. Le helper ouvre la base à sa version actuelle, crée l'object store au premier usage et incrémente la version si une base existante n'a pas ce store. Les connexions ouvertes se ferment sur `versionchange` et se rouvrent à la sauvegarde suivante. Une connexion externe ouverte qui ignore `versionchange` bloque la mise à niveau jusqu'à sa fermeture.

```js
import { store } from "jods";
import { persist } from "jods/persist/indexeddb";

const settings = store({ theme: "light", fontSize: 16 });
const cleanup = await persist(settings, "app-settings");
cleanup();
```

#### Utilisation avancée

**Persistance sélective :**

```js
// Ne persister que des propriétés spécifiques
persist(localStorage, settings, {
  key: "app-settings",
  allowList: ["theme", "fontSize"],
});

// Exclure les propriétés sensibles
persist(localStorage, settings, {
  key: "app-settings",
  denyList: ["tempData"],
  sensitiveKeys: ["authToken", "personalData"],
});

// Façonner le payload persisté avec une fonction
persist(localStorage, settings, {
  key: "app-settings",
  partial: (state) => ({
    theme: state.theme,
    fontSize: state.fontSize,
  }),
});
```

**Plusieurs stores :**

```js
const userStore = store({ name: "User", preferences: {} });
const appStore = store({ theme: "dark" });

// Persister plusieurs stores sous une même clé
persist(localStorage, [userStore, appStore], {
  key: "app-state",
});
```

**Versionnement et migrations :**

```js
persist(localStorage, settings, {
  key: "app-settings",
  version: 2, // Version actuelle du schéma
  migrate: (oldState) => {
    // Lire la version précédente depuis oldState.version
    if (oldState.version === 1) {
      return {
        ...oldState,
        // Transformer l'état pour la version 2
        theme: oldState.theme || "system",
        fontSize: oldState.textSize || 16, // propriété renommée
      };
    }
    return oldState;
  },
});
```

**Stockage asynchrone :**

```js
const asyncStorage = {
  getItem: async (key) => {
    const value = await fetchFromAPI(key);
    return value;
  },
  setItem: async (key, value) => {
    await saveToAPI(key, value);
  },
  removeItem: async (key) => {
    await deleteFromAPI(key);
  },
};

// Persistance avec stockage asynchrone
persist(asyncStorage, settings, {
  key: "remote-settings",
});
```

#### Fonctions d'aide

**`getPersisted(storage, key?)`**

Obtient les données persistées sans affecter aucun store. `key` vaut `"jods"` par défaut.

```js
import { getPersisted } from "jods/persist";

// Obtenir les données persistées
const savedSettings = getPersisted(localStorage, "app-settings");
console.log(savedSettings); // { theme: "dark", fontSize: 16 }
```

**`clearPersisted(storage, key)`**

Efface les données persistées pour une clé spécifique.

```js
import { clearPersisted } from "jods/persist";

// Effacer les données persistées
clearPersisted(localStorage, "app-settings");
```

**`isPersisted(store)`**

Vérifie si un store est actuellement persisté.

```js
import { isPersisted } from "jods/persist";

// Vérifier si le store est persisté
if (isPersisted(settings)) {
  console.log("Les réglages sont en cours de persistance");
}
```

**`isPersistAvailable()`**

Vérifie si la persistance est disponible dans l'environnement actuel.

```js
import { isPersistAvailable } from "jods/persist";

// Vérifier si la persistance est disponible
if (isPersistAvailable()) {
  // Il est sûr d'utiliser la persistance
}
```

Pour plus de détails sur les options et les motifs de persistance, voir la page [Persistance d'état](/state-persistence).

### 📡 `stream(source, store, options?)` (`jods/stream`)

Diffusion unidirectionnelle d'événements vers un store en mutant le proxy directement. **Pas uniquement WebSocket** : aussi `EventSource`, `BroadcastChannel`, `ReadableStream` / NDJSON (`fromLineStream`), `AsyncIterable` et sources de rappel. Importez-le depuis l'entrée séparée `jods/stream`.

```js
import { store } from "jods";
import { stream, fromLineStream } from "jods/stream";

const chat = store({ messages: [] });
const stop = stream(new WebSocket("wss://chat.example.com"), chat, {
  into: "messages",
  transform: (m) => JSON.parse(m.data),
});

// Exemple HTTP NDJSON
const events = store({ events: [] });
const res = await fetch("/api/events");
if (res.body) {
  stream(fromLineStream(res.body), events, { into: "events" });
}
```

Utilisez `into: "messages"` (push/affectation), `into: (event, store) => { ... }`, un gestionnaire d'application en 3e argument, ou omettez `into` pour un merge superficiel. Voir la page [Streaming](/streaming) pour les sources, options et aides.

### 🧱 `JodsElement` (`jods/element`)

Classe de base facultative pour les Web Components. Appelle `build(root)` une fois à la première connexion, suit automatiquement les lectures de stores jods dans `render()`, se désabonne à la déconnexion, et regroupe les rerenders dans une seule microtâche. Les `store` / `stores` explicites restent pris en charge. Facultatifs : `static shadow`, `static props`, et hydratation opt-in `static hydrate`. Importez-le depuis l'entrée séparée `jods/element`.

```js
// counter-card.ts
import { store } from "jods";
import { JodsElement } from "jods/element";

const counter = store({ count: 0 });

class XCounter extends JodsElement {
  // static shadow = true; // shadow root ouvert facultatif
  // static hydrate = true; // conserver le DOM statique / SSR jusqu'à la première mise à jour
  build(root) {
    const btn = document.createElement("button");
    btn.textContent = "+";
    btn.onclick = () => counter.count++;
    this.b = document.createElement("b");
    root.append(btn, this.b);
  }
  render() {
    this.b.textContent = counter.count;
  }
}
XCounter.define("x-counter");
```

Préférez `XCounter.define("x-counter")` après le corps de la classe (aucun piège d'ordre). `define("x-counter", XCounter)` fonctionne aussi. Dans le corps de la classe, placez `static { this.define("x-counter"); }` **sous** `static props` et `static shadow`. En développement (`process.env.NODE_ENV !== "production"`), un avertissement apparaît si cet ordre est inversé. Les formes statiques renvoient le constructeur de la sous-classe.

| Membre | Rôle |
| --- | --- |
| `store` / `stores` | Abonnements explicites facultatifs. `render()` suit déjà automatiquement les lectures de stores jods. |
| `static shadow` | `true` → `{ mode: "open" }`, ou un `ShadowRootInit`. Réutilise un `shadowRoot` ouvert de Shadow DOM déclaratif existant. |
| `static hydrate` | Opt-in (`true`). À la première connexion, conserve le Light DOM ou le DSD ouvert existant jusqu'à la première mise à jour lorsque la racine a déjà un enfant et que la connexion est propre. Par défaut `false`. |
| `static props` | Objet simple de valeurs par défaut. Les primitifs deviennent des champs d'instance et des attributs observés en kebab-case. Les objets restent uniquement en JS. |
| `observedAttributes` | Dérivé des clés primitives de `static props` sauf si la sous-classe le redéfinit |
| `root` | Shadow root lorsqu'il y a un shadow, sinon l'hôte. TypeScript le type comme `ShadowRoot \| this`. |
| `build(root)` | Configuration unique du DOM (jamais à la reconnexion). TypeScript type `root` comme `ShadowRoot \| HTMLElement`. Les redéfinitions existantes peuvent encore utiliser `ParentNode`, `HTMLElement` ou `ShadowRoot`. |
| `render()` | Applique un correctif depuis le store **en direct**, retourne `html\`...\`` ou une autre valeur `Symbol.for("jods.render")`, ou retourne un `Node` / `Node[]` à monter avec `replaceChildren`. `undefined` conserve un rendu impératif. `null` / `false` vident `this.root` (try/catch + plafond de 8 tours) |
| `update()` | Planifie un rerender regroupé ; appelez-le depuis les setters de propriétés |
| `attributeChangedCallback` | Synchronise `static props` depuis les attributs, puis appelle `update()` |
| `signal` | `AbortSignal` limité à la connexion. Créé paresseusement à la première lecture tant que l'élément est connecté, interrompu à la déconnexion, et remplacé par un signal neuf à la reconnexion. Lisez-le dans `onconnect()` ou un gestionnaire d'événement. Une lecture avant la connexion, dans `build()`, ou après la déconnexion renvoie un signal déjà interrompu et avertit en développement. Une clé `signal` dans `static props` le remplace, mais TypeScript ne permet plus à une sous-classe de déclarer un membre de ce nom. |
| `onconnect` / `ondisconnect` | Ressources externes (écouteurs window, minuteurs). Un `onconnect()` limité aux écouteurs conserve un skip d'hydratation ; les écritures store, prop ou attribut à l'intérieur valident. Préférez `this.signal` pour les écouteurs et `fetch()` afin qu'ils s'interrompent à la déconnexion. |
| `static define(tag)` | Préférez après le corps de la classe. Enregistre la balise de la sous-classe et renvoie le constructeur. Ne fait rien si la balise est déjà enregistrée ou si `customElements` est absent (sûr pour HMR / SSR). Pour `static { this.define(tag); }`, placez-le sous `static props` et `static shadow` ; en développement un avertissement apparaît si l'ordre est inversé. |
| `define(name, Class)` | `customElements.define` qui ne fait rien si déjà enregistré |

En développement, un avertissement apparaît aussi lorsqu'un `shadowRoot` ouvert existe sans `static shadow = true` (`render()` en Light DOM alors que le Shadow DOM déclaratif le masque). La production retire cet avertissement. Comportement complet de l'hydratation : [Hydratation static-first](/guides/web-components-reference#static-hydrate).

Exemple de `static props` :

```js
// badge-card.ts
class XBadge extends JodsElement {
  static props = { count: 0, items: [], onSelect: () => {}, label: "" };
}
```

Les attributs booléens utilisent la présence HTML. Une valeur par défaut `true` passe quand même à `false` lorsque l'attribut est absent. Les props ne se reflètent pas vers les attributs par défaut. Les valeurs par défaut de tableaux et d'objets sont partagées par référence. Préférez `this.items = [...this.items, x]` à `this.items.push(x)`. Pour les collections mutables, utilisez `store()` et lisez-le dans `render()` pour que le suivi automatique repeigne :

```js
state = store({ items: [] });
```

En développement, les valeurs par défaut d'objets simples et de tableaux sont gelées en profondeur avec un avertissement. L'export `development` charge ce build.

Voir [Utiliser jods avec les Web Components](/guides/web-components).

### 🧷 `h` (`jods/h`)

Petit utilitaire hyperscript. Importez-le depuis `jods/h`. Éléments HTML uniquement.

```js
import { h } from "jods/h";

const btn = h("button", { onclick: () => counter.count++, type: "button" }, "+");
const sel = h(
  "select",
  { ".value": "b" },
  h("option", { value: "a" }, "A"),
  h("option", { value: "b" }, "B")
);
```

`h(tag, props?, ...children)` : passez `null` pour les props lorsque vous n'avez que des enfants. Les balises HTML connues déduisent leur type d'élément (`h("button")` est `HTMLButtonElement`). Les custom elements déclarés sur `HTMLElementTagNameMap` déduisent cette classe. Les autres balises string renvoient `HTMLElement`. `on*` + fonction → écouteur (noms en minuscules : `onclick`, pas `onClick`) ; `.prop` est appliqué après les enfants ; les autres clés sont des attributs, y compris `style` uniquement en chaîne. Ignore les enfants `null` / `undefined` / `false` / `true`. Ne passez pas de chaînes non fiables à `onclick` ou `.innerHTML`. `JodsElement.render()` peut renvoyer le `Node` créé (ou un `Node[]`) ; l'élément le monte dans `this.root`.

### 📄 `html` / `render` (`jods/html`)

Markup par templates étiquetés avec mises à jour sur place. Importez-le depuis `jods/html`. `JodsElement.render()` peut retourner un résultat de `html\`...\``. L'élément le monte dans `this.root`.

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

### `reconcileList` (`jods/list`)

Utilitaire facultatif de listes avec clé. Importez-le depuis `jods/list`.

```js
import { reconcileList } from "jods/list";

reconcileList(
  ul,
  todos.items,
  (item) => item.id,
  (item, _index, node) => {
    const li = node ?? document.createElement("li");
    if (li.textContent !== item.text) li.textContent = item.text;
    return li;
  }
);
```

`parent` ne doit contenir que des lignes de liste. `render` reçoit le nœud précédent pour cette clé et doit retourner un nœud `Element` ou `Text` à conserver. Ne retournez pas un `DocumentFragment` (il se vide au passage suivant) ni un `HtmlResult` (cela lève un `TypeError`). Réordonner, insérer et supprimer réutilise les nœuds (`===`) afin que le focus et l'état des champs restent en place. Les clés manquantes ou en double ignorent cet élément. Voir le [guide Web Components](/guides/web-components#lists-and-inputs) pour un TodoList complet.

### 🔄 `sync` (`jods/sync`)

La synchronisation de stores entre onglets et clients vit sur l'entrée séparée `jods/sync`. Voir la [référence API Sync](/sync/api-reference).

### 🧪 Helpers Zod (`jods/zod`)

Helpers de schéma `j` / `jod` pour les stores. Dépendance peer : `zod`. Voir [Intégration Zod](/zod-integration).

### 🧭 React Router (`jods/react-router`)

`defineStore` et `useJods` pour les flux loader/action de React Router. Voir [React Router](/react-router) et la [référence API React Router](/react-router/api-reference).

## 🔎 Conseils en développement {#development-hints}

À partir de la version 4.6, `jods` et `jods/element` préviennent dans la console quand un appel ne ferait rien et ne dirait rien. Chaque conseil nomme le bon appel et n'apparaît qu'une fois.

| Appel | Conseil |
| --- | --- |
| `store([1, 2])`, `store(() => ({ ... }))`, `store("x")` | Donnez un objet avec des clés : `store({ items: [...] })` |
| `s.tags.add(x)` sur un `Map`, `Set` ou `Date` d'un store que quelque chose affiche | Utilisez un objet ou un tableau simple, ou affectez une copie |
| `s.total = 3` sur un `computed()` | L'erreur dit de changer les valeurs qu'il lit |
| `json(s)` ou `json({ total })` dans `render()`, et l'élément manque un changement | Lisez `s.count` ou `total()` |
| `onUpdate(s.items, ...)` | Passez le store lui-même |
| `render()` qui renvoie une liste de templates ou du HTML en texte, ou qui est `async` | Ce qu'il faut renvoyer à la place |
| `${total}` dans un template, qui affiche le code de la fonction | `${total()}` |
| Un bouton dans un formulaire sans `@submit` qui recharge la page | `type="button"`, ou `@submit` |

Les versions publiées ne contiennent rien de tout cela. Vite (`vite dev`) et webpack (`mode: "development"`) chargent les conseils d'eux-mêmes. Avec Node, lancez `node -C development app.js`. Sans bundler, importez `dist/index.dev.js` et `dist/element.dev.js`.

## 🔌 Intégration avec les frameworks

### ⚛️ React

**`useJods(store)`**

Hook React pour s'abonner à un store jods. Les écritures imbriquées conservent la même identité de tableau ou d'objet, de sorte qu'un enfant `React.memo` qui compare `state.items` par référence peut ignorer une mise à jour après une mutation sur place telle que `push`.

**Paramètres :**

| Nom     | Type     | Description                       |
| ------- | -------- | --------------------------------- |
| `store` | `Object` | Un store jods créé avec `store()` |

**Retourne :** L'état actuel du store, mis à jour de façon réactive

**Exemple :**

```jsx
import { useJods } from "jods/react";
import { store } from "jods";

// Créer un store
const counter = store({ count: 0 });

function Counter() {
  // Brancher le store
  const state = useJods(counter);

  return (
    <div>
      <p>Count: {state.count}</p>
      <button onClick={() => counter.count++}>Increment</button>
    </div>
  );
}
```

**`usePersist(storage, store, options?)`**

Hook React pour persister un store dans le stockage.

**Paramètres :**

| Nom       | Type                   | Description                                                     |
| --------- | ---------------------- | --------------------------------------------------------------- |
| `storage` | `Storage`              | Mécanisme de stockage (localStorage, sessionStorage ou personnalisé) |
| `store`   | `Object` or `Object[]` | Un store ou un tableau de stores à persister                    |
| `options` | `Object`               | Mêmes options que la fonction `persist()`                       |

**Exemple :**

```jsx
import { useJods, usePersist } from "jods/react";
import { store } from "jods";

// Créer un store
const settings = store({
  theme: "light",
  fontSize: 16,
});

function SettingsComponent() {
  // Utiliser le store
  const state = useJods(settings);

  // Persister avec localStorage
  usePersist(localStorage, settings, {
    key: "user-settings",
  });

  return (
    <div>
      <select
        value={state.theme}
        onChange={(e) => (settings.theme = e.target.value)}
      >
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </div>
  );
}
```

### ⚡️ Preact

jods est développé et testé contre Preact 11. La plage de peer facultative reste `preact >= 10`.

**`useJods(store)`**

Hook Preact pour s'abonner à un store jods.

**Paramètres :**

| Nom     | Type     | Description                       |
| ------- | -------- | --------------------------------- |
| `store` | `Object` | Un store jods créé avec `store()` |

**Retourne :** L'état actuel du store, mis à jour de façon réactive

**Exemple :**

```jsx
import { useJods } from "jods/preact";
import { store } from "jods";

// Créer un store
const counter = store({ count: 0 });

function Counter() {
  // Brancher le store
  const state = useJods(counter);

  return (
    <div>
      <p>Count: {state.count}</p>
      <button onClick={() => counter.count++}>Increment</button>
    </div>
  );
}
```

**`usePersist(storage, store, options?)`**

Hook Preact pour persister un store dans le stockage.

**Paramètres :**

| Nom       | Type                   | Description                                                     |
| --------- | ---------------------- | --------------------------------------------------------------- |
| `storage` | `Storage`              | Mécanisme de stockage (localStorage, sessionStorage ou personnalisé) |
| `store`   | `Object` or `Object[]` | Un store ou un tableau de stores à persister                    |
| `options` | `Object`               | Mêmes options que la fonction `persist()`                       |

**Exemple :**

```jsx
import { useJods, usePersist } from "jods/preact";
import { store } from "jods";

// Créer un store
const settings = store({
  theme: "light",
  fontSize: 16,
});

function SettingsComponent() {
  // Utiliser le store
  const state = useJods(settings);

  // Persister avec localStorage
  usePersist(localStorage, settings, {
    key: "user-settings",
  });

  return (
    <div>
      <select
        value={state.theme}
        onChange={(e) => (settings.theme = e.target.value)}
      >
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </div>
  );
}
```

### 💿 Remix

jods fournit une intégration de premier plan avec Remix 💿, en remplaçant les loaders et actions traditionnels par des stores réactifs.

**`defineStore(options)`**

Crée un store réactif avec des handlers et loaders côté serveur.

**Paramètres :**

| Nom                | Type        | Description                                                      |
| ------------------ | ----------- | ---------------------------------------------------------------- |
| `options`          | `Object`    | Options de configuration du store                                |
| `options.name`     | `string`    | Nom unique du store (obligatoire)                                |
| `options.schema`   | `ZodSchema` | Schéma Zod pour la validation de types                           |
| `options.defaults` | `Object`    | Valeurs par défaut des propriétés du store                       |
| `options.handlers` | `Object`    | Fonctions handler qui traitent les soumissions de formulaires    |
| `options.loader`   | `Function`  | Fonction asynchrone qui charge les données serveur, similaire aux loaders Remix |

**Exemple :**

```jsx
// Définir un store avec des handlers côté serveur
import { defineStore } from "jods/remix";
import { z } from "zod";

export const user = defineStore({
  name: "user",
  schema: z.object({
    name: z.string(),
    email: z.string().email(),
  }),
  loader: async () => {
    // Charger les données utilisateur depuis la base de données
    return { name: "Pip Hazel", email: "pip.hazel@acorn.cache" };
  },
  handlers: {
    async updateProfile({ current, form }) {
      // Traiter la soumission du formulaire
      return {
        ...current,
        name: form.get("name"),
        email: form.get("email"),
      };
    },
  },
});

// Dans votre composant
import { useJodsStore, useJodsForm } from "jods/remix";

function ProfileComponent() {
  const userData = useJodsStore(user);
  const { Form } = useJodsForm(user, "updateProfile");

  return (
    <Form>
      <input name="name" defaultValue={userData.name} />
      <button type="submit">Update</button>
    </Form>
  );
}
```

**`createCookieStorage(options)`**

Crée un adaptateur de stockage de persistance utilisant les cookies Remix pour la persistance côté serveur.

**Paramètres :**

| Nom              | Type     | Description                                        |
| ---------------- | -------- | -------------------------------------------------- |
| `options`        | `Object` | Options de configuration du cookie                 |
| `options.cookie` | `Object` | Options de cookie Remix (name, secrets, etc.)      |

**Exemple :**

```jsx
import { createCookieStorage } from "jods/remix";
import { json, redirect } from "@remix-run/node";
import { Form, useLoaderData } from "@remix-run/react";
import { store } from "jods";
import { useEffect } from "react";
import { useJods, usePersist } from "jods/react";

// Créer un adaptateur de stockage basé sur les cookies
const cookieStorage = createCookieStorage({
  cookie: {
    name: "app_settings",
    secrets: ["your-secret-key"],
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 1 semaine
  },
});

// Réglages par défaut. Toutes les requêtes partagent ce store : n'y écrivez jamais les données d'un utilisateur
const settingsStore = store({
  theme: "light",
  fontSize: "medium",
});

// Loader côté serveur (s'exécute à chaque requête)
export async function loader({ request }) {
  // Charger les données persistées depuis le cookie
  const persistedData = await cookieStorage.getItem("user-settings");

  // Créer une copie fraîche pour cette requête
  const settings = { ...settingsStore };

  if (persistedData) {
    try {
      const parsedData = JSON.parse(persistedData);
      // Mettre à jour les réglages avec les données du cookie
      Object.assign(settings, parsedData);
    } catch (e) {
      console.error("Échec de l'analyse des données persistées", e);
    }
  }

  // Retourner les réglages au client pour l'hydratation
  return json({ settings });
}

// Action côté serveur (s'exécute lors des soumissions de formulaires)
export async function action({ request }) {
  const formData = await request.formData();
  const theme = formData.get("theme");
  const fontSize = formData.get("fontSize");

  // Créer la réponse
  const response = redirect("/settings");
  const headers = new Headers(response.headers);

  // Enregistrer dans le cookie avec les en-têtes appropriés
  await cookieStorage.setItem(
    "user-settings",
    JSON.stringify({
      theme,
      fontSize,
    }),
    { headers }
  );

  // Retourner la réponse avec les en-têtes de cookie
  return new Response(null, {
    status: response.status,
    headers,
  });
}

// Composant côté client
export default function SettingsPage() {
  const { settings } = useLoaderData();

  // Créer le store côté client
  const clientStore = store({
    theme: "light",
    fontSize: "medium",
  });

  // D'abord hydrater depuis les données serveur
  useEffect(() => {
    Object.assign(clientStore, settings);
  }, [settings]);

  // Puis configurer la persistance côté client (stockage du navigateur)
  usePersist(typeof window !== "undefined" ? localStorage : null, clientStore, {
    key: "user-settings",
  });

  // Utiliser le store dans l'UI
  const state = useJods(clientStore);

  return (
    <div>
      <h1>Settings</h1>
      <Form method="post">
        <label>
          Theme:
          <select name="theme" defaultValue={state.theme}>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>

        <label>
          Font Size:
          <select name="fontSize" defaultValue={state.fontSize}>
            <option value="small">Small</option>
            <option value="medium">Medium</option>
            <option value="large">Large</option>
          </select>
        </label>

        <button type="submit">Save</button>
      </Form>
    </div>
  );
}
```

Cet exemple démontre :

1. Créer un adaptateur de stockage de cookies pour la persistance côté serveur
2. Charger les réglages depuis les cookies dans le loader
3. Enregistrer les réglages dans les cookies dans l'action avec la gestion appropriée des en-têtes
4. Hydrater le store client avec les données serveur
5. Configurer la persistance côté client avec `usePersist`
6. Utiliser le store dans un composant React avec `useJods`

Pour une documentation complète sur l'intégration Remix, voir le [guide d'intégration Remix](/remix) 💿.

### Store

Crée un store réactif que l'on peut muter directement.

```js
import { store } from "jods";

const user = store({
  firstName: "Pip",
  lastName: "Hazel",
});

// Accès et mutation directe des propriétés
console.log(user.firstName); // "Pip"
user.firstName = "Dewey";
```

#### Détails d'implémentation

Le store utilise une implémentation à base de signaux pour une réactivité à grain fin :

- Chaque propriété du store est adossée à un signal (paire lecture/écriture)
- Les abonnés ne se réexécutent que lorsque les propriétés qu'ils accèdent réellement changent
- Les dépendances de propriétés sont suivies automatiquement lorsque les abonnés s'exécutent
- Les mises à jour ne notifient que les abonnés qui dépendent des propriétés modifiées
- L'ajout dynamique de nouvelles propriétés est entièrement pris en charge

#### Comportement d'abonnement

```js
// S'abonner aux changements du store
const unsubscribe = store.subscribe(() => {
  // Cette fonction s'exécute immédiatement à l'abonnement, puis à nouveau
  // à chaque notification, pour suivre quelles propriétés vous accédez actuellement
  console.log("Compte actuel :", store.count);

  // Puis elle s'exécutera à nouveau uniquement lorsque ces propriétés suivies changent
});

// Plus tard, cesser de recevoir les mises à jour
unsubscribe();
```

La fonction `subscribe` automatiquement :

1. Suit quelles propriétés sont accédées pendant la fonction de l'abonné
2. Ne notifie votre abonné que lorsque ces propriétés spécifiques changent
3. Retrace les dépendances à chaque exécution de votre fonction (pour les dépendances dynamiques)
4. Traite les abonnés qui n'accèdent à aucune propriété comme des abonnés globaux (notifiés à tout changement, y compris les écritures imbriquées sur place)
5. Traite un abonné comme un lecteur d'instantané lorsque sa liste de paramètres a un paramètre nommé, y compris un paramètre déstructuré, un paramètre rest ou une valeur par défaut. Les lecteurs d'instantané reçoivent un objet d'état simple compatible structuredClone, y compris après des écritures imbriquées telles que `push` et l'affectation par index. Le texte dans le corps de la fonction ne compte pas comme intention d'instantané.

Chaque abonné s'exécute à chaque écriture, et la première erreur est levée ensuite, vers le code qui a effectué le changement.

Lors de l'appel à `unsubscribe()` :

1. L'abonné est immédiatement retiré de toutes les cartes internes de suivi
2. Tous les abonnements au niveau des signaux sont correctement nettoyés
3. L'abonné ne sera plus jamais appelé pour aucun changement d'état
4. Toutes les références sont retirées, ce qui évite les fuites de mémoire

Pour plus de détails sur le système de réactivité, voir la page [Réactivité à grain fin](/fine-grained-reactivity).

#### API

```ts
function store<T extends Record<string, any>>(
  initialState: T
): StoreData<T> & Store<StoreData<T>>;

interface Store<T> {
  getState(): T;
  setState(partial: Partial<T>): {
    changedKeys: Set<string>;
    prevState: T;
    currentState: T;
  } | null;
  subscribe(
    subscriber: (state: T, prevState: T) => void,
    options?: { skipInitialCall?: boolean }
  ): () => void;
}
```

`StoreData<T>` déroule les clés `computed()` vers leurs types de retour (les clés computed requises sont en lecture seule) et est exporté depuis `jods`.

#### Méthodes

| Méthode                        | Description                                                                 |
| ------------------------------ | --------------------------------------------------------------------------- |
| `getState()`                   | Retourne l'objet d'état actuel. Les écritures imbriquées conservent la même identité de tableau ou d'objet sur le store, `getState()` et les lectures `computed()` de cette clé. |
| `setState(partial)`            | Applique une mise à jour partielle. Clés propres uniquement. Les clés `computed()` en lecture seule sont ignorées ; les builds de développement avertissent lorsque `setState` en cible une. |
| `subscribe(fn, options?)`      | S'abonne aux changements d'état avec suivi automatique des dépendances      |

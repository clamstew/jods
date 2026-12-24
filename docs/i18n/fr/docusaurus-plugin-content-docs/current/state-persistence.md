---
sidebar_position: 6
---

# 💾 Persistance d'état

jods inclut des capacités de persistance intégrées. Vous pouvez sauvegarder et restaurer l'état entre les rechargements de page, les sessions du navigateur ou les appareils.

## Sauvegarde automatique pilotée par le proxy

`persist()` charge tout instantané existant dans le store, puis **s'abonne au proxy réactif**. Chaque mutation ultérieure planifie une sauvegarde via l'adaptateur de stockage. Vous n'appelez pas `save` vous-même pour les mises à jour habituelles.

Les adaptateurs locaux couvrent le navigateur :

- `jods/persist/local` / `jods/persist/session` - helpers légers store-first pour `localStorage` / `sessionStorage`
- `jods/persist/indexeddb` - helper léger store-first pour IndexedDB
- `localStorage` / `sessionStorage` - passez-les directement à `jods/persist`
- `createIndexedDBStorage` - adaptateur IndexedDB pour `jods/persist` (`jods/persist/adapters`)
- `createFallbackStorage` - essaie plusieurs backends dans l'ordre (`jods/persist/adapters`)

Les instantanés serveur utilisent `createAPIStorage` de `jods/persist/adapters`. Il fait un PUT du store sérialisé sous `endpoint/key`.

**Le REST/CRUD général reste avec `fetch`.** Persist est destiné aux instantanés de stores, pas à remplacer les API de ressources.

```js
import { store } from "jods";
import { persist } from "jods/persist";

const counter = store({ count: 0 });

// Charger une fois, puis sauvegarder automatiquement à chaque écriture du proxy
const cleanup = persist(localStorage, counter, {
  key: "counter-app",
  debounceMs: 100, // par défaut ; regroupe les écritures rapides
});

counter.count = 5; // planifie une sauvegarde : pas d'appel persist manuel

cleanup(); // se désabonner et arrêter la sauvegarde
```

Avec `localStorage` et `sessionStorage`, la dernière écriture est aussi enregistrée à la fermeture de la page. Le `jods/persist` complet enregistre aussi quand la page est masquée, car un téléphone peut arrêter une page masquée sans la fermer. `jods/persist/indexeddb` commence sa dernière sauvegarde à la fermeture de la page. Les autres stockages peuvent ne pas finir à temps.

Les valeurs sont enregistrées en JSON. Une `Date` revient sous forme de chaîne ISO, `NaN` devient `null`, et une `Map` ou un `Set` devient `{}`. Une clé supprimée ou `undefined` n'est pas enregistrée : après un rechargement, elle retrouve sa valeur initiale. Utilisez `null` pour « rien ».

## Helpers légers local et session

Quand l'application n'a besoin que du Web Storage du navigateur, importez `persist` depuis `jods/persist/local` ou `jods/persist/session`. Ces entrées lisent le stockage dans un `try/catch` (sûr pour le SSR et le stockage bloqué), sérialisent avec `JSON.stringify(store)`, fusionnent les objets imbriqués et les éléments de tableaux au chargement pour que les propriétés `computed()` vivantes restent en place, et ignorent `__proto__`, `constructor` et `prototype` à tous les niveaux. Une clé `version` du store est persistée sauf si `options.version` est défini.

```js
import { store } from "jods";
import { persist } from "jods/persist/local";

const counter = store({ count: 0 });
const cleanup = persist(counter, "counter-app");

counter.count = 5;
cleanup(); // se désabonner, effacer le minuteur de debounce, vider une sauvegarde en attente
```

Options : `key` (par défaut `"jods"`), `debounceMs` (par défaut `100`), `include` / `exclude` de premier niveau, `version` / `migrate`, et [`validate`](#validate-local) dans `jods/persist/local`. Utilisez le `jods/persist` complet pour les adaptateurs personnalisés, les clés multi-store et les filtres imbriqués.

### Vérifier ce qui a été enregistré {#validate-local}

Les données enregistrées peuvent être plus anciennes que votre app, ou abîmées. Une liste peut alors devenir un texte, et `render()` échoue. Avec `validate`, `jods/persist/local` ne charge que ce que votre app peut utiliser :

```js
persist(todos, "todos", {
  validate: (data) => Array.isArray(data.items),
});
```

Si la fonction renvoie `false` ou lance une erreur, rien n'est chargé et le store garde ses propres valeurs. Le premier enregistrement copie les anciennes données dans `<key>.backup`, sauf s'il existe déjà une copie. Avec zod : `validate: (data) => Schema.safeParse(data).success`.

- **Nouveaux champs :** rendez-les optionnels dans la vérification, ou ajoutez-les dans `migrate`. Sinon, toutes les anciennes données sont rejetées
- **La vérification reçoit le JSON enregistré.** Une date y est du texte, et `version` en fait partie
- **Regardez seulement les données.** Ne les modifiez pas dans `validate`, ni le store
- **La copie a besoin de place.** Si elle ne tient pas dans le stockage, les nouveaux changements ne sont pas enregistrés non plus

### Deux onglets avec `jods/persist/local` {#two-tabs-with-jodspersistlocal}

Quand deux onglets utilisent la même clé de stockage, `jods/persist/local` garde les modifications des deux. Il le fait pour chaque clé de premier niveau du store :

- Si seul l'autre onglet a modifié une clé, cet onglet prend la nouvelle valeur après l'enregistrement de l'autre. Une clé supprimée là-bas est aussi supprimée ici.
- Si cet onglet a modifié une clé, sa valeur reste et est enregistrée. Le texte qui n'est pas encore enregistré n'est pas remplacé.
- Si les deux onglets ont modifié la même clé avant que l'un voie l'enregistrement de l'autre, le dernier enregistrement l'emporte pour toute cette clé. Deux onglets qui ajoutent à la même liste au même moment ne gardent qu'un des deux éléments.
- Le navigateur ne verrouille pas `localStorage`. Si deux onglets enregistrent à environ une milliseconde d'intervalle, par exemple depuis le même minuteur, un des deux enregistrements peut être perdu, même pour des clés différentes. Quand un onglet se ferme ou se recharge avec une modification non enregistrée, cela peut arriver jusqu'à environ 15 millisecondes d'intervalle.

Les clés que `include` ou `exclude` écarte ne sont pas partagées. Un onglet ne prend pas les données enregistrées avec une autre `version`. Si un autre onglet vide le stockage, celui-ci garde ses valeurs et les enregistre toutes à nouveau à sa prochaine modification.

Avant de l'utiliser dans une application que l'on ouvre dans deux onglets :

- Utilisez les mêmes `include` et `exclude` dans tous les onglets, ou une autre clé. Une clé qu'un onglet écarte est retirée du stockage quand cet onglet enregistre, puis de l'autre onglet.
- Écartez ce qui appartient à un seul onglet, comme l'élément ouvert ou un indicateur d'occupation : mettez-le dans `exclude` ou dans un autre store. Sinon, il suit l'autre onglet.
- Ne laissez pas chaque onglet insister sur sa propre valeur pour une clé. Les onglets se répondraient sans fin.
- Un onglet qui utilise encore une ancienne version de jods écrase toute la valeur jusqu'à ce qu'il soit fermé ou rechargé. Les clés que seule votre nouvelle version possède sont alors retirées, aussi d'un nouvel onglet ouvert : un code comme `state.settings.font` peut y lever une erreur.

`jods/persist/session` ne fait pas cela, car chaque onglet a son propre `sessionStorage`. Le `jods/persist` complet et `jods/persist/indexeddb` écrasent toujours toute la valeur.

## Helper IndexedDB léger

Quand l'application veut IndexedDB sans la fabrique persist complète, importez `persist` depuis `jods/persist/indexeddb`. L'appel est asynchrone et se résout après le chargement initial. Faites `await persist(...)` avant de muter pour que le chargement se termine. Un `indexedDB` absent ou bloqué par `SecurityError` (y compris en SSR) se résout en un désabonnement no-op. Les valeurs par défaut sont `key` `"jods"`, `dbName` `"jods"` et `storeName` `"persist"`. Le helper ouvre la base à sa version actuelle, crée l'object store au premier usage et incrémente la version si une base existante n'a pas ce store. Les connexions ouvertes se ferment sur `versionchange` et se rouvrent à la sauvegarde suivante. Une connexion externe ouverte qui ignore `versionchange` bloque la mise à niveau jusqu'à sa fermeture.

```js
import { store } from "jods";
import { persist } from "jods/persist/indexeddb";

const counter = store({ count: 0 });
const cleanup = await persist(counter, "counter-app");

counter.count = 5;
cleanup(); // se désabonner, vider une sauvegarde en attente et fermer la base
```

## Utilisation de base

La fonction `persist` connecte un store jods à un backend de stockage :

```js
import { store } from "jods";
import { persist } from "jods/persist";

// Créer un store
const counter = store({ count: 0 });

// Persister dans localStorage
const cleanup = persist(localStorage, counter, {
  key: "counter-app", // Clé de stockage
});

// Mettre à jour le store : les changements sont persistés automatiquement
counter.count = 5;

// Pour arrêter la persistance
cleanup();
```

Cet exemple simple :

1. Crée un store pour un compteur
2. Le persiste dans localStorage sous la clé "counter-app"
3. Sauvegarde et recharge automatiquement l'état

## Adaptateurs de stockage

jods fonctionne avec tout mécanisme de stockage qui implémente l'interface de stockage standard. Préférez les helpers de `jods/persist/adapters` lorsque vous avez besoin d'IndexedDB, d'une API, d'un fallback, de la mémoire ou d'un stockage chiffré.

### Stockage navigateur intégré

```js
// Stockage local (persiste jusqu'à effacement)
persist(localStorage, myStore);

// Stockage de session (persiste jusqu'à la fermeture de l'onglet)
persist(sessionStorage, myStore);
```

### IndexedDB, fallback et API (adaptateurs intégrés)

```js
import { store } from "jods";
import { persist } from "jods/persist";
import {
  createIndexedDBStorage,
  createFallbackStorage,
  createAPIStorage,
  createMemoryStorage,
} from "jods/persist/adapters";

const settings = store({ theme: "light", draft: "" });

// Charges locales plus volumineuses
persist(createIndexedDBStorage("myAppDB", "settings"), settings, {
  key: "settings",
});

// Essayer localStorage, puis sessionStorage, puis la mémoire
persist(
  createFallbackStorage([localStorage, sessionStorage, createMemoryStorage()]),
  settings,
  { key: "settings" }
);

// Sauvegarder automatiquement les instantanés sur votre serveur (PUT/GET/DELETE sous endpoint/key)
persist(
  createAPIStorage("https://api.example.com/state", "user-auth-token"),
  settings,
  { key: "settings" }
);
```

Utilisez un `fetch` simple pour les ressources REST ordinaires. Utilisez `createAPIStorage` lorsque le serveur doit conserver la même forme d'instantané JSON que localStorage.

### Adaptateurs de stockage personnalisés

Vous pouvez créer des adaptateurs personnalisés pour tout système de stockage :

```js
// Stockage personnalisé synchrone (comme localStorage)
const customStorage = {
  getItem: (key) => {
    return window.customDB.get(key);
  },
  setItem: (key, value) => {
    window.customDB.set(key, value);
  },
  removeItem: (key) => {
    window.customDB.delete(key);
  },
};

// Utiliser le stockage personnalisé
persist(customStorage, myStore);
```

### Stockage asynchrone

jods détecte automatiquement les méthodes de stockage asynchrones :

```js
// Exemple d'adaptateur IndexedDB
const indexedDBStorage = {
  getItem: async (key) => {
    return new Promise((resolve) => {
      const request = indexedDB.open("myDatabase");
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction(["keyval"]);
        const store = transaction.objectStore("keyval");
        const getRequest = store.get(key);
        getRequest.onsuccess = () => {
          resolve(getRequest.result);
        };
      };
    });
  },
  setItem: async (key, value) => {
    return new Promise((resolve) => {
      const request = indexedDB.open("myDatabase");
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction(["keyval"], "readwrite");
        const store = transaction.objectStore("keyval");
        store.put(value, key);
        transaction.oncomplete = () => resolve();
      };
    });
  },
  removeItem: async (key) => {
    // Implémentation similaire pour supprimer l'élément
  },
};

// Utiliser le stockage asynchrone
persist(indexedDBStorage, myStore);
```

### Stockage API ou côté serveur

Pour une persistance distante :

```js
const apiStorage = {
  getItem: async (key) => {
    const response = await fetch(`/api/state/${key}`);
    if (response.status === 404) return null; // Nothing stored yet
    if (!response.ok) throw new Error(`API error: ${response.status}`);
    return response.text();
  },
  setItem: async (key, value) => {
    await fetch(`/api/state/${key}`, {
      method: "POST",
      body: value,
      headers: {
        "Content-Type": "application/json",
      },
    });
  },
  removeItem: async (key) => {
    await fetch(`/api/state/${key}`, {
      method: "DELETE",
    });
  },
};

// Utiliser le stockage API
persist(apiStorage, myStore);
```

## Options de configuration

La fonction persist accepte plusieurs options pour affiner le comportement :

```js
persist(localStorage, myStore, {
  // Clé de stockage (par défaut : "jods")
  key: "my-app-state",

  // Persistance sélective
  allowList: ["theme", "fontSize"], // Ne persister que ces propriétés
  denyList: ["tempData"], // Ne pas persister ces propriétés
  sensitiveKeys: ["authToken"], // Ne jamais persister (prend en charge la notation à points)

  // Ou choisir un sous-ensemble avec une fonction :
  // partial: (state) => ({ theme: state.theme, fontSize: state.fontSize }),

  // Options avancées
  version: 2, // Version du schéma pour les migrations
  migrate: (oldState) => {
    // Lire la version précédente depuis oldState.version
    if (oldState.version === 1) {
      return {
        ...oldState,
        theme: oldState.theme || "system", // Ajouter une valeur par défaut
        fontSize: oldState.textSize, // Renommer la propriété
      };
    }
    return oldState;
  },

  // Options de performance
  debounceMs: 200, // Attend 200 ms sans écriture ; throttleMs enregistre toutes les 200 ms

  // Options de mode
  loadOnlyMode: false, // Charger uniquement, sans sauvegarder les changements

  // Gestion des erreurs
  onError: (error, operation) => {
    console.error(`Erreur de persistance pendant ${operation} :`, error);
  },
});
```

### Option de clé

L'option `key` définit où les données sont stockées :

```js
// Stocker séparément différentes sections de l'app
persist(localStorage, userSettings, { key: "user-settings" });
persist(localStorage, appState, { key: "app-state" });
```

### Persistance sélective

#### Inclure uniquement des propriétés spécifiques

```js
persist(localStorage, userStore, {
  key: "user-data",
  allowList: ["name", "preferences", "theme"],
});
```

Ou façonner le payload persisté avec `partial` :

```js
persist(localStorage, userStore, {
  key: "user-data",
  partial: (state) => ({
    name: state.name,
    preferences: state.preferences,
    theme: state.theme,
  }),
});
```

#### Exclure les données sensibles

```js
persist(localStorage, userStore, {
  key: "user-data",
  denyList: ["tempData"],
  sensitiveKeys: ["authToken", "password", "sessionId"],
});
```

#### Sélection dynamique des propriétés

Utilisez `persistenceFilter` pour décider propriété par propriété (prend en charge les chemins imbriqués) :

```js
persist(localStorage, stateStore, {
  key: "app-state",
  persistenceFilter: (key, value, path) => {
    // Ne persister que les propriétés qui :
    // - Ne commencent pas par un underscore (privées)
    // - Ne sont pas des fonctions
    // - Ne sont pas des données sensibles
    return (
      !key.startsWith("_") &&
      typeof value !== "function" &&
      !["password", "token"].includes(key)
    );
  },
});
```

Les clés imbriquées fonctionnent de la même façon dans toutes les options, y compris dans les tableaux :

- `"token"` dans `sensitiveKeys` ou `denyList` correspond à cette clé à toute profondeur.
- `"user.token"` correspond à un seul chemin. Pour un tableau, `"users.token"` et `"users.*.token"` désignent le token de chaque élément. `*` représente un niveau : un index de tableau ou n'importe quelle clé d'objet. On ne peut pas viser un seul élément.
- `allowList: ["user"]` garde tout le contenu de `user`. `allowList: ["user.name"]` ne garde que le nom.
- `persistenceFilter` s'exécute pour chaque clé, y compris dans les éléments d'un tableau. `path` omet les index. Si votre filtre liste ce qu'il faut garder, vérifiez d'abord `path[0]`, sinon il supprime le contenu des éléments.

### Versionnage et migrations

Lorsque le schéma de votre état change, utilisez le versionnage pour migrer les anciennes données :

```js
persist(localStorage, appStore, {
  key: "app-state",
  version: 3, // Version actuelle du schéma
  migrate: (oldState) => {
    let next = { ...oldState };
    let fromVersion = oldState.version;

    // Gérer les migrations de chaque version
    if (fromVersion === 1) {
      // Migration de la version 1 vers 2
      next = {
        ...next,
        theme: next.theme || "light", // Ajouter le champ manquant
        preferences: { fontSize: next.fontSize }, // Restructurer
      };
      fromVersion = 2;
    }

    if (fromVersion === 2) {
      // Migration de la version 2 vers 3
      next = {
        ...next,
        preferences: {
          ...next.preferences,
          colorScheme: next.theme, // Déplacer la propriété
        },
      };
      delete next.theme; // Retirer l'ancienne propriété
    }

    return next;
  },
});
```

### Réglage des performances

Contrôlez la fréquence à laquelle l'état est persisté :

```js
persist(localStorage, myStore, {
  // Écrire au plus une fois toutes les 500 ms
  debounceMs: 500,
});
```

### Mode chargement uniquement

Parfois, vous voulez seulement charger l'état sans persister les changements :

```js
// Charger l'état initial mais ne pas persister les changements
persist(localStorage, initialState, {
  loadOnlyMode: true,
});
```

C'est utile pour :

- Les imports ponctuels de configuration
- Charger des valeurs par défaut qui peuvent être modifiées sans sauvegarde
- Tester avec des données persistantes

### Gestion des erreurs

Gérez les erreurs de stockage avec élégance :

```js
persist(localStorage, myStore, {
  onError: (error, operation) => {
    if (operation === "load") {
      // Gérer les erreurs de chargement (données corrompues, échecs de migration)
      console.error("Échec du chargement de l'état persisté :", error);
      // Peut-être afficher une notification à l'utilisateur
      notifyUser("Impossible de restaurer vos réglages précédents");
    } else if (operation === "save") {
      // Gérer les erreurs de sauvegarde (quota dépassé, permission refusée)
      console.error("Échec de la sauvegarde de l'état :", error);
      // Peut-être afficher une notification
      notifyUser("Impossible de sauvegarder vos réglages (stockage plein ?)");
    }
  },
});
```

Quand une valeur stockée ne peut pas être chargée (elle est tronquée, ou `migrate` ou `validate` échoue), `persist` la laisse dans le stockage et appelle `onError` avec `"load"`. La première écriture de l'app la copie dans `<key>.backup` avant d'enregistrer. Une copie existante n'est jamais remplacée. `clearPersisted()` supprime les deux. `jods/persist/local`, `jods/persist/session` et `jods/persist/indexeddb` gardent la même copie, mais n'ont pas `onError`. Dans ces trois-là, une nouvelle `version` sans `migrate` repart de zéro, sans copie.

Si le stockage ne peut pas être lu, par exemple parce qu'un serveur est en panne, rien n'est enregistré tant qu'une lecture n'a pas réussi. Un store qui a déjà lu cette clé continue d'enregistrer. Les adaptateurs personnalisés doivent renvoyer `null` uniquement quand rien n'est stocké, et lever une erreur pour tout autre échec. Ils doivent aussi accepter la clé `<key>.backup`. `createFallbackStorage` enregistre dans le stockage suivant tant qu'un stockage est illisible. Dès que le premier stockage est de nouveau lisible, le démarrage suivant charge sa valeur, et ce qui a été enregistré entre-temps dans l'autre n'est pas fusionné.

Rien n'est écrit tant que l'app ne modifie pas le store. Charger une valeur que `migrate`, `sensitiveKeys` ou un autre filtre modifie enregistre aussi le résultat.

La fonction renvoyée par `persist` arrête les enregistrements. Elle enregistre d'abord l'écriture encore en attente ; appeler ensuite `clearPersisted()` laisse donc la clé vide.

Avec un stockage asynchrone, ce que l'app écrit pendant le chargement est réappliqué par-dessus la valeur stockée. Un objet est fusionné clé par clé, et les éléments ajoutés à la fin d'une liste vont après ceux stockés. Si l'app modifie une liste autrement, ou la remplace, la liste stockée reste et cette modification est perdue. Il en va de même pour une nouvelle liste dans une clé qui était vide. Pour toute autre valeur, celle de l'app l'emporte, dans le stockage aussi. Ne mettez donc pas de valeur provisoire comme « Chargement… » dans un store persisté : attendez d'abord `persist()`, ou gardez-la dans un autre store. Une seule sauvegarde s'exécute à la fois, puis le dernier état est envoyé. Une sauvegarde non terminée après 30 secondes ne bloque plus la suivante, mais si elle se termine plus tard, elle peut écraser des données plus récentes. Passez `timeout` à `createAPIStorage` pour l'arrêter plus tôt.

Quand deux onglets utilisent la même clé de stockage, le `jods/persist` complet écrase : le dernier enregistrement remplace toute la valeur stockée. `jods/persist/local` [garde ce que l'autre onglet a modifié](#two-tabs-with-jodspersistlocal). Pour garder les onglets ouverts identiques avec le `jods/persist` complet, appelez aussi `syncWithBroadcastChannel(store, "my-channel")` de [`jods/sync`](./sync/framework-integration.md).

Avec `history`, appelez d'abord `persist()`, avec `await` si le stockage est asynchrone. Sinon, le chargement compte comme un changement : annuler peut revenir aux valeurs initiales vides, et elles sont enregistrées.

## Plusieurs stores

Vous pouvez persister plusieurs stores sous une seule clé de stockage :

```js
const userProfile = store({
  name: "User",
  avatar: "default.png",
});

const appSettings = store({
  theme: "dark",
  fontSize: 16,
});

// Persister les deux stores sous une clé
persist(localStorage, [userProfile, appSettings], {
  key: "app-data",
});

// Les changements de l'un ou l'autre store seront persistés
userProfile.name = "New User";
appSettings.theme = "light";
```

C'est utile pour :

- Regrouper des stores liés
- Garantir des mises à jour atomiques entre stores
- Simplifier la gestion des clés de stockage

## Fonctions utilitaires

jods fournit des fonctions utilitaires supplémentaires pour travailler avec l'état persisté.

### Obtenir les données persistées

```js
import { getPersisted } from "jods/persist";

// Obtenir les données persistées sans affecter aucun store
const savedState = getPersisted(localStorage, "app-state");
console.log("État sauvegardé :", savedState);
```

### Effacer les données persistées

```js
import { clearPersisted } from "jods/persist";

// Effacer les données persistées
clearPersisted(localStorage, "app-state");
```

### Vérifier le statut de persistance

```js
import { isPersisted, isPersistAvailable } from "jods/persist";

// Vérifier si un store est persisté
if (isPersisted(myStore)) {
  console.log("Le store est persisté");
}

// Vérifier si la persistance est disponible dans cet environnement
if (isPersistAvailable()) {
  // Il est sûr d'utiliser la persistance
  setupPersistence();
} else {
  // Se rabattre sur un mode non persistant
  setupNonPersistentMode();
}
```

## Intégration aux frameworks

### React

```jsx
import { store } from "jods";
import { useJods, usePersist } from "jods/react";

// Créer un store
const settings = store({
  theme: "light",
  fontSize: 16,
});

function SettingsComponent() {
  // Utiliser le store
  const state = useJods(settings);

  // Persister avec localStorage : ne s'exécute qu'une fois au montage du composant
  usePersist(localStorage, settings, {
    key: "user-settings",
  });

  return (
    <div>
      <select
        value={state.theme}
        onChange={(e) => (settings.theme = e.target.value)}
      >
        <option value="light">Clair</option>
        <option value="dark">Sombre</option>
      </select>
    </div>
  );
}
```

La valeur de `useJods` sert à lire. Écrivez dans le store lui-même : `settings.theme = "dark"`.

Appelez `usePersist` dans un composant qui reste sur la page, comme la racine de l'app. Les changements faits après son retrait ne sont pas enregistrés, et à son retour il charge par-dessus la valeur stockée, plus ancienne.

### Preact

```jsx
import { store } from "jods";
import { useJods, usePersist } from "jods/preact";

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
        <option value="light">Clair</option>
        <option value="dark">Sombre</option>
      </select>
    </div>
  );
}
```

### Rendu côté serveur (SSR)

Lorsque vous utilisez la persistance avec des frameworks SSR comme Next.js ou Remix, suivez ces modèles :

```jsx
import { useEffect } from "react";
import { store } from "jods";
import { useJods, usePersist } from "jods/react";

// Créer le store en dehors du composant
const appStore = store({ count: 0 });

export default function Page({ initialData }) {
  // D'abord hydrater depuis les données SSR
  useEffect(() => {
    if (initialData) {
      Object.assign(appStore, initialData);
    }
  }, [initialData]);

  // Puis configurer la persistance côté client
  usePersist(
    // Utiliser localStorage uniquement dans le navigateur
    typeof window !== "undefined" ? localStorage : null,
    appStore,
    { key: "app-data" }
  );

  return <div>{/* Votre composant */}</div>;
}
```

Pour les modèles de persistance spécifiques à Remix, voir le [Guide d'intégration Remix](/remix).

## Considérations de sécurité

### Données sensibles

Ne stockez jamais de données sensibles comme des jetons d'authentification dans localStorage ou sessionStorage :

```js
// MAUVAIS : stocker des données sensibles dans localStorage
persist(localStorage, userStore);

// BON : exclure les données sensibles
persist(localStorage, userStore, {
  sensitiveKeys: ["authToken", "password", "personalInfo"],
});
```

### Validation des données

Validez toujours les données chargées avant de les utiliser :

```js
import { z } from "zod";
// Ou utilisez les alias de jods
// import { j, jod } from "jods/zod";

// Définir un schéma pour vos données
const SettingsSchema = z.object({
  theme: z.enum(["light", "dark", "system"]),
  fontSize: z.number().min(8).max(32),
  notifications: z.boolean(),
});

// Utiliser avec la persistance
persist(localStorage, settingsStore, {
  onError: (error, operation) => {
    console.error(`Erreur de persistance : ${error}`);
  },
  // Rejeter les données persistées invalides au chargement
  validate: (state) => {
    const result = SettingsSchema.safeParse(state);
    if (!result.success) {
      console.error("Données persistées invalides :", result.error);
      return { valid: false, message: "Réglages persistés invalides" };
    }
    return true;
  },
});
```

## Bonnes pratiques

1. **Persistance sélective** : Ne persistez que ce qui est nécessaire avec `allowList`, `denyList`, `sensitiveKeys` ou `partial`.

2. **Versionnez votre état** : Incluez toujours une option `version` pour préparer l'avenir du schéma d'état.

3. **Gérez les erreurs** : Fournissez un gestionnaire `onError` pour gérer élégamment les échecs de stockage.

4. **La sécurité d'abord** : Excluez les données sensibles de la persistance, surtout avec localStorage.

5. **Utilisez le debounce** : Pour un état qui change souvent, utilisez `debounceMs` afin d'éviter les écritures excessives.

6. **Nettoyez** : Stockez et utilisez toujours la fonction de nettoyage pour éviter les fuites de mémoire :

   ```js
   const cleanup = persist(localStorage, myStore);

   // Plus tard, lorsque le composant se démonte ou n'est plus nécessaire
   cleanup();
   ```

7. **Compatibilité SSR** : Lorsque vous utilisez le SSR, vérifiez toujours l'environnement navigateur :

   ```js
   // Utiliser le stockage navigateur uniquement côté client
   const storage = typeof window !== "undefined" ? localStorage : null;
   persist(storage, myStore);
   ```

8. **Testez la résilience** : Testez votre application avec des données de persistance corrompues ou manquantes pour vous assurer qu'elle se rétablit élégamment.

## Cas d'usage

### Préférences utilisateur

```js
const preferences = store({
  theme: "light",
  fontSize: 16,
  notifications: true,
  lastVisitedPage: "/home",
});

persist(localStorage, preferences, {
  key: "user-prefs",
});
```

### État de formulaire

```js
const formState = store({
  values: {
    name: "",
    email: "",
    message: "",
  },
  dirty: false,
  submitted: false,
});

// Sauvegarder le brouillon pendant que l'utilisateur tape
persist(localStorage, formState, {
  key: "contact-form-draft",
  // Ne pas persister le statut d'envoi
  denyList: ["submitted", "errors"],
});
```

### Panier d'achat

```js
const cart = store({
  items: [],
  total: 0,
  currency: "USD",
});

persist(localStorage, cart, {
  key: "shopping-cart",
});

// Ajouter des propriétés calculées qui ne sont pas persistées
cart.itemCount = computed(() => cart.items.length);
```

### État multi-app

```js
const userProfile = store({
  id: null,
  name: "",
  preferences: {},
});

const orderHistory = store({
  orders: [],
  lastOrderDate: null,
});

const uiState = store({
  sidebarOpen: true,
  activeTab: "profile",
});

// Regrouper les stores liés sous une clé
persist(localStorage, [userProfile, orderHistory], {
  key: "user-data",
});

// Garder l'état d'UI séparé
persist(localStorage, uiState, {
  key: "ui-state",
});
```

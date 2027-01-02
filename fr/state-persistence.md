# 💾 Persistance de l'état

> `persist()` garde un store après un rechargement. Il charge ce qui a été enregistré, puis enregistre après chaque changement. Vous n'appelez jamais « enregistrer ».

```js
import { store } from "jods";
import { persist } from "jods/persist/local";

const settings = store({ theme: "light", fontSize: 16 });
persist(settings, "app-settings");

settings.theme = "dark"; // toujours dark après un rechargement
```

## Lequel me faut-il ? {#which-one}

Commencez par `jods/persist/local`. Prenez le `jods/persist` complet pour ce que lui seul sait faire.

| | `jods/persist/local` | `jods/persist/session` | `jods/persist/indexeddb` | `jods/persist` |
| --- | --- | --- | --- | --- |
| Enregistre dans | `localStorage` | `sessionStorage`, jusqu'à la fermeture de l'onglet | IndexedDB, pour plus de données | N'importe quel stockage, aussi [votre serveur](https://jods.run/fr/storage-adapters.md) |
| Appel | `persist(store, "key")` | `persist(store, "key")` | `await persist(store, "key")` | `persist(localStorage, store, { key })` |
| Objets enregistrés | [fusionnés avec votre valeur de départ](#merge) | fusionnés | fusionnés | remplacent votre valeur de départ |
| Deux onglets | [gardent les changements de l'autre](#two-tabs-with-jodspersistlocal) | chacun a ses données | le dernier enregistrement gagne | le dernier enregistrement gagne |
| Choisir ce qui est enregistré | `include`, `exclude` : clés de premier niveau | pareil | pareil | aussi des clés imbriquées, ou votre propre fonction |
| `version`, `migrate` | oui | oui | oui | oui |
| `validate` | oui | non | non | oui |
| `onError` | oui | à partir de la 4.9 | à partir de la 4.9 | oui |
| `onSave` | oui | oui | oui | oui |
| Plusieurs stores dans une clé | non | non | non | oui |

**Attention à l'ordre :** les petites versions prennent d'abord le store. La version complète prend d'abord le stockage. Voir [ce que chacune ajoute à votre app](https://jods.run/fr/bundle-size.md#adds).

## Ce qui est enregistré {#what-is-saved}

- **Les valeurs sont enregistrées en JSON.** Une `Date` revient sous forme de texte, `NaN` devient `null`, et une `Map` ou un `Set` devient `{}`.
- **Les valeurs `computed()` ne sont pas enregistrées.** Elles sont recalculées.
- **Une clé supprimée ou `undefined` n'est pas enregistrée :** après un rechargement, elle a de nouveau sa valeur de départ. Utilisez `null` pour « rien ».
- **Les changements sont enregistrés ensemble,** après 100 ms sans changement. `debounceMs` fixe une autre durée.
- **Quand la page est fermée ou masquée,** un changement en attente est enregistré tout de suite. Ce n'est certain qu'avec `localStorage` et `sessionStorage`. `jods/persist/indexeddb` copie aussi un changement en attente dans `sessionStorage` lors de `pagehide`, pour que la page suivante du même onglet puisse le récupérer si IndexedDB n'a pas fini. Cette copie est abandonnée si un autre onglet a enregistré quelque chose depuis. Fermer l'onglet dépend encore de ce qu'IndexedDB finisse à temps.
- **Après le bouton Retour,** le navigateur peut réafficher une page telle que vous l'avez laissée, avec ses anciennes valeurs. À partir de la 4.9.1, cette page prend alors chaque clé de premier niveau qu'une autre page a enregistrée entre-temps, et ne touche pas aux autres. À partir de la 6.2.8, `jods/persist/session`, `jods/persist/indexeddb` et le `jods/persist` complet regardent encore 200 ms plus tard, pour qu'un Retour dans les 100 ms environ après un changement voie encore ce que la page suivante a enregistré. Avec `jods/persist/session`, un changement qui n'a pas été enregistré avant de quitter la page est enregistré d'abord, et peut encore remplacer ce que la page suivante a enregistré. Un changement tapé pendant ces 200 ms attend ce regard, puis est enregistré. À partir de la 6.3.1, quitter la page pendant ces 200 ms regarde d'abord, puis enregistre. Une modification plus tard de la même clé reste. Arrêter puis effacer le stockage ne réécrit pas les données. Un enregistrement après l'arrêt arrive encore, sauf si une clé qui était stockée a été effacée. `jods/persist/indexeddb` et le `jods/persist` complet attendent aussi un changement tapé pendant ces 200 ms. `jods/persist/local` suit les autres pages en permanence.
- **Les clés `__proto__`, `constructor` et `prototype`** sont ignorées au chargement.
- **Les clés symbol ne sont pas enregistrées,** y compris une clé nommée comme `Symbol(jods.neverPersist)`.
- **N'enregistrez pas de mots de passe ni de tokens.** Tout script de la page peut les lire.

## Les objets enregistrés sont fusionnés avec votre valeur de départ {#merge}

C'est ainsi que les trois petites versions chargent les données :

```js
const map = store({ position: { x: 1, y: 1 } });

// Enregistré plus tôt: { "position": { "y": -1 } }
persist(map, "map");
map.position; // { x: 1, y: -1 }
```

C'est pratique pour les nouveaux réglages : ils ont leur valeur de départ, même chez les personnes qui ont déjà des données. Mais si quelqu'un **supprime une clé dans un objet** et que votre valeur de départ contient cette clé, elle revient après un rechargement. Commencez avec un objet vide, ou utilisez une liste. Les listes ne sont jamais mélangées : celle qui est enregistrée remplace la vôtre.

Le `jods/persist` complet remplace tout l'objet : ici, `position` vaudrait `{ y: -1 }`. Dans les deux cas, une clé de premier niveau qui n'a pas été enregistrée garde sa valeur de départ.

## Options des petites versions {#lean-local-and-session-helpers}

```js
persist(settings, "app-settings", {
  exclude: ["draft"],
  version: 2,
  migrate: old => ({ ...old, fontSize: old.textSize ?? 16 }),
});
```

| Option | Ce qu'elle fait |
| --- | --- |
| `key` | Le nom dans le stockage, si vous ne donnez que des options. Vous pouvez aussi le passer en deuxième argument. `"jods"` par défaut |
| `include`, `exclude` | Clés de premier niveau à enregistrer, ou à écarter |
| `version`, `migrate` | `migrate(old)` s'exécute quand la version enregistrée est différente, et retourne les nouvelles données. Sans elle, le store repart de zéro |
| `debounceMs` | Combien de temps attendre avant d'enregistrer. 100 par défaut, 0 enregistre tout de suite |
| `validate` | Seulement dans `jods/persist/local` : voir plus bas |
| `onError` | `(error) => void`. Un enregistrement a échoué, par exemple parce que le stockage est plein, ou que `migrate` a levé une erreur. Voir [Quand quelque chose échoue](#error-handling) |
| `onSave` | `() => void`. Un enregistrement a réussi. Servez-vous-en pour retirer un avertissement que `onError` a montré. Écrivez dans un autre store : `onSave: () => (settings.savedAt = Date.now())` sur le store enregistré enregistrerait sans fin |
| `dbName`, `storeName` | Seulement dans `jods/persist/indexeddb`. `"jods"` et `"persist"` par défaut |

`persist()` retourne une fonction qui enregistre un changement en attente, puis s'arrête. Appelez-la quand un élément ou une vue qui a créé son propre store disparaît. Sinon, le store reste en mémoire : environ 2 à 3 ko s'il est petit avec `jods/persist/local`, environ 8 ko avec `jods/persist/session` ou `jods/persist/indexeddb`. La version complète, `jods/persist`, ne le retient pas. Si le navigateur bloque le stockage, `persist()` ne fait rien et votre app marche comme d'habitude.

### Vérifier ce qui a été enregistré {#validate-local}

Les données enregistrées peuvent être plus anciennes que votre app, ou abîmées. Une liste peut alors devenir un texte, et `render()` échoue. Avec `validate`, `jods/persist/local` ne charge que ce que votre app peut utiliser :

```js
persist(todos, "todos", {
  validate: data => Array.isArray(data.items),
});
```

Si la fonction renvoie `false` ou lance une erreur, rien n'est chargé et le store garde ses propres valeurs. L'enregistrement suivant copie les anciennes données dans `<key>.backup`, ou dans `<key>.backup2` s'il existe déjà une copie. Avec zod : `validate: data => Schema.safeParse(data).success`.

- **Nouveaux champs :** rendez-les optionnels dans la vérification, ou ajoutez-les dans `migrate`. Sinon, toutes les anciennes données sont rejetées
- **La vérification reçoit le JSON enregistré.** Une date y est du texte, et `version` en fait partie
- **Regardez seulement les données.** Ne les modifiez pas dans `validate`, ni le store
- **La copie a besoin de place.** Si elle ne tient pas dans le stockage, les nouveaux changements ne sont pas enregistrés non plus

### Deux onglets avec `jods/persist/local` {#two-tabs-with-jodspersistlocal}

Quand deux onglets utilisent la même clé de stockage, `jods/persist/local` garde les modifications des deux :

- Ce que seul l'autre onglet a modifié, cet onglet le prend après l'enregistrement de l'autre. Ce qui a été supprimé là-bas est aussi supprimé ici.
- Ce que cet onglet a modifié reste et est enregistré. Le texte qui n'est pas encore enregistré n'est pas remplacé.
- À partir de la 4.9, cela marche aussi dans une même liste ou un même objet : dans un onglet, on écrit dans un élément, et l'autre en ajoute, modifie ou retire un autre. jods compare les éléments par leur place dans la liste. Avant la 4.9, cela ne marchait que pour des clés de premier niveau différentes.
- Si les deux onglets ont modifié la même place avant que l'un voie l'enregistrement de l'autre, le dernier enregistrement l'emporte pour toute la clé de premier niveau. C'est le cas quand les deux modifient un même élément, quand les deux en ajoutent un, et quand l'un ajoute, retire ou déplace un élément placé avant celui que l'autre modifie. C'est aussi le cas quand les deux créent un élément avec le même nouvel `id` : sinon, une liste pourrait avoir deux éléments avec un même `id`.
- Le navigateur ne verrouille pas `localStorage`. Si deux onglets enregistrent à environ une milliseconde d'intervalle, par exemple depuis le même minuteur, un des deux enregistrements peut être perdu, même pour des clés différentes. Quand un onglet se ferme ou se recharge avec une modification non enregistrée, cela peut arriver jusqu'à environ 15 millisecondes d'intervalle. Une très grande liste demande plus de temps : avec 10 000 éléments, cela peut arriver jusqu'à quelques centaines de millisecondes d'intervalle.

Les clés que `include` ou `exclude` écarte ne sont pas partagées. Un onglet ne prend pas les données enregistrées avec une autre `version`. À partir de la 4.6, il copie ces données dans `<key>.backup` avant son propre prochain enregistrement, ou dans `<key>.backup2` s'il y a déjà une copie. Si un autre onglet vide le stockage, celui-ci garde ses valeurs et les enregistre toutes à nouveau à sa prochaine modification.

Avant de l'utiliser dans une application que l'on ouvre dans deux onglets :

- Utilisez les mêmes `include` et `exclude` dans tous les onglets, ou une autre clé. Une clé qu'un onglet écarte est retirée du stockage quand cet onglet enregistre, puis de l'autre onglet.
- Écartez ce qui appartient à un seul onglet, comme l'élément ouvert ou un indicateur d'occupation : mettez-le dans `exclude` ou dans un autre store. Sinon, il suit l'autre onglet.
- N'enregistrez pas une valeur qui découle d'autres valeurs, comme un total. Deux onglets peuvent modifier des éléments différents, et le total enregistré ne correspond alors qu'à l'un d'eux. Faites-en un `computed()` : il n'est pas enregistré, il est recalculé.
- Ne comptez pas pour obtenir un `id`, comme dans `id: s.nextId++` : deux onglets peuvent alors créer deux éléments avec le même `id`. Dans une même clé de premier niveau, l'un des deux est presque toujours perdu. Dans deux clés de premier niveau, les deux restent. Utilisez `crypto.randomUUID()`.
- Chaque clé d'un objet est une place à part. De deux valeurs qui vont ensemble, comme `from` et `to`, chacune peut venir d'un onglet différent : vérifiez-les là où vous les utilisez. Un élément d'une liste n'est jamais mélangé.
- Ne laissez pas chaque onglet insister sur sa propre valeur pour une clé. Les onglets se répondraient sans fin.
- Vous pouvez utiliser `jods/persist/local` avec `jods/sync` sur le même store. Tant que `sync()` est actif, `persist/local` continue d'écrire dans `localStorage` mais ignore les valeurs enregistrées par les autres onglets, lors des événements storage comme lors de l'enregistrement, donc le serveur est le seul chemin entre onglets. Le `jods/persist` complet ne prend jamais depuis un autre onglet : `persist(localStorage, store, { key })`.
- Un onglet qui utilise encore jods 4.1 ou plus ancien écrase toute la valeur jusqu'à ce qu'il soit fermé ou rechargé. Les clés que seule votre nouvelle version possède sont alors retirées, aussi d'un nouvel onglet ouvert : un code comme `state.settings.font` peut y lever une erreur.

## IndexedDB {#lean-indexeddb-helper}

Ici, le chargement prend un instant : attendez-le avant de modifier le store :

```js
import { store } from "jods";
import { persist } from "jods/persist/indexeddb";

const notes = store({ list: [] });
await persist(notes, "notes", { dbName: "my-app", storeName: "state" });
```

jods crée la base de données et l'object store s'ils manquent. Si votre propre code a la même base ouverte, fermez cette connexion sur son événement `versionchange`, sinon la mise à niveau attend.

## Le `jods/persist` complet {#basic-usage}

```js
import { store } from "jods";
import { persist } from "jods/persist";
import { filter } from "jods/persist/filter";

const settings = store({ theme: "light", fontSize: 16, draft: "" });

persist(localStorage, settings, {
  key: "app-settings",
  filter: filter({ denyList: ["draft"] }),
  onError: (error, operation) => console.error(operation, error),
});
```

Le premier argument peut être `localStorage`, `sessionStorage` ou un [adaptateur de stockage](https://jods.run/fr/storage-adapters.md). Quand le stockage est asynchrone, `persist()` retourne une promesse : faites `await` avant de modifier le store.

### Options {#configuration-options}

| Option | Ce qu'elle fait |
| --- | --- |
| `key` | Le nom dans le stockage. `"jods"` par défaut, donc choisissez-le |
| `filter` | `filter({ denyList, allowList, sensitiveKeys, persistenceFilter })` de `jods/persist/filter`. Sans lui, ces anciennes options lèvent une erreur, et aussi un store marqué avec `NEVER_PERSIST` |
| `partial` | `(state) => part` : enregistre ce qu'elle retourne |
| `version`, `migrate` | `migrate(old)` s'exécute quand la version enregistrée est différente. Lisez-la dans `old.version` |
| `validate` | `(state) => boolean` ou `{ valid, message }`. Avec `false`, rien n'est chargé |
| `debounceMs` | Enregistre quand rien n'a changé pendant cette durée. 100 par défaut |
| `throttleMs` | Enregistre à cet intervalle, même pendant que des changements continuent d'arriver |
| `loadOnlyMode` | Charge, mais n'enregistre jamais |
| `onError` | `(error, operation) => void`, avec `"load"` ou `"save"` |
| `onSave` | `() => void`. Un enregistrement a réussi |
| `serialize`, `deserialize` | Votre propre format au lieu de JSON |

### Choisir des clés imbriquées {#selective-persistence}

Importez `filter` depuis `jods/persist/filter` quand certaines clés ne doivent pas aller dans le stockage. `allowList`, `denyList` et `sensitiveKeys` acceptent aussi des chemins :

```js
import { filter } from "jods/persist/filter";

persist(localStorage, userStore, {
  key: "user",
  filter: filter({
    allowList: ["name", "settings.theme"],
    sensitiveKeys: ["token"],
  }),
});
```

- `"token"` dans `sensitiveKeys` ou `denyList` correspond à cette clé à n'importe quelle profondeur.
- `"user.token"` correspond à un seul chemin. Pour un tableau, `"users.token"` et `"users.*.token"` désignent tous deux le token de chaque élément. `*` représente un niveau : un index de tableau ou n'importe quelle clé d'objet. Vous ne pouvez pas choisir un seul élément.
- `allowList: ["user"]` garde tout ce qui est dans `user`. `allowList: ["user.name"]` ne garde que le nom.
- `persistenceFilter` s'exécute pour chaque clé, y compris dans les éléments d'un tableau. `path` ne contient pas les index. Si votre filtre énumère ce qu'il garde, vérifiez d'abord `path[0]`, sinon le contenu des éléments est perdu.
- Un store marqué avec `NEVER_PERSIST` a aussi besoin de `filter`. Sans lui, `persist()` lève une erreur et n'enregistre rien.

### Changer la forme de vos données {#versioning-and-migrations}

Augmentez `version` et convertissez les anciennes données pas à pas :

```js
persist(localStorage, appStore, {
  key: "app-state",
  version: 3,
  migrate: old => {
    const from = Number(old.version ?? 1); // absente si vous avez enregistré sans version
    const next = { ...old };
    if (from < 2) next.theme ??= "light";
    if (from < 3) next.preferences = { fontSize: next.fontSize };
    return next;
  },
});
```

### Vérifier avec un schéma {#data-validation}

```js
import { j } from "jods/zod";

const Settings = j.object({
  theme: j.enum(["light", "dark"]),
  fontSize: j.number().min(8).max(32),
});

persist(localStorage, settings, {
  key: "app-settings",
  validate: state => Settings.safeParse(state).success,
});
```

### Plusieurs stores dans une clé {#multiple-stores}

```js
persist(localStorage, [userProfile, appSettings], { key: "app-data" });
```

Les stores ne doivent pas avoir de clé de premier niveau en commun. Si les deux ont `name`, par exemple, seul le `name` du dernier store est enregistré. Dans le store où cette clé est nouvelle, donnez-lui un autre nom. Si votre app est déjà en ligne avec les deux, changez le nom dans le premier store, car la valeur enregistrée est celle du dernier. Ou appelez `persist()` une fois pour chaque store, avec sa propre `key` : ce qui est enregistré sous l'ancienne clé n'est alors pas chargé.

### Regarder, effacer et demander {#helper-functions}

```js
import { clearPersisted, getPersisted, isPersisted } from "jods/persist";

getPersisted(localStorage, "app-state"); // les données enregistrées
clearPersisted(localStorage, "app-state"); // les supprime, ainsi que leurs copies
isPersisted(settings); // ce store est-il enregistré ?
```

Pour déconnecter quelqu'un, appelez d'abord la fonction que chaque `persist()` de cette clé a retournée, puis `clearPersisted()`. Dans cet ordre, plus rien n'est écrit.

## Quand quelque chose échoue {#error-handling}

- **Les données impossibles à charger sont conservées.** Si elles sont tronquées, ou si `migrate` ou `validate` échoue, elles restent dans le stockage. Le premier changement dans l'app les copie dans `<key>.backup` avant d'enregistrer. La première copie n'est jamais remplacée. À partir de la 6.2, une copie suivante va dans `<key>.backup2`, qui contient la plus récente. Les petites versions font la même chose, seul `jods/persist/session` ne garde que la première. Chez elles, une nouvelle `version` sans `migrate` repart de zéro et ne fait pas de copie.
- **Si un enregistrement échoue,** par exemple parce que le stockage est plein, votre app continue de fonctionner et le changement suivant réessaie. La version complète appelle `onError(error, "save")` et les petites appellent `onError(error)` : `jods/persist/local` à partir de la 4.8, `jods/persist/session` et `jods/persist/indexeddb` à partir de la 4.9. Sans `onError`, la première erreur va dans la console. La version complète, `session` et `indexeddb` font de même quand le chargement échoue. Si le navigateur bloque le stockage, les petites versions ne font rien et ne disent rien.
- **Si un enregistrement réussit,** `onSave()` est appelé. Utilisez-le avec `onError` pour qu'une ligne comme « Non enregistré » puisse disparaître : `persist(todos, "todos", { onError: () => (page.warning = "Non enregistré"), onSave: () => (page.warning = "") })`, avec `page` comme store qui n'est pas enregistré. Si `onSave` lève une erreur, l'enregistrement compte quand même : l'erreur va dans la console, et `onError` n'est pas appelé.
- **Si le stockage est illisible,** par exemple parce qu'un serveur est en panne, `jods/persist` n'enregistre rien jusqu'à ce qu'une lecture réussisse. Un store qui a déjà lu cette clé continue d'enregistrer.
- **Rien n'est écrit avant que l'app modifie le store,** ou qu'un filtre ou `migrate` change ce qui a été chargé.

**Les changements faits pendant un chargement asynchrone** sont remis par-dessus. Un objet est fusionné clé par clé, et les éléments ajoutés à la fin d'une liste vont après ceux qui sont enregistrés. Tout autre changement dans une liste enregistrée est perdu. Ne mettez donc pas un texte comme « Chargement… » dans un store enregistré : `await persist()` d'abord.

Un seul enregistrement a lieu à la fois. Après 30 secondes, le suivant ne l'attend plus. Donnez un `timeout` à `createAPIStorage`, pour qu'un enregistrement tardif n'écrase pas des données plus récentes.

## Avec l'annulation

Appelez d'abord `persist()`, puis `history()`, et faites `await` avec un stockage asynchrone. Sinon, le chargement compte comme un changement, et annuler peut ramener les valeurs de départ vides.

## Garder les onglets ouverts identiques

`jods/persist/local` le fait déjà. Avec le `jods/persist` complet, appelez aussi `syncWithBroadcastChannel(store, "my-channel")` de [`jods/sync`](https://jods.run/fr/sync/framework-integration.md).

## React et Preact {#framework-integration}

Appelez `persist()` à côté du store, en dehors de vos composants. Aucun hook n'est nécessaire :

```js
// settings.js
import { store } from "jods";
import { persist } from "jods/persist/local";

export const settings = store({ theme: "light" });
persist(settings, "settings");
```

`usePersist` de `jods/react` ou `jods/preact` fait la même chose que le `jods/persist` complet, après le premier rendu, et vous dit quand c'est fini :

```jsx
import { useJods, usePersist } from "jods/react";
import { settings } from "./settings";

function App() {
  const { theme } = useJods(settings);
  const { isLoading, error } = usePersist(localStorage, settings, {
    key: "settings",
  });
  if (isLoading) return <p>Chargement…</p>;
  return (
    <button onClick={() => settings.theme = "dark"}>
      {error ? "Non enregistré" : theme}
    </button>
  );
}
```

Utilisez l'un des deux, pas les deux. Appelez `usePersist` dans un composant qui reste sur la page. Les changements faits après son retrait ne sont pas enregistrés, et quand il revient, il charge les anciennes données par-dessus.

## Sur un serveur {#server-side-rendering-ssr}

L'enregistrement se fait dans le navigateur. Sur un serveur, les petites versions ne font rien, et `usePersist` attend que la page s'exécute dans le navigateur. Il n'y a pas de stockage de navigateur, même dans Node 25, qui a son propre `localStorage`. Écrivez donc :

```jsx
usePersist(typeof window === "undefined" ? null : localStorage, settings, {
  key: "settings",
});
```

Le serveur génère la page avec vos valeurs de départ, et les valeurs enregistrées apparaissent un instant plus tard. Avec `usePersist`, `isLoading` vaut `true` sur le serveur et au premier rendu dans le navigateur (React et Preact), donc `if (isLoading)` s'hydrate sans écart. Si vous voulez que le HTML du serveur affiche vos valeurs de départ plutôt que la ligne de chargement, omettez `if (isLoading)`. Avec `persist()` à côté du store, le premier rendu dans le navigateur peut ne pas correspondre au serveur, et React signale un problème d'hydratation (hydration) : utilisez-y `usePersist`. Une date ou un nombre aléatoire dans le premier rendu donne le même avertissement.

**Ne mettez jamais les données d'un visiteur dans un store créé dans un module du serveur.** Tous les visiteurs partagent ce store. [Dans React Router et Remix](https://jods.run/fr/guides/remix-react-router.md#server)

# 🗄️ Adaptateurs de stockage

> Le `jods/persist` complet peut enregistrer dans tout ce qui a ces trois méthodes, synchrones ou asynchrones :

```ts
interface PersistStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem?(key: string): void | Promise<void>;
}
```

`localStorage` et `sessionStorage` conviennent tels quels. Si vous n'avez besoin que d'eux, ou d'IndexedDB, les [petites versions](https://jods.run/fr/state-persistence.md#which-one) sont plus courtes à écrire et à télécharger.

```js
import { store } from "jods";
import { persist } from "jods/persist";
import { createIndexedDBStorage } from "jods/persist/adapters";

const notes = store({ list: [] });
await persist(createIndexedDBStorage("my-app", "state"), notes, {
  key: "notes",
});
```

## Prêts à l'emploi {#built-in}

Tous viennent de `jods/persist/adapters` :

| Adaptateur | Enregistre |
| --- | --- |
| `createIndexedDBStorage(dbName, storeName)` | dans IndexedDB |
| `createAPIStorage(url, token, options?)` | sur votre serveur, avec `fetch` |
| `createFallbackStorage([a, b, c])` | dans le premier qui fonctionne |
| `createMemoryStorage()` | nulle part, pour les tests |
| `createEncryptedStorage(storage, secret, { encrypt, decrypt })` | chiffré, dans un autre stockage |

### Sur votre serveur {#web-api-storage-adapter}

```js
import { createAPIStorage } from "jods/persist/adapters";

const api = createAPIStorage("https://api.example.com/state", token, {
  timeout: 10_000,
});
await persist(api, settings, { key: "settings" });
```

Il envoie `GET`, `PUT` et `DELETE` à `https://api.example.com/state/settings`, en JSON (`Content-Type: application/json`) et avec l'en-tête `Authorization: Bearer <token>`. Répondez `404` quand rien n'est encore enregistré. Cela sert à enregistrer un store entier. Pour des données ordinaires, comme une liste de commandes, appelez `fetch` vous-même.

### Le premier qui fonctionne {#composite-storage}

```js
import { createFallbackStorage, createMemoryStorage } from "jods/persist/adapters";

const storage = createFallbackStorage([
  localStorage,
  sessionStorage,
  createMemoryStorage(),
]);
```

Quand le premier stockage fonctionne de nouveau, le démarrage suivant charge sa valeur. Ce qui a été enregistré ailleurs entre-temps n'y est pas ajouté.

### Chiffré {#encrypted-storage}

**Le chiffrement intégré n'est qu'une démonstration.** Donnez vos propres fonctions, et n'oubliez pas que toute personne qui ouvre la page peut lire un secret placé dans votre JavaScript :

```js
import { createEncryptedStorage } from "jods/persist/adapters";

const storage = createEncryptedStorage(localStorage, secret, {
  encrypt: (text, secret) => myEncrypt(text, secret),
  decrypt: (text, secret) => myDecrypt(text, secret),
});
```

## Écrire le vôtre {#custom-storage-adapters}

```js
const storage = {
  async getItem(key) {
    const response = await fetch(`/api/state/${key}`);
    if (response.status === 404) return null; // rien n'est encore enregistré
    if (!response.ok) throw new Error(`Chargement impossible: ${response.status}`);
    return response.text();
  },
  async setItem(key, value) {
    const response = await fetch(`/api/state/${key}`, {
      method: "PUT",
      body: value,
    });
    if (!response.ok) throw new Error(`Enregistrement impossible: ${response.status}`);
  },
  async removeItem(key) {
    await fetch(`/api/state/${key}`, { method: "DELETE" });
  },
};
```

Trois règles protègent les données des gens :

- **Retournez `null` seulement quand rien n'est enregistré. Pour tout autre échec, levez une erreur.** Avec `null`, jods croit qu'il n'y a pas de données et peut écrire par-dessus.
- **Laissez sortir les erreurs.** `persist` les passe à `onError`, y compris quand un stockage est plein. Un adaptateur qui les écrit seulement dans la console donne l'impression d'avoir enregistré.
- **Acceptez n'importe quelle clé.** jods utilise aussi `<key>.backup` et `<key>.backup2`, pour les données qu'il n'a pas pu charger.

Pour compresser ou chiffrer, enveloppez un autre stockage de la même façon et changez le texte dans `getItem` et `setItem`.

## Le tester {#testing-storage-adapters}

```js
import { expect, test } from "vitest";
import { store } from "jods";
import { persist } from "jods/persist";
import { createMemoryStorage } from "jods/persist/adapters";

test("enregistre le compteur", () => {
  const storage = createMemoryStorage();
  const counter = store({ count: 0 });
  const stop = persist(storage, counter, { key: "counter" });

  counter.count = 42;
  stop(); // enregistre maintenant, au lieu d'après 100 ms

  expect(JSON.parse(storage.getItem("counter"))).toEqual({ count: 42 });
});
```

## Cookies dans Remix et React Router {#remix-cookie-storage}

Utilisez `createCookie()` ou `createCookieSessionStorage()` du framework dans un `loader` ou une `action`. `createCookieStorage` faisait partie de `jods/remix` et `jods/react-router`, qui [n'existent plus depuis la 5.0](https://jods.run/fr/guides/remix-react-router.md#from-version-4).

# 🗄️ Storage Adapters

> The full `jods/persist` can save in anything that has these three methods, sync or async:

```ts
interface PersistStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem?(key: string): void | Promise<void>;
}
```

`localStorage` and `sessionStorage` fit as they are. For only those, or for IndexedDB, the [small versions](https://jods.run/state-persistence.md#which-one) are shorter to write and to download.

```js
import { store } from "jods";
import { persist } from "jods/persist";
import { createIndexedDBStorage } from "jods/persist/adapters";

const notes = store({ list: [] });
await persist(createIndexedDBStorage("my-app", "state"), notes, {
  key: "notes",
});
```

## Ready to use {#built-in}

All of these come from `jods/persist/adapters`:

| Adapter | Saves |
| --- | --- |
| `createIndexedDBStorage(dbName, storeName)` | in IndexedDB |
| `createAPIStorage(url, token, options?)` | on your server, with `fetch` |
| `createFallbackStorage([a, b, c])` | in the first one that works |
| `createMemoryStorage()` | nowhere, for tests |
| `createEncryptedStorage(storage, secret, { encrypt, decrypt })` | encrypted, in another storage |

### On your server {#web-api-storage-adapter}

```js
import { createAPIStorage } from "jods/persist/adapters";

const api = createAPIStorage("https://api.example.com/state", token, {
  timeout: 10_000,
});
await persist(api, settings, { key: "settings" });
```

It sends `GET`, `PUT` and `DELETE` to `https://api.example.com/state/settings`, as JSON (`Content-Type: application/json`) and with the header `Authorization: Bearer <token>`. Answer `404` when nothing is saved yet. This is for saving a whole store. For ordinary data, such as a list of orders, call `fetch` yourself.

### The first that works {#composite-storage}

```js
import { createFallbackStorage, createMemoryStorage } from "jods/persist/adapters";

const storage = createFallbackStorage([
  localStorage,
  sessionStorage,
  createMemoryStorage(),
]);
```

When the first storage works again, the next start loads its value. What went to another one in the meantime is not merged in.

### Encrypted {#encrypted-storage}

**The built-in encryption is only a demonstration.** Give your own functions, and remember that a secret in your JavaScript can be read by anyone who opens the page:

```js
import { createEncryptedStorage } from "jods/persist/adapters";

const storage = createEncryptedStorage(localStorage, secret, {
  encrypt: (text, secret) => myEncrypt(text, secret),
  decrypt: (text, secret) => myDecrypt(text, secret),
});
```

## Write your own {#custom-storage-adapters}

```js
const storage = {
  async getItem(key) {
    const response = await fetch(`/api/state/${key}`);
    if (response.status === 404) return null; // nothing saved yet
    if (!response.ok) throw new Error(`Could not load: ${response.status}`);
    return response.text();
  },
  async setItem(key, value) {
    const response = await fetch(`/api/state/${key}`, {
      method: "PUT",
      body: value,
    });
    if (!response.ok) throw new Error(`Could not save: ${response.status}`);
  },
  async removeItem(key) {
    await fetch(`/api/state/${key}`, { method: "DELETE" });
  },
};
```

Three rules keep people's data safe:

- **Return `null` only when nothing is saved. Throw on every other failure.** After `null`, jods believes there is no data and may write over it.
- **Let errors out.** `persist` gives them to `onError`, also when a storage is full. An adapter that only logs them looks as if it had saved.
- **Accept any key.** jods also uses `<key>.backup` and `<key>.backup2`, for data it could not load.

To compress or encrypt, wrap another storage in the same way, and change the text in `getItem` and `setItem`.

## Test it {#testing-storage-adapters}

```js
import { expect, test } from "vitest";
import { store } from "jods";
import { persist } from "jods/persist";
import { createMemoryStorage } from "jods/persist/adapters";

test("saves the count", () => {
  const storage = createMemoryStorage();
  const counter = store({ count: 0 });
  const stop = persist(storage, counter, { key: "counter" });

  counter.count = 42;
  stop(); // saves now, instead of after 100 ms

  expect(JSON.parse(storage.getItem("counter"))).toEqual({ count: 42 });
});
```

## Cookies in Remix and React Router {#remix-cookie-storage}

Use `createCookie()` or `createCookieSessionStorage()` of the framework in a `loader` or an `action`. `createCookieStorage` was part of `jods/remix` and `jods/react-router`, which are [gone since 5.0](https://jods.run/guides/remix-react-router.md#from-version-4).

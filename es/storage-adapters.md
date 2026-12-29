# 🗄️ Adaptadores de almacenamiento

> El `jods/persist` completo puede guardar en cualquier cosa que tenga estos tres métodos, síncronos o asíncronos:

```ts
interface PersistStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem?(key: string): void | Promise<void>;
}
```

`localStorage` y `sessionStorage` sirven tal cual. Si solo necesitas esos, o IndexedDB, las [versiones pequeñas](https://jods.run/es/state-persistence.md#which-one) se escriben y se descargan más rápido.

```js
import { store } from "jods";
import { persist } from "jods/persist";
import { createIndexedDBStorage } from "jods/persist/adapters";

const notes = store({ list: [] });
await persist(createIndexedDBStorage("my-app", "state"), notes, {
  key: "notes",
});
```

## Listos para usar {#built-in}

Todos vienen de `jods/persist/adapters`:

| Adaptador | Guarda |
| --- | --- |
| `createIndexedDBStorage(dbName, storeName)` | en IndexedDB |
| `createAPIStorage(url, token, options?)` | en tu servidor, con `fetch` |
| `createFallbackStorage([a, b, c])` | en el primero que funcione |
| `createMemoryStorage()` | en ningún sitio, para pruebas |
| `createEncryptedStorage(storage, secret, { encrypt, decrypt })` | cifrado, en otro almacenamiento |

### En tu servidor {#web-api-storage-adapter}

```js
import { createAPIStorage } from "jods/persist/adapters";

const api = createAPIStorage("https://api.example.com/state", token, {
  timeout: 10_000,
});
await persist(api, settings, { key: "settings" });
```

Envía `GET`, `PUT` y `DELETE` a `https://api.example.com/state/settings`, como JSON (`Content-Type: application/json`) y con la cabecera `Authorization: Bearer <token>`. Responde `404` cuando aún no haya nada guardado. Esto es para guardar un store entero. Para datos normales, como una lista de pedidos, llama tú a `fetch`.

### El primero que funcione {#composite-storage}

```js
import { createFallbackStorage, createMemoryStorage } from "jods/persist/adapters";

const storage = createFallbackStorage([
  localStorage,
  sessionStorage,
  createMemoryStorage(),
]);
```

Cuando el primer almacenamiento vuelve a funcionar, el siguiente arranque carga su valor. Lo que entretanto se guardó en otro no se añade.

### Cifrado {#encrypted-storage}

**El cifrado incluido es solo una demostración.** Pasa tus propias funciones, y recuerda que cualquiera que abra la página puede leer un secreto que esté en tu JavaScript:

```js
import { createEncryptedStorage } from "jods/persist/adapters";

const storage = createEncryptedStorage(localStorage, secret, {
  encrypt: (text, secret) => myEncrypt(text, secret),
  decrypt: (text, secret) => myDecrypt(text, secret),
});
```

## Escribe el tuyo {#custom-storage-adapters}

```js
const storage = {
  async getItem(key) {
    const response = await fetch(`/api/state/${key}`);
    if (response.status === 404) return null; // aún no hay nada guardado
    if (!response.ok) throw new Error(`No se pudo cargar: ${response.status}`);
    return response.text();
  },
  async setItem(key, value) {
    const response = await fetch(`/api/state/${key}`, {
      method: "PUT",
      body: value,
    });
    if (!response.ok) throw new Error(`No se pudo guardar: ${response.status}`);
  },
  async removeItem(key) {
    await fetch(`/api/state/${key}`, { method: "DELETE" });
  },
};
```

Tres reglas protegen los datos de la gente:

- **Devuelve `null` solo cuando no haya nada guardado. En cualquier otro fallo, lanza un error.** Con `null`, jods cree que no hay datos y puede escribir encima.
- **Deja salir los errores.** `persist` los pasa a `onError`, también cuando un almacenamiento está lleno. Si un adaptador solo los escribe en la consola, parece que ha guardado.
- **Acepta cualquier clave.** jods también usa `<key>.backup` y `<key>.backup2`, para los datos que no pudo cargar.

Para comprimir o cifrar, envuelve otro almacenamiento de la misma forma y cambia el texto en `getItem` y `setItem`.

## Pruébalo {#testing-storage-adapters}

```js
import { expect, test } from "vitest";
import { store } from "jods";
import { persist } from "jods/persist";
import { createMemoryStorage } from "jods/persist/adapters";

test("guarda el contador", () => {
  const storage = createMemoryStorage();
  const counter = store({ count: 0 });
  const stop = persist(storage, counter, { key: "counter" });

  counter.count = 42;
  stop(); // guarda ahora, en vez de tras 100 ms

  expect(JSON.parse(storage.getItem("counter"))).toEqual({ count: 42 });
});
```

## Cookies en Remix y React Router {#remix-cookie-storage}

Usa `createCookie()` o `createCookieSessionStorage()` del framework en un `loader` o una `action`. `createCookieStorage` era parte de `jods/remix` y `jods/react-router`, que [ya no existen desde la 5.0](https://jods.run/es/guides/remix-react-router.md#from-version-4).

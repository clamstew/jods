---
sidebar_position: 7
---

# 🗄️ Adaptadores de almacenamiento

La persistencia de jods funciona con cualquier mecanismo de almacenamiento que implemente la interfaz estándar de almacenamiento. Este documento cubre los distintos adaptadores de almacenamiento que puedes usar con la API `persist()`.

Una vez conectado `persist(storage, store, options?)`, **las escrituras del proxy se guardan automáticamente** a través de ese adaptador tras la carga inicial. Importa los adaptadores desde `jods/persist/adapters`.

**El REST/CRUD general sigue con `fetch`.** Adaptadores como `createAPIStorage` guardan instantáneas de jods, no colecciones de recursos arbitrarias.

## Interfaz de almacenamiento

Un adaptador de almacenamiento válido debe implementar esta interfaz:

```typescript
interface PersistStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem?(key: string): void | Promise<void>;
}
```

La interfaz de almacenamiento admite implementaciones síncronas y asíncronas: jods detecta automáticamente qué modo usar según el tipo de retorno de los métodos.

## Almacenamiento del navegador integrado

### localStorage

Persiste los datos de forma indefinida hasta que se borren de forma explícita. Las mutaciones se guardan automáticamente después de que `persist` se suscriba:

```js
import { store } from "jods";
import { persist } from "jods/persist";
const settings = store({
  theme: "light",
  fontSize: 16,
});

// Persistir en localStorage
persist(localStorage, settings, { key: "app-settings" });
settings.theme = "dark"; // programa un guardado automático
```

### sessionStorage

Persiste los datos durante la sesión de la página (hasta que se cierra la pestaña):

```js
import { store } from "jods";
import { persist } from "jods/persist";

const temporaryState = store({
  currentStep: 1,
  formValues: {},
});

// Persistir en sessionStorage
persist(sessionStorage, temporaryState, { key: "wizard-state" });
```

## Adaptadores de almacenamiento personalizados

### Adaptador de IndexedDB

Puedes usar el adaptador integrado:

```js
import { store } from "jods";
import { persist } from "jods/persist";
import { createIndexedDBStorage } from "jods/persist/adapters";

const userStore = store({ name: "User", preferences: {} });
const dbStorage = createIndexedDBStorage("myAppDB", "userSettings");

persist(dbStorage, userStore, { key: "user-data" });
```

O implementar tu propia versión personalizada:

```js
// Adaptador de almacenamiento de IndexedDB
const createIndexedDBStorage = (dbName, storeName) => {
  // Abrir la conexión a la base de datos
  const openDB = () => {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(dbName, 1);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName);
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  };

  return {
    async getItem(key) {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, "readonly");
        const store = transaction.objectStore(storeName);
        const request = store.get(key);

        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error);

        // Limpiar cerrando la base de datos cuando termine la transacción
        transaction.oncomplete = () => db.close();
      });
    },

    async setItem(key, value) {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, "readwrite");
        const store = transaction.objectStore(storeName);
        const request = store.put(value, key);

        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);

        // Limpiar cerrando la base de datos cuando termine la transacción
        transaction.oncomplete = () => db.close();
      });
    },

    async removeItem(key) {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, "readwrite");
        const store = transaction.objectStore(storeName);
        const request = store.delete(key);

        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);

        // Limpiar cerrando la base de datos cuando termine la transacción
        transaction.oncomplete = () => db.close();
      });
    },
  };
};

// Uso
const indexedDBStorage = createIndexedDBStorage("myAppDB", "appState");
persist(indexedDBStorage, myStore, { key: "state" });
```

### Adaptador de almacenamiento con API web

Usa `createAPIStorage` cuando el servidor deba guardar la misma instantánea JSON que usaría localStorage. Las escrituras del proxy siguen guardándose automáticamente. Para recursos REST habituales, usa `fetch` directamente.

```js
import { store } from "jods";
import { persist } from "jods/persist";
import { createAPIStorage } from "jods/persist/adapters";

const settingsStore = store({ theme: "dark", fontSize: 16 });
const apiStorage = createAPIStorage(
  "https://api.example.com/state",
  "user-auth-token"
);

persist(apiStorage, settingsStore, { key: "settings" });
settingsStore.theme = "light"; // programa un PUT a endpoint/key
```

O implementar tu propia versión personalizada:

```js
// Adaptador de almacenamiento de API REST
const createAPIStorage = (endpoint, authToken) => {
  return {
    async getItem(key) {
      try {
        const response = await fetch(`${endpoint}/${key}`, {
          headers: {
            Authorization: `Bearer ${authToken}`,
            "Content-Type": "application/json",
          },
        });

        if (!response.ok) {
          if (response.status === 404) {
            return null; // Elemento no encontrado
          }
          throw new Error(`API error: ${response.status}`);
        }

        const data = await response.text();
        return data;
      } catch (error) {
        console.error("No se pudo obtener el elemento:", error);
        return null;
      }
    },

    async setItem(key, value) {
      try {
        const response = await fetch(`${endpoint}/${key}`, {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${authToken}`,
            "Content-Type": "application/json",
          },
          body: value,
        });

        if (!response.ok) {
          throw new Error(`API error: ${response.status}`);
        }
      } catch (error) {
        console.error("No se pudo establecer el elemento:", error);
        throw error;
      }
    },

    async removeItem(key) {
      try {
        const response = await fetch(`${endpoint}/${key}`, {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${authToken}`,
            "Content-Type": "application/json",
          },
        });

        if (!response.ok) {
          throw new Error(`API error: ${response.status}`);
        }
      } catch (error) {
        console.error("No se pudo eliminar el elemento:", error);
        throw error;
      }
    },
  };
};

// Uso
const apiStorage = createAPIStorage(
  "https://api.example.com/state",
  "user-auth-token"
);
persist(apiStorage, userSettings, { key: "settings" });
```

### Adaptador de almacenamiento en memoria

Útil para pruebas o almacenamiento temporal:

Puedes usar el adaptador integrado:

```js
import { store } from "jods";
import { persist } from "jods/persist";
import { createMemoryStorage } from "jods/persist/adapters";

const tempStore = store({ value: "temporary" });
const memoryStorage = createMemoryStorage();

persist(memoryStorage, tempStore, { key: "temp" });

// El almacenamiento en memoria tiene métodos auxiliares adicionales
memoryStorage.clear(); // Borrar todos los datos
const allData = memoryStorage.getAll(); // Obtener todos los datos almacenados
```

O implementar tu propia versión personalizada:

```js
// Adaptador de almacenamiento en memoria
const createMemoryStorage = (initialData = {}) => {
  let storage = { ...initialData };

  return {
    getItem(key) {
      return storage[key] || null;
    },

    setItem(key, value) {
      storage[key] = value;
    },

    removeItem(key) {
      delete storage[key];
    },

    // Método auxiliar para borrar todos los datos (no lo exige la interfaz)
    clear() {
      storage = {};
    },
  };
};

// Uso
const memoryStorage = createMemoryStorage();
persist(memoryStorage, tempStore, { key: "temp" });
```

## Adaptadores de almacenamiento específicos de frameworks

### Almacenamiento de cookies de Remix

Para persistencia del lado del servidor en aplicaciones Remix:

```js
import { createCookieStorage } from "jods/remix";
import { json } from "@remix-run/node";

// Crear almacenamiento de cookies
const cookieStorage = createCookieStorage({
  cookie: {
    name: "app_session",
    secrets: ["your-secret-key"],
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 1 semana
  },
});

// En tu loader
export async function loader({ request }) {
  // Cargar datos persistidos desde la cookie
  const persistedData = await cookieStorage.getItem("user-prefs");

  // Parsear y usar los datos
  if (persistedData) {
    try {
      const parsedData = JSON.parse(persistedData);
      // Hacer algo con los datos...
    } catch (e) {
      console.error("No se pudieron parsear los datos persistidos", e);
    }
  }

  return json({
    /* tu respuesta */
  });
}

// En tu action
export async function action({ request }) {
  // Actualizar los datos
  const formData = await request.formData();

  // Crear la respuesta con headers
  const headers = new Headers();
  await cookieStorage.setItem(
    "user-prefs",
    JSON.stringify({
      theme: formData.get("theme"),
    }),
    { headers }
  );

  return json({ success: true }, { headers });
}
```

## Patrones de almacenamiento

### Almacenamiento compuesto

Combina varios mecanismos de almacenamiento:

Puedes usar el adaptador integrado:

```js
import { store } from "jods";
import { persist } from "jods/persist";
import {
  createFallbackStorage,
  createMemoryStorage,
} from "jods/persist/adapters";

// Crear un almacenamiento que primero prueba localStorage, luego sessionStorage
// y finalmente recurre al almacenamiento en memoria
const fallbackStorage = createFallbackStorage([
  localStorage,
  sessionStorage,
  createMemoryStorage(),
]);

const appState = store({
  theme: "light",
  fontSize: 16,
});

persist(fallbackStorage, appState, { key: "app-state" });
```

O implementar tu propia versión personalizada:

```js
// Almacenamiento que primero prueba localStorage, luego sessionStorage
// y finalmente recurre al almacenamiento en memoria
const createFallbackStorage = () => {
  const memoryStorage = createMemoryStorage();

  const isStorageAvailable = (storage) => {
    try {
      storage.setItem("test", "test");
      storage.removeItem("test");
      return true;
    } catch (e) {
      return false;
    }
  };

  const localStorageAvailable =
    typeof window !== "undefined" && isStorageAvailable(localStorage);
  const sessionStorageAvailable =
    typeof window !== "undefined" && isStorageAvailable(sessionStorage);

  return {
    async getItem(key) {
      if (localStorageAvailable) {
        const value = localStorage.getItem(key);
        if (value !== null) return value;
      }

      if (sessionStorageAvailable) {
        const value = sessionStorage.getItem(key);
        if (value !== null) return value;
      }

      return memoryStorage.getItem(key);
    },

    async setItem(key, value) {
      if (localStorageAvailable) {
        try {
          localStorage.setItem(key, value);
          return;
        } catch (e) {
          console.warn(
            "Falló setItem de localStorage, se recurre a sessionStorage"
          );
        }
      }

      if (sessionStorageAvailable) {
        try {
          sessionStorage.setItem(key, value);
          return;
        } catch (e) {
          console.warn(
            "Falló setItem de sessionStorage, se recurre al almacenamiento en memoria"
          );
        }
      }

      memoryStorage.setItem(key, value);
    },

    async removeItem(key) {
      if (localStorageAvailable) {
        localStorage.removeItem(key);
      }

      if (sessionStorageAvailable) {
        sessionStorage.removeItem(key);
      }

      memoryStorage.removeItem(key);
    },
  };
};

// Uso
const fallbackStorage = createFallbackStorage();
persist(fallbackStorage, appState, { key: "app-state" });
```

### Almacenamiento cifrado

Añade cifrado para datos sensibles:

Puedes usar el adaptador integrado (ten en cuenta que el cifrado integrado es básico y solo sirve de demostración):

```js
import { store } from "jods";
import { persist } from "jods/persist";
import { createEncryptedStorage } from "jods/persist/adapters";

// Uso básico con cifrado integrado (solo para datos no sensibles)
const secureStorage = createEncryptedStorage(localStorage, "my-secret-key");

// Para producción o datos sensibles, usa una biblioteca de cifrado adecuada
import CryptoJS from "crypto-js";

const productionSecureStorage = createEncryptedStorage(
  localStorage,
  "my-secret-key",
  {
    encrypt: (text, secret) => CryptoJS.AES.encrypt(text, secret).toString(),
    decrypt: (encrypted, secret) => {
      try {
        const bytes = CryptoJS.AES.decrypt(encrypted, secret);
        return bytes.toString(CryptoJS.enc.Utf8);
      } catch (e) {
        return null;
      }
    },
  }
);

const appSettings = store({
  username: "user123",
  preferences: { theme: "dark" },
});

persist(productionSecureStorage, appSettings, { key: "secure-settings" });
```

O implementar tu propia versión personalizada:

```js
// Ejemplo sencillo de cifrado (NOTA: no está listo para producción)
const createEncryptedStorage = (baseStorage, secret) => {
  // Funciones sencillas de cifrado/descifrado
  const encrypt = (text) => {
    // En una app real, usa una biblioteca de cifrado adecuada
    // Esto es solo una demostración
    return btoa(
      text
        .split("")
        .map((char) =>
          String.fromCharCode(char.charCodeAt(0) + (secret.charCodeAt(0) % 10))
        )
        .join("")
    );
  };

  const decrypt = (encryptedText) => {
    try {
      // En una app real, usa una biblioteca de cifrado adecuada
      // Esto es solo una demostración
      return atob(encryptedText)
        .split("")
        .map((char) =>
          String.fromCharCode(char.charCodeAt(0) - (secret.charCodeAt(0) % 10))
        )
        .join("");
    } catch (e) {
      console.error("No se pudieron descifrar los datos");
      return null;
    }
  };

  return {
    async getItem(key) {
      const encryptedData = await baseStorage.getItem(key);
      if (!encryptedData) return null;
      return decrypt(encryptedData);
    },

    async setItem(key, value) {
      const encryptedValue = encrypt(value);
      await baseStorage.setItem(key, encryptedValue);
    },

    async removeItem(key) {
      await baseStorage.removeItem(key);
    },
  };
};

// Uso
const encryptedStorage = createEncryptedStorage(localStorage, "my-secret-key");
persist(encryptedStorage, appSettings, { key: "secure-settings" });
```

### Almacenamiento con gestión de cuota

Maneja los límites de cuota de almacenamiento:

```js
// Adaptador de almacenamiento que gestiona errores de cuota superada
const createQuotaManagementStorage = (baseStorage, quotaErrorHandler) => {
  return {
    async getItem(key) {
      return baseStorage.getItem(key);
    },

    async setItem(key, value) {
      try {
        await baseStorage.setItem(key, value);
      } catch (error) {
        // Comprobar si es un error de cuota
        if (
          error instanceof DOMException &&
          (error.code === 22 ||
            error.code === 1014 ||
            error.name === "QuotaExceededError" ||
            error.name === "NS_ERROR_DOM_QUOTA_REACHED")
        ) {
          // Llamar al manejador para tratar el error de cuota
          if (quotaErrorHandler) {
            await quotaErrorHandler(key, value, baseStorage);
          } else {
            throw error; // Volver a lanzar si no hay manejador
          }
        } else {
          throw error; // Otros errores
        }
      }
    },

    async removeItem(key) {
      return baseStorage.removeItem(key);
    },
  };
};

// Manejador de ejemplo que elimina elementos antiguos para hacer espacio
const handleQuotaError = async (key, value, storage) => {
  try {
    // Obtener una lista de todas las claves (la implementación depende de tu almacenamiento)
    const allKeys = Object.keys(localStorage);

    // Ordenar por alguna prioridad (ejemplo: primero los más antiguos)
    const oldestKey = allKeys
      .filter((k) => k !== key && k.startsWith("app-"))
      .sort()[0];

    if (oldestKey) {
      // Eliminar un elemento antiguo para hacer espacio
      await storage.removeItem(oldestKey);
      console.log(`Se eliminó ${oldestKey} para hacer espacio`);

      // Intentar de nuevo
      await storage.setItem(key, value);
    } else {
      throw new Error("Cuota de almacenamiento superada y no hay elementos que eliminar");
    }
  } catch (e) {
    console.error("No se pudo gestionar el error de cuota:", e);
    throw e;
  }
};

// Uso
const quotaStorage = createQuotaManagementStorage(
  localStorage,
  handleQuotaError
);
persist(quotaStorage, largeDataStore, { key: "large-data" });
```

## Buenas prácticas

### Manejo de errores

Incluye siempre manejo de errores con tus adaptadores de almacenamiento:

```js
const createRobustStorage = (baseStorage) => {
  return {
    async getItem(key) {
      try {
        return await baseStorage.getItem(key);
      } catch (error) {
        console.error(`No se pudo obtener el elemento ${key}:`, error);
        return null;
      }
    },

    async setItem(key, value) {
      try {
        await baseStorage.setItem(key, value);
      } catch (error) {
        console.error(`No se pudo establecer el elemento ${key}:`, error);
        // Quizá quieras reintentar, recurrir a otro almacenamiento o avisar al usuario
        throw error;
      }
    },

    async removeItem(key) {
      try {
        await baseStorage.removeItem(key);
      } catch (error) {
        console.error(`No se pudo eliminar el elemento ${key}:`, error);
        // Manejar el error de forma adecuada
      }
    },
  };
};
```

### Detección de disponibilidad del almacenamiento

Comprueba siempre si el almacenamiento está disponible antes de usarlo:

```js
const isStorageAvailable = (type) => {
  try {
    const storage = window[type];
    const testKey = "__storage_test__";
    storage.setItem(testKey, testKey);
    storage.removeItem(testKey);
    return true;
  } catch (e) {
    return false;
  }
};

// Uso
const storage = isStorageAvailable("localStorage")
  ? localStorage
  : createMemoryStorage();
persist(storage, myStore, { key: "app-data" });
```

### Compresión de datos

Para objetos de estado grandes, considera comprimir los datos:

```js
// Ejemplo con una biblioteca de compresión sencilla (tendrías que incluir esa biblioteca)
const createCompressedStorage = (baseStorage) => {
  return {
    async getItem(key) {
      const compressedData = await baseStorage.getItem(key);
      if (!compressedData) return null;

      try {
        // Usa aquí tu biblioteca de compresión
        return decompressData(compressedData);
      } catch (error) {
        console.error("No se pudieron descomprimir los datos:", error);
        return null;
      }
    },

    async setItem(key, value) {
      try {
        // Usa aquí tu biblioteca de compresión
        const compressed = compressData(value);
        await baseStorage.setItem(key, compressed);
      } catch (error) {
        console.error("No se pudieron comprimir o guardar los datos:", error);
        throw error;
      }
    },

    async removeItem(key) {
      await baseStorage.removeItem(key);
    },
  };
};

// Estas funciones usarían la biblioteca de compresión que hayas elegido
function compressData(data) {
  // Implementación de ejemplo con una biblioteca de compresión hipotética
  return LZString.compress(data);
}

function decompressData(compressedData) {
  // Implementación de ejemplo con una biblioteca de compresión hipotética
  return LZString.decompress(compressedData);
}
```

## Pruebas de adaptadores de almacenamiento

Crea adaptadores de almacenamiento simulados para las pruebas:

```js
// Almacenamiento simulado para pruebas
const createMockStorage = (initialData = {}) => {
  let storage = { ...initialData };

  return {
    getItem: jest.fn((key) => storage[key] || null),
    setItem: jest.fn((key, value) => {
      storage[key] = value;
    }),
    removeItem: jest.fn((key) => {
      delete storage[key];
    }),

    // Métodos auxiliares para las pruebas
    _getData: () => ({ ...storage }),
    _clear: () => {
      storage = {};
    },
    _resetMocks: () => {
      jest.clearAllMocks();
    },
  };
};

// Uso en tests
describe("pruebas de persistencia", () => {
  let mockStorage;
  let testStore;

  beforeEach(() => {
    mockStorage = createMockStorage({ "existing-key": "existing-value" });
    testStore = store({ count: 0 });
  });

  test("debería persistir los cambios del store en el almacenamiento", () => {
    persist(mockStorage, testStore, { key: "test-store" });

    // Modificar el store
    testStore.count = 42;

    // Comprobar que se llamó a setItem con los datos correctos
    expect(mockStorage.setItem).toHaveBeenCalled();
    expect(JSON.parse(mockStorage.setItem.mock.calls[0][1])).toEqual({
      count: 42,
    });
  });
});
```

## Conclusión

Al implementar adaptadores de almacenamiento personalizados, puedes persistir el estado de jods en prácticamente cualquier mecanismo de almacenamiento, desde el almacenamiento del navegador hasta APIs remotas, bases de datos o incluso sistemas personalizados. La interfaz flexible facilita añadir persistencia a tu aplicación mientras mantienes el control sobre dónde y cómo se almacenan tus datos.

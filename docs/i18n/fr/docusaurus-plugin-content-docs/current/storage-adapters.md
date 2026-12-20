---
sidebar_position: 7
---

# 🗄️ Adaptateurs de stockage

La persistance de jods fonctionne avec tout mécanisme de stockage qui implémente l'interface de stockage standard. Ce document couvre les différents adaptateurs de stockage que vous pouvez utiliser avec l'API `persist()`.

Une fois `persist(storage, store, options?)` connecté, **les écritures du proxy se sauvegardent automatiquement** via cet adaptateur après le chargement initial. Importez les adaptateurs depuis `jods/persist/adapters`.

**Le REST/CRUD général reste avec `fetch`.** Des adaptateurs comme `createAPIStorage` stockent des instantanés jods, pas des collections de ressources arbitraires.

## Interface de stockage

Un adaptateur de stockage valide doit implémenter cette interface :

```typescript
interface PersistStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem?(key: string): void | Promise<void>;
}
```

L'interface de stockage prend en charge les implémentations synchrones et asynchrones : jods détecte automatiquement quel mode utiliser selon le type de retour des méthodes.

## Stockage navigateur intégré

### localStorage

Persiste les données indéfiniment jusqu'à un effacement explicite. Les mutations se sauvegardent automatiquement après que `persist` s'est abonné :

```js
import { store } from "jods";
import { persist } from "jods/persist";
const settings = store({
  theme: "light",
  fontSize: 16,
});

// Persister dans localStorage
persist(localStorage, settings, { key: "app-settings" });
settings.theme = "dark"; // planifie une sauvegarde automatique
```

### sessionStorage

Persiste les données pendant la durée de la session de page (jusqu'à la fermeture de l'onglet) :

```js
import { store } from "jods";
import { persist } from "jods/persist";

const temporaryState = store({
  currentStep: 1,
  formValues: {},
});

// Persister dans sessionStorage
persist(sessionStorage, temporaryState, { key: "wizard-state" });
```

## Adaptateurs de stockage personnalisés

### Adaptateur IndexedDB

Vous pouvez utiliser l'adaptateur intégré :

```js
import { store } from "jods";
import { persist } from "jods/persist";
import { createIndexedDBStorage } from "jods/persist/adapters";

const userStore = store({ name: "User", preferences: {} });
const dbStorage = createIndexedDBStorage("myAppDB", "userSettings");

persist(dbStorage, userStore, { key: "user-data" });
```

Ou implémenter votre propre version personnalisée :

```js
// Adaptateur de stockage IndexedDB
const createIndexedDBStorage = (dbName, storeName) => {
  // Ouvrir la connexion à la base de données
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

        // Nettoyer en fermant la base de données une fois la transaction terminée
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

        // Nettoyer en fermant la base de données une fois la transaction terminée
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

        // Nettoyer en fermant la base de données une fois la transaction terminée
        transaction.oncomplete = () => db.close();
      });
    },
  };
};

// Utilisation
const indexedDBStorage = createIndexedDBStorage("myAppDB", "appState");
persist(indexedDBStorage, myStore, { key: "state" });
```

### Adaptateur de stockage API web

Utilisez `createAPIStorage` lorsque le serveur doit conserver le même instantané JSON que localStorage. Les écritures du proxy se sauvegardent toujours automatiquement. Pour les ressources REST ordinaires, utilisez `fetch` directement.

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
settingsStore.theme = "light"; // planifie un PUT vers endpoint/key
```

Ou implémenter votre propre version personnalisée :

```js
// Adaptateur de stockage API REST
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
            return null; // Élément introuvable
          }
          throw new Error(`API error: ${response.status}`);
        }

        const data = await response.text();
        return data;
      } catch (error) {
        console.error("Échec de la lecture de l'élément :", error);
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
        console.error("Échec de l'écriture de l'élément :", error);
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
        console.error("Échec de la suppression de l'élément :", error);
        throw error;
      }
    },
  };
};

// Utilisation
const apiStorage = createAPIStorage(
  "https://api.example.com/state",
  "user-auth-token"
);
persist(apiStorage, userSettings, { key: "settings" });
```

### Adaptateur de stockage en mémoire

Utile pour les tests ou le stockage temporaire :

Vous pouvez utiliser l'adaptateur intégré :

```js
import { store } from "jods";
import { persist } from "jods/persist";
import { createMemoryStorage } from "jods/persist/adapters";

const tempStore = store({ value: "temporary" });
const memoryStorage = createMemoryStorage();

persist(memoryStorage, tempStore, { key: "temp" });

// Le stockage en mémoire a des méthodes utilitaires supplémentaires
memoryStorage.clear(); // Effacer toutes les données
const allData = memoryStorage.getAll(); // Obtenir toutes les données stockées
```

Ou implémenter votre propre version personnalisée :

```js
// Adaptateur de stockage en mémoire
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

    // Méthode utilitaire pour effacer toutes les données (non exigée par l'interface)
    clear() {
      storage = {};
    },
  };
};

// Utilisation
const memoryStorage = createMemoryStorage();
persist(memoryStorage, tempStore, { key: "temp" });
```

## Adaptateurs de stockage spécifiques aux frameworks

### Stockage par cookie Remix

Pour une persistance côté serveur dans les applications Remix :

```js
import { createCookieStorage } from "jods/remix";
import { json } from "@remix-run/node";

// Créer le stockage par cookie
const cookieStorage = createCookieStorage({
  cookie: {
    name: "app_session",
    secrets: ["your-secret-key"],
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 1 semaine
  },
});

// Dans votre loader
export async function loader({ request }) {
  // Charger les données persistées depuis le cookie
  const persistedData = await cookieStorage.getItem("user-prefs");

  // Analyser et utiliser les données
  if (persistedData) {
    try {
      const parsedData = JSON.parse(persistedData);
      // Faire quelque chose avec les données...
    } catch (e) {
      console.error("Échec de l'analyse des données persistées", e);
    }
  }

  return json({
    /* votre réponse */
  });
}

// Dans votre action
export async function action({ request }) {
  // Mettre à jour les données
  const formData = await request.formData();

  // Créer la réponse avec les headers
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

## Modèles de stockage

### Stockage composite

Combinez plusieurs mécanismes de stockage :

Vous pouvez utiliser l'adaptateur intégré :

```js
import { store } from "jods";
import { persist } from "jods/persist";
import {
  createFallbackStorage,
  createMemoryStorage,
} from "jods/persist/adapters";

// Créer un stockage qui essaie d'abord localStorage, se rabat sur sessionStorage,
// et enfin se rabat sur le stockage en mémoire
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

Ou implémenter votre propre version personnalisée :

```js
// Stockage qui essaie d'abord localStorage, se rabat sur sessionStorage,
// et enfin se rabat sur le stockage en mémoire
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
            "Échec de setItem de localStorage, repli sur sessionStorage"
          );
        }
      }

      if (sessionStorageAvailable) {
        try {
          sessionStorage.setItem(key, value);
          return;
        } catch (e) {
          console.warn(
            "Échec de setItem de sessionStorage, repli sur le stockage en mémoire"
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

// Utilisation
const fallbackStorage = createFallbackStorage();
persist(fallbackStorage, appState, { key: "app-state" });
```

### Stockage chiffré

Ajoutez le chiffrement pour les données sensibles :

Vous pouvez utiliser l'adaptateur intégré (notez que le chiffrement intégré est basique et destiné uniquement à la démonstration) :

```js
import { store } from "jods";
import { persist } from "jods/persist";
import { createEncryptedStorage } from "jods/persist/adapters";

// Utilisation de base avec le chiffrement intégré (uniquement pour des données non sensibles)
const secureStorage = createEncryptedStorage(localStorage, "my-secret-key");

// Pour la production ou des données sensibles, utilisez une bibliothèque de chiffrement appropriée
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

Ou implémenter votre propre version personnalisée :

```js
// Exemple simple de chiffrement (NOTE : pas prêt pour la production)
const createEncryptedStorage = (baseStorage, secret) => {
  // Fonctions simples de chiffrement/déchiffrement
  const encrypt = (text) => {
    // Dans une vraie app, utilisez une bibliothèque de chiffrement appropriée
    // Ceci n'est qu'une démonstration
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
      // Dans une vraie app, utilisez une bibliothèque de chiffrement appropriée
      // Ceci n'est qu'une démonstration
      return atob(encryptedText)
        .split("")
        .map((char) =>
          String.fromCharCode(char.charCodeAt(0) - (secret.charCodeAt(0) % 10))
        )
        .join("");
    } catch (e) {
      console.error("Échec du déchiffrement des données");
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

// Utilisation
const encryptedStorage = createEncryptedStorage(localStorage, "my-secret-key");
persist(encryptedStorage, appSettings, { key: "secure-settings" });
```

### Stockage avec gestion de quota

Gérez les limites de quota de stockage :

```js
// Adaptateur de stockage qui gère les erreurs de quota dépassé
const createQuotaManagementStorage = (baseStorage, quotaErrorHandler) => {
  return {
    async getItem(key) {
      return baseStorage.getItem(key);
    },

    async setItem(key, value) {
      try {
        await baseStorage.setItem(key, value);
      } catch (error) {
        // Vérifier s'il s'agit d'une erreur de quota
        if (
          error instanceof DOMException &&
          (error.code === 22 ||
            error.code === 1014 ||
            error.name === "QuotaExceededError" ||
            error.name === "NS_ERROR_DOM_QUOTA_REACHED")
        ) {
          // Appeler le gestionnaire pour traiter l'erreur de quota
          if (quotaErrorHandler) {
            await quotaErrorHandler(key, value, baseStorage);
          } else {
            throw error; // Relancer s'il n'y a pas de gestionnaire
          }
        } else {
          throw error; // Autres erreurs
        }
      }
    },

    async removeItem(key) {
      return baseStorage.removeItem(key);
    },
  };
};

// Gestionnaire d'exemple qui retire d'anciens éléments pour faire de la place
const handleQuotaError = async (key, value, storage) => {
  try {
    // Obtenir une liste de toutes les clés (l'implémentation dépend de votre stockage)
    const allKeys = Object.keys(localStorage);

    // Trier selon une priorité (exemple : les plus anciens d'abord)
    const oldestKey = allKeys
      .filter((k) => k !== key && k.startsWith("app-"))
      .sort()[0];

    if (oldestKey) {
      // Retirer un ancien élément pour faire de la place
      await storage.removeItem(oldestKey);
      console.log(`Suppression de ${oldestKey} pour faire de la place`);

      // Réessayer
      await storage.setItem(key, value);
    } else {
      throw new Error("Quota de stockage dépassé et aucun élément à retirer");
    }
  } catch (e) {
    console.error("Échec de la gestion de l'erreur de quota :", e);
    throw e;
  }
};

// Utilisation
const quotaStorage = createQuotaManagementStorage(
  localStorage,
  handleQuotaError
);
persist(quotaStorage, largeDataStore, { key: "large-data" });
```

## Bonnes pratiques

### Gestion des erreurs

Incluez toujours une gestion des erreurs avec vos adaptateurs de stockage :

```js
const createRobustStorage = (baseStorage) => {
  return {
    async getItem(key) {
      try {
        return await baseStorage.getItem(key);
      } catch (error) {
        console.error(`Échec de la lecture de l'élément ${key} :`, error);
        return null;
      }
    },

    async setItem(key, value) {
      try {
        await baseStorage.setItem(key, value);
      } catch (error) {
        console.error(`Échec de l'écriture de l'élément ${key} :`, error);
        // Vous pourriez vouloir réessayer, vous rabattre sur un autre stockage, ou avertir l'utilisateur
        throw error;
      }
    },

    async removeItem(key) {
      try {
        await baseStorage.removeItem(key);
      } catch (error) {
        console.error(`Échec de la suppression de l'élément ${key} :`, error);
        // Gérer l'erreur de façon appropriée
      }
    },
  };
};
```

### Détection de disponibilité du stockage

Vérifiez toujours si le stockage est disponible avant de l'utiliser :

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

// Utilisation
const storage = isStorageAvailable("localStorage")
  ? localStorage
  : createMemoryStorage();
persist(storage, myStore, { key: "app-data" });
```

### Compression des données

Pour de grands objets d'état, envisagez de compresser les données :

```js
// Exemple avec une bibliothèque de compression simple (vous devrez inclure une telle bibliothèque)
const createCompressedStorage = (baseStorage) => {
  return {
    async getItem(key) {
      const compressedData = await baseStorage.getItem(key);
      if (!compressedData) return null;

      try {
        // Utilisez ici votre bibliothèque de compression
        return decompressData(compressedData);
      } catch (error) {
        console.error("Échec de la décompression des données :", error);
        return null;
      }
    },

    async setItem(key, value) {
      try {
        // Utilisez ici votre bibliothèque de compression
        const compressed = compressData(value);
        await baseStorage.setItem(key, compressed);
      } catch (error) {
        console.error("Échec de la compression ou de la sauvegarde des données :", error);
        throw error;
      }
    },

    async removeItem(key) {
      await baseStorage.removeItem(key);
    },
  };
};

// Ces fonctions utiliseraient la bibliothèque de compression que vous avez choisie
function compressData(data) {
  // Implémentation d'exemple avec une bibliothèque de compression hypothétique
  return LZString.compress(data);
}

function decompressData(compressedData) {
  // Implémentation d'exemple avec une bibliothèque de compression hypothétique
  return LZString.decompress(compressedData);
}
```

## Tests des adaptateurs de stockage

Créez des adaptateurs de stockage simulés pour les tests :

```js
// Stockage simulé pour les tests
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

    // Méthodes utilitaires pour les tests
    _getData: () => ({ ...storage }),
    _clear: () => {
      storage = {};
    },
    _resetMocks: () => {
      jest.clearAllMocks();
    },
  };
};

// Utilisation dans les tests
describe("tests de persistance", () => {
  let mockStorage;
  let testStore;

  beforeEach(() => {
    mockStorage = createMockStorage({ "existing-key": "existing-value" });
    testStore = store({ count: 0 });
  });

  test("devrait persister les changements du store dans le stockage", () => {
    persist(mockStorage, testStore, { key: "test-store" });

    // Modifier le store
    testStore.count = 42;

    // Vérifier que setItem a été appelé avec les bonnes données
    expect(mockStorage.setItem).toHaveBeenCalled();
    expect(JSON.parse(mockStorage.setItem.mock.calls[0][1])).toEqual({
      count: 42,
    });
  });
});
```

## Conclusion

En implémentant des adaptateurs de stockage personnalisés, vous pouvez persister l'état jods vers pratiquement n'importe quel mécanisme de stockage, du stockage navigateur aux API distantes, bases de données, ou même des systèmes personnalisés. L'interface flexible facilite l'ajout de la persistance à votre application tout en gardant le contrôle sur l'endroit et la façon dont vos données sont stockées.

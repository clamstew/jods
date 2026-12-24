---
sidebar_position: 6
---

# 💾 Persistencia de estado

jods incluye capacidades de persistencia integradas. Puedes guardar y restaurar el estado entre recargas de página, sesiones del navegador o dispositivos.

## Guardado automático impulsado por el proxy

`persist()` carga cualquier instantánea existente en el store y luego **se suscribe al proxy reactivo**. Cada mutación posterior programa un guardado a través del adaptador de almacenamiento. No llamas a `save` tú mismo para las actualizaciones habituales.

Los adaptadores locales cubren el navegador:

- `jods/persist/local` / `jods/persist/session` - helpers ligeros store-first para `localStorage` / `sessionStorage`
- `jods/persist/indexeddb` - helper ligero store-first para IndexedDB
- `localStorage` / `sessionStorage` - pásalos directamente a `jods/persist`
- `createIndexedDBStorage` - adaptador IndexedDB para `jods/persist` (`jods/persist/adapters`)
- `createFallbackStorage` - prueba varios backends en orden (`jods/persist/adapters`)

Las instantáneas del servidor usan `createAPIStorage` de `jods/persist/adapters`. Hace PUT del store serializado bajo `endpoint/key`.

**El REST/CRUD general sigue con `fetch`.** Persist está pensado para instantáneas de stores, no como sustituto de las APIs de recursos.

```js
import { store } from "jods";
import { persist } from "jods/persist";

const counter = store({ count: 0 });

// Cargar una vez, luego guardar automáticamente en cada escritura del proxy
const cleanup = persist(localStorage, counter, {
  key: "counter-app",
  debounceMs: 100, // por defecto; agrupa escrituras rápidas
});

counter.count = 5; // programa un guardado: sin llamada manual a persist

cleanup(); // cancelar la suscripción y dejar de guardar
```

Con `localStorage` y `sessionStorage`, la última escritura también se guarda al cerrar la página. El `jods/persist` completo también guarda cuando la página se oculta, porque un teléfono puede terminar una página oculta sin cerrarla. `jods/persist/indexeddb` empieza su último guardado al cerrar la página. Otros almacenamientos pueden no terminar a tiempo.

Los valores se guardan como JSON. Un `Date` vuelve como cadena ISO, `NaN` como `null`, y un `Map` o `Set` como `{}`. Una clave borrada o `undefined` no se guarda, así que tras recargar vuelve a tener su valor inicial. Usa `null` para «nada».

## Helpers ligeros local y session

Cuando la app solo necesita Web Storage del navegador, importa `persist` desde `jods/persist/local` o `jods/persist/session`. Estas entradas leen el almacenamiento dentro de `try/catch` (seguro para SSR y almacenamiento bloqueado), serializan con `JSON.stringify(store)`, fusionan objetos anidados e ítems de array al cargar para que las propiedades `computed()` en vivo se mantengan, y omiten `__proto__`, `constructor` y `prototype` en todos los niveles. Una clave `version` del store se persiste a menos que se establezca `options.version`.

```js
import { store } from "jods";
import { persist } from "jods/persist/local";

const counter = store({ count: 0 });
const cleanup = persist(counter, "counter-app");

counter.count = 5;
cleanup(); // cancelar la suscripción, limpiar el temporizador de debounce, volcar un guardado pendiente
```

Opciones: `key` (por defecto `"jods"`), `debounceMs` (por defecto `100`), `include` / `exclude` de primer nivel, `version` / `migrate`, y [`validate`](#validate-local) en `jods/persist/local`. Usa el `jods/persist` completo para adaptadores personalizados, claves multi-store y filtros anidados.

### Revisa lo que se guardó {#validate-local}

Los datos guardados pueden ser más antiguos que tu app, o estar dañados. Entonces una lista puede ser de pronto un texto, y `render()` falla. Con `validate`, `jods/persist/local` carga solo lo que tu app puede usar:

```js
persist(todos, "todos", {
  validate: (data) => Array.isArray(data.items),
});
```

Si devuelve `false` o lanza un error, no se carga nada y el store conserva sus propios valores. El siguiente guardado copia los datos anteriores a `<key>.backup`, salvo que ya haya una copia. Con zod: `validate: (data) => Schema.safeParse(data).success`.

- **Campos nuevos:** hazlos opcionales en la revisión, o añádelos en `migrate`. Si no, se rechazan todos los datos anteriores
- **La revisión recibe el JSON guardado.** Ahí una fecha es texto, y `version` también está incluida
- **Solo mira los datos.** No los cambies en `validate`, y tampoco el store
- **La copia necesita espacio.** Si no cabe en el almacenamiento, tampoco se guardan los cambios nuevos

### Dos pestañas con `jods/persist/local` {#two-tabs-with-jodspersistlocal}

Cuando dos pestañas usan la misma clave de almacenamiento, `jods/persist/local` conserva los cambios de ambas. Lo hace para cada clave de primer nivel del store:

- Si solo la otra pestaña cambió una clave, esta pestaña toma el valor nuevo después de que la otra guarde. Una clave borrada allí también se borra aquí.
- Si esta pestaña cambió una clave, su valor se queda y se guarda. El texto que aún no se ha guardado no se reemplaza.
- Si ambas pestañas cambiaron la misma clave antes de que una viera el guardado de la otra, gana el último guardado para toda esa clave. Dos pestañas que añaden a la misma lista en el mismo momento conservan solo uno de los dos elementos.
- El navegador no bloquea `localStorage`. Si dos pestañas guardan con cerca de un milisegundo de diferencia, por ejemplo desde el mismo temporizador, uno de los dos guardados se puede perder, incluso con claves distintas. Cuando una pestaña se cierra o se recarga con un cambio sin guardar, puede pasar con hasta unos 15 milisegundos de diferencia.

Las claves que `include` o `exclude` deja fuera no se comparten. Una pestaña no toma datos guardados con otra `version`. Si otra pestaña vacía el almacenamiento, esta conserva sus valores y los guarda todos de nuevo en su próximo cambio.

Antes de usarlo en una app que la gente abre en dos pestañas:

- Usa los mismos `include` y `exclude` en todas las pestañas, u otra clave. Una clave que una pestaña deja fuera se quita del almacenamiento cuando esa pestaña guarda, y después de la otra pestaña.
- Deja fuera lo que pertenece a una sola pestaña, como el elemento abierto o un indicador de ocupado: ponlo en `exclude` o en otro store. Si no, sigue a la otra pestaña.
- No dejes que cada pestaña insista en su propio valor para una clave. Las pestañas se responderían sin fin.
- Una pestaña que aún usa una versión anterior de jods sobrescribe todo el valor hasta que se cierra o se recarga. Entonces se quitan las claves que solo tiene tu versión nueva, también de una pestaña nueva abierta, así que un código como `state.settings.font` puede lanzar un error allí.

`jods/persist/session` no hace esto, porque cada pestaña tiene su propio `sessionStorage`. El `jods/persist` completo y `jods/persist/indexeddb` siguen sobrescribiendo todo el valor.

## Helper ligero de IndexedDB

Cuando la app quiere IndexedDB sin la factoría persist completa, importa `persist` desde `jods/persist/indexeddb`. La llamada es asíncrona y se resuelve después de la carga inicial. Haz `await persist(...)` antes de mutar para que termine la carga. `indexedDB` ausente o bloqueado con `SecurityError` (incluido SSR) se resuelve a una baja no-op. Los valores por defecto son `key` `"jods"`, `dbName` `"jods"` y `storeName` `"persist"`. El helper abre la base con su versión actual, crea el object store en el primer uso y sube la versión si una base existente no tiene ese store. Las conexiones abiertas se cierran en `versionchange` y se reabren en el siguiente guardado. Una conexión externa abierta que ignore `versionchange` bloquea la actualización hasta que se cierre.

```js
import { store } from "jods";
import { persist } from "jods/persist/indexeddb";

const counter = store({ count: 0 });
const cleanup = await persist(counter, "counter-app");

counter.count = 5;
cleanup(); // cancelar la suscripción, volcar un guardado pendiente y cerrar la base
```

## Uso básico

La función `persist` conecta un store de jods con un backend de almacenamiento:

```js
import { store } from "jods";
import { persist } from "jods/persist";

// Crear un store
const counter = store({ count: 0 });

// Persistir en localStorage
const cleanup = persist(localStorage, counter, {
  key: "counter-app", // Clave de almacenamiento
});

// Actualizar el store: los cambios se persisten automáticamente
counter.count = 5;

// Para detener la persistencia
cleanup();
```

Este ejemplo sencillo:

1. Crea un store para un contador
2. Lo persiste en localStorage bajo la clave "counter-app"
3. Guarda y recarga el estado automáticamente

## Adaptadores de almacenamiento

jods funciona con cualquier mecanismo de almacenamiento que implemente la interfaz estándar de almacenamiento. Prefiere los helpers de `jods/persist/adapters` cuando necesites IndexedDB, API, fallback, memoria o almacenamiento cifrado.

### Almacenamiento del navegador integrado

```js
// Almacenamiento local (persiste hasta que se borra)
persist(localStorage, myStore);

// Almacenamiento de sesión (persiste hasta que se cierra la pestaña)
persist(sessionStorage, myStore);
```

### IndexedDB, fallback y API (adaptadores integrados)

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

// Cargas locales más grandes
persist(createIndexedDBStorage("myAppDB", "settings"), settings, {
  key: "settings",
});

// Probar localStorage, luego sessionStorage, luego memoria
persist(
  createFallbackStorage([localStorage, sessionStorage, createMemoryStorage()]),
  settings,
  { key: "settings" }
);

// Guardar instantáneas automáticamente en tu servidor (PUT/GET/DELETE bajo endpoint/key)
persist(
  createAPIStorage("https://api.example.com/state", "user-auth-token"),
  settings,
  { key: "settings" }
);
```

Usa `fetch` simple para recursos REST habituales. Usa `createAPIStorage` cuando el servidor deba guardar la misma forma de instantánea JSON que usaría localStorage.

### Adaptadores de almacenamiento personalizados

Puedes crear adaptadores personalizados para cualquier sistema de almacenamiento:

```js
// Almacenamiento personalizado síncrono (como localStorage)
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

// Usar el almacenamiento personalizado
persist(customStorage, myStore);
```

### Almacenamiento asíncrono

jods detecta automáticamente los métodos de almacenamiento asíncronos:

```js
// Ejemplo de adaptador de IndexedDB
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
    // Implementación similar para eliminar el elemento
  },
};

// Usar almacenamiento asíncrono
persist(indexedDBStorage, myStore);
```

### Almacenamiento de API o del lado del servidor

Para persistencia remota:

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

// Usar el almacenamiento de API
persist(apiStorage, myStore);
```

## Opciones de configuración

La función persist acepta varias opciones para ajustar el comportamiento:

```js
persist(localStorage, myStore, {
  // Clave de almacenamiento (por defecto: "jods")
  key: "my-app-state",

  // Persistencia selectiva
  allowList: ["theme", "fontSize"], // Solo persistir estas propiedades
  denyList: ["tempData"], // No persistir estas propiedades
  sensitiveKeys: ["authToken"], // Nunca persistir (admite notación con puntos)

  // O elegir un subconjunto con una función:
  // partial: (state) => ({ theme: state.theme, fontSize: state.fontSize }),

  // Opciones avanzadas
  version: 2, // Versión del esquema para migraciones
  migrate: (oldState) => {
    // Leer la versión anterior desde oldState.version
    if (oldState.version === 1) {
      return {
        ...oldState,
        theme: oldState.theme || "system", // Añadir valor por defecto
        fontSize: oldState.textSize, // Renombrar propiedad
      };
    }
    return oldState;
  },

  // Opciones de rendimiento
  debounceMs: 200, // Espera a que no haya escrituras durante 200 ms; throttleMs guarda cada 200 ms

  // Opciones de modo
  loadOnlyMode: false, // Solo cargar, sin guardar cambios

  // Manejo de errores
  onError: (error, operation) => {
    console.error(`Error de persistencia durante ${operation}:`, error);
  },
});
```

### Opción de clave

La opción `key` define dónde se almacenan los datos:

```js
// Guardar distintas secciones de la app por separado
persist(localStorage, userSettings, { key: "user-settings" });
persist(localStorage, appState, { key: "app-state" });
```

### Persistencia selectiva

#### Incluir solo propiedades concretas

```js
persist(localStorage, userStore, {
  key: "user-data",
  allowList: ["name", "preferences", "theme"],
});
```

O dar forma al payload persistido con `partial`:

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

#### Excluir datos sensibles

```js
persist(localStorage, userStore, {
  key: "user-data",
  denyList: ["tempData"],
  sensitiveKeys: ["authToken", "password", "sessionId"],
});
```

#### Selección dinámica de propiedades

Usa `persistenceFilter` para decidir por propiedad (admite rutas anidadas):

```js
persist(localStorage, stateStore, {
  key: "app-state",
  persistenceFilter: (key, value, path) => {
    // Solo persistir propiedades que:
    // - No empiecen por guion bajo (privadas)
    // - No sean funciones
    // - No sean datos sensibles
    return (
      !key.startsWith("_") &&
      typeof value !== "function" &&
      !["password", "token"].includes(key)
    );
  },
});
```

Las claves anidadas funcionan igual en todas las opciones, también dentro de arrays:

- `"token"` en `sensitiveKeys` o `denyList` coincide con esa clave a cualquier profundidad.
- `"user.token"` coincide con una sola ruta. En un array, `"users.token"` y `"users.*.token"` significan el token de cada elemento. `*` equivale a un nivel: un índice de array o cualquier clave de un objeto. No se puede elegir un solo elemento.
- `allowList: ["user"]` conserva todo lo que hay en `user`. `allowList: ["user.name"]` conserva solo el nombre.
- `persistenceFilter` se ejecuta para cada clave, también dentro de los elementos de un array. `path` omite los índices. Si tu filtro enumera lo que se conserva, comprueba primero `path[0]`, o descartará el contenido de los elementos.

### Versionado y migraciones

Cuando cambie el esquema de tu estado, usa versionado para migrar los datos antiguos:

```js
persist(localStorage, appStore, {
  key: "app-state",
  version: 3, // Versión actual del esquema
  migrate: (oldState) => {
    let next = { ...oldState };
    let fromVersion = oldState.version;

    // Manejar migraciones de cada versión
    if (fromVersion === 1) {
      // Migración de la versión 1 a la 2
      next = {
        ...next,
        theme: next.theme || "light", // Añadir campo faltante
        preferences: { fontSize: next.fontSize }, // Reestructurar
      };
      fromVersion = 2;
    }

    if (fromVersion === 2) {
      // Migración de la versión 2 a la 3
      next = {
        ...next,
        preferences: {
          ...next.preferences,
          colorScheme: next.theme, // Mover propiedad
        },
      };
      delete next.theme; // Eliminar la propiedad antigua
    }

    return next;
  },
});
```

### Ajuste de rendimiento

Controla con qué frecuencia se persiste el estado:

```js
persist(localStorage, myStore, {
  // Escribir como máximo una vez cada 500 ms
  debounceMs: 500,
});
```

### Modo solo carga

A veces solo quieres cargar el estado sin persistir los cambios:

```js
// Cargar el estado inicial pero no persistir los cambios
persist(localStorage, initialState, {
  loadOnlyMode: true,
});
```

Esto es útil para:

- Importaciones puntuales de configuración
- Cargar valores por defecto que puedan modificarse sin guardar
- Probar con datos persistentes

### Manejo de errores

Maneja los errores de almacenamiento con elegancia:

```js
persist(localStorage, myStore, {
  onError: (error, operation) => {
    if (operation === "load") {
      // Manejar errores de carga (datos corruptos, fallos de migración)
      console.error("No se pudo cargar el estado persistido:", error);
      // Quizá mostrar una notificación al usuario
      notifyUser("No se pudieron restaurar tus ajustes anteriores");
    } else if (operation === "save") {
      // Manejar errores de guardado (cuota superada, permiso denegado)
      console.error("No se pudo guardar el estado:", error);
      // Quizá mostrar una notificación
      notifyUser("No se pudieron guardar tus ajustes (¿almacenamiento lleno?)");
    }
  },
});
```

Cuando no se puede cargar un valor guardado (está cortado, o falla `migrate` o `validate`), `persist` lo deja en el almacenamiento y llama a `onError` con `"load"`. La primera escritura de la app lo copia a `<key>.backup` antes de guardar. Una copia existente nunca se reemplaza. `clearPersisted()` borra ambos. `jods/persist/local`, `jods/persist/session` y `jods/persist/indexeddb` guardan la misma copia, pero no tienen `onError`. En esas tres, una `version` nueva sin `migrate` empieza de cero y no hace copia.

Si no se puede leer el almacenamiento, por ejemplo porque un servidor está caído, no se guarda nada hasta que una lectura funcione. Un store que ya leyó esta clave sigue guardando. Los adaptadores propios deben devolver `null` solo cuando no hay nada guardado, y lanzar un error en cualquier otro fallo. También deben aceptar la clave `<key>.backup`. `createFallbackStorage` guarda en su siguiente almacenamiento mientras uno no se pueda leer. Cuando el primer almacenamiento se vuelve a poder leer, el siguiente inicio carga su valor, y lo que se guardó mientras tanto en el otro no se fusiona.

No se escribe nada hasta que la app cambia el store. Al cargar un valor que `migrate`, `sensitiveKeys` u otro filtro modifica, también se guarda el resultado.

La función que devuelve `persist` deja de guardar. Antes guarda la escritura que esté pendiente, así que llamar después a `clearPersisted()` deja la clave vacía.

Con almacenamiento asíncrono, lo que la app escribe mientras se carga el valor guardado se aplica encima de él. Un objeto se combina clave por clave, y los elementos añadidos al final de una lista van después de los guardados. Si la app cambia una lista de otra forma, o la sustituye, se conserva la lista guardada y ese cambio se pierde. Lo mismo vale para una lista nueva en una clave que estaba vacía. Con cualquier otro valor gana el de la app, y es el que se guarda. Por eso, no pongas valores provisionales como "Cargando…" en un store persistido: espera antes a `persist()`, o guárdalos en otro store. Solo se ejecuta un guardado a la vez, y después se envía el estado más reciente. Un guardado que no termina en 30 segundos deja de retener al siguiente, pero si termina más tarde puede sobrescribir datos más nuevos. Pasa `timeout` a `createAPIStorage` para cortarlo antes.

Cuando dos pestañas usan la misma clave de almacenamiento, el `jods/persist` completo sobrescribe: el último guardado reemplaza todo el valor guardado. `jods/persist/local` [conserva lo que cambió la otra pestaña](#two-tabs-with-jodspersistlocal). Para mantener iguales las pestañas abiertas con el `jods/persist` completo, llama también a `syncWithBroadcastChannel(store, "my-channel")` de [`jods/sync`](./sync/framework-integration.md).

Con `history`, llama primero a `persist()`, y usa `await` si el almacenamiento es asíncrono. Si no, la carga cuenta como un cambio: deshacer puede volver a los valores iniciales vacíos, y se guardan.

## Varios stores

Puedes persistir varios stores bajo una sola clave de almacenamiento:

```js
const userProfile = store({
  name: "User",
  avatar: "default.png",
});

const appSettings = store({
  theme: "dark",
  fontSize: 16,
});

// Persistir ambos stores bajo una clave
persist(localStorage, [userProfile, appSettings], {
  key: "app-data",
});

// Los cambios en cualquiera de los stores se persistirán
userProfile.name = "New User";
appSettings.theme = "light";
```

Esto es útil para:

- Agrupar stores relacionados
- Garantizar actualizaciones atómicas entre stores
- Simplificar la gestión de claves de almacenamiento

## Funciones auxiliares

jods proporciona funciones de utilidad adicionales para trabajar con el estado persistido.

### Obtener datos persistidos

```js
import { getPersisted } from "jods/persist";

// Obtener datos persistidos sin afectar a ningún store
const savedState = getPersisted(localStorage, "app-state");
console.log("Estado guardado:", savedState);
```

### Borrar datos persistidos

```js
import { clearPersisted } from "jods/persist";

// Borrar datos persistidos
clearPersisted(localStorage, "app-state");
```

### Comprobar el estado de la persistencia

```js
import { isPersisted, isPersistAvailable } from "jods/persist";

// Comprobar si un store se está persistiendo
if (isPersisted(myStore)) {
  console.log("El store está persistido");
}

// Comprobar si la persistencia está disponible en este entorno
if (isPersistAvailable()) {
  // Es seguro usar persistencia
  setupPersistence();
} else {
  // Recurrir a un modo sin persistencia
  setupNonPersistentMode();
}
```

## Integración con frameworks

### React

```jsx
import { store } from "jods";
import { useJods, usePersist } from "jods/react";

// Crear un store
const settings = store({
  theme: "light",
  fontSize: 16,
});

function SettingsComponent() {
  // Usar el store
  const state = useJods(settings);

  // Persistir con localStorage: solo se ejecuta una vez al montar el componente
  usePersist(localStorage, settings, {
    key: "user-settings",
  });

  return (
    <div>
      <select
        value={state.theme}
        onChange={(e) => (settings.theme = e.target.value)}
      >
        <option value="light">Claro</option>
        <option value="dark">Oscuro</option>
      </select>
    </div>
  );
}
```

El valor de `useJods` es para leer. Escribe en el propio store: `settings.theme = "dark"`.

Llama a `usePersist` en un componente que siga en la página, como la raíz de la app. Los cambios hechos después de quitarlo no se guardan, y cuando vuelve carga encima el valor guardado, que es más antiguo.

### Preact

```jsx
import { store } from "jods";
import { useJods, usePersist } from "jods/preact";

// Crear un store
const settings = store({
  theme: "light",
  fontSize: 16,
});

function SettingsComponent() {
  // Usar el store
  const state = useJods(settings);

  // Persistir con localStorage
  usePersist(localStorage, settings, {
    key: "user-settings",
  });

  return (
    <div>
      <select
        value={state.theme}
        onChange={(e) => (settings.theme = e.target.value)}
      >
        <option value="light">Claro</option>
        <option value="dark">Oscuro</option>
      </select>
    </div>
  );
}
```

### Renderizado del lado del servidor (SSR)

Cuando uses persistencia con frameworks SSR como Next.js o Remix, sigue estos patrones:

```jsx
import { useEffect } from "react";
import { store } from "jods";
import { useJods, usePersist } from "jods/react";

// Crear el store fuera del componente
const appStore = store({ count: 0 });

export default function Page({ initialData }) {
  // Primero hidratar desde los datos SSR
  useEffect(() => {
    if (initialData) {
      Object.assign(appStore, initialData);
    }
  }, [initialData]);

  // Luego configurar la persistencia del lado del cliente
  usePersist(
    // Usar localStorage solo en el navegador
    typeof window !== "undefined" ? localStorage : null,
    appStore,
    { key: "app-data" }
  );

  return <div>{/* Tu componente */}</div>;
}
```

Para patrones de persistencia específicos de Remix, consulta la [Guía de integración con Remix](/remix).

## Consideraciones de seguridad

### Datos sensibles

Nunca guardes datos sensibles como tokens de autenticación en localStorage o sessionStorage:

```js
// MAL: guardar datos sensibles en localStorage
persist(localStorage, userStore);

// BIEN: excluir datos sensibles
persist(localStorage, userStore, {
  sensitiveKeys: ["authToken", "password", "personalInfo"],
});
```

### Validación de datos

Valida siempre los datos cargados antes de usarlos:

```js
import { z } from "zod";
// O usa los alias de jods
// import { j, jod } from "jods/zod";

// Definir un esquema para tus datos
const SettingsSchema = z.object({
  theme: z.enum(["light", "dark", "system"]),
  fontSize: z.number().min(8).max(32),
  notifications: z.boolean(),
});

// Usar con persistencia
persist(localStorage, settingsStore, {
  onError: (error, operation) => {
    console.error(`Error de persistencia: ${error}`);
  },
  // Rechazar datos persistidos no válidos al cargar
  validate: (state) => {
    const result = SettingsSchema.safeParse(state);
    if (!result.success) {
      console.error("Datos persistidos no válidos:", result.error);
      return { valid: false, message: "Ajustes persistidos no válidos" };
    }
    return true;
  },
});
```

## Buenas prácticas

1. **Persistencia selectiva**: Persiste solo lo necesario con `allowList`, `denyList`, `sensitiveKeys` o `partial`.

2. **Versiona tu estado**: Incluye siempre una opción `version` para preparar el esquema de estado de cara al futuro.

3. **Maneja los errores**: Proporciona un manejador `onError` para gestionar con elegancia los fallos de almacenamiento.

4. **La seguridad primero**: Excluye los datos sensibles de la persistencia, sobre todo con localStorage.

5. **Usa debounce**: Para estado que cambia con frecuencia, usa `debounceMs` para evitar escrituras excesivas.

6. **Limpia**: Guarda y usa siempre la función de limpieza para evitar fugas de memoria:

   ```js
   const cleanup = persist(localStorage, myStore);

   // Más tarde, cuando el componente se desmonte o ya no haga falta
   cleanup();
   ```

7. **Compatibilidad con SSR**: Cuando uses SSR, comprueba siempre el entorno del navegador:

   ```js
   // Usar el almacenamiento del navegador solo en el cliente
   const storage = typeof window !== "undefined" ? localStorage : null;
   persist(storage, myStore);
   ```

8. **Prueba la resiliencia**: Prueba tu aplicación con datos de persistencia corruptos o ausentes para asegurarte de que se recupera con elegancia.

## Casos de uso

### Preferencias de usuario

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

### Estado de formulario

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

// Guardar el borrador mientras el usuario escribe
persist(localStorage, formState, {
  key: "contact-form-draft",
  // No persistir el estado de envío
  denyList: ["submitted", "errors"],
});
```

### Carrito de la compra

```js
const cart = store({
  items: [],
  total: 0,
  currency: "USD",
});

persist(localStorage, cart, {
  key: "shopping-cart",
});

// Añadir propiedades calculadas que no se persisten
cart.itemCount = computed(() => cart.items.length);
```

### Estado de varias apps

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

// Agrupar stores relacionados bajo una clave
persist(localStorage, [userProfile, orderHistory], {
  key: "user-data",
});

// Mantener el estado de UI por separado
persist(localStorage, uiState, {
  key: "ui-state",
});
```

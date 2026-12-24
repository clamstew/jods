---
sidebar_position: 2
title: Referencia de la API
description: Referencia completa de la API de sync de jods
---

# Referencia de la API de sync

La API `sync` permite la sincronización bidireccional del estado entre stores de jods. **No se limita a WebSocket**. Cualquier objeto con la forma de `SyncSocket` (`send` + `onmessage`, y de forma opcional `addEventListener` / `removeEventListener`) funciona.

Eso incluye WebSockets, un adaptador fino de `BroadcastChannel`, `MessagePort` / workers, puentes SSE de entrada más `fetch` POST de salida, y transportes personalizados.

```javascript
import { store } from "jods";
import { sync } from "jods/sync";
```

## Uso básico

```javascript
import { store } from "jods";
import { sync } from "jods/sync";

// Crear un store
const myStore = store({
  count: 0,
  text: "Hello World",
  user: {
    name: "User",
    preferences: {
      theme: "light",
    },
  },
});

// Conectar a un WebSocket
const socket = new WebSocket("wss://example.com");

// Empezar a sincronizar el store con el socket
const stopSync = sync(socket, myStore);

// Más tarde, para detener la sincronización
stopSync();
```

## Firma de la API

```typescript
function sync<T extends StoreState>(
  socket: SyncSocket,
  store: T,
  options?: SyncOptions<T>
): () => void;
```

### Parámetros

- **socket** (`SyncSocket`): Un objeto similar a un socket con capacidad de mensajería
- **store** (`T`): Un store de jods creado con la función `store`
- **options** (`SyncOptions<T>`): Opciones de configuración opcionales
- **Devuelve**: Una función que detiene la sincronización y elimina todos los listeners

## Definiciones de tipos

### SyncSocket

Cualquier objeto que proporcione los siguientes métodos:

```typescript
interface SyncSocket {
  // Enviar un mensaje como cadena
  send: (msg: string) => void;

  // Manejador onmessage opcional
  onmessage?: ((event: any) => void) | null;

  // Métodos opcionales addEventListener/removeEventListener
  addEventListener?: (
    type: "message",
    fn: (event: { data: string }) => void
  ) => void;

  removeEventListener?: (
    type: "message",
    fn: (event: { data: string }) => void
  ) => void;

  // Propiedad readyState opcional (como WebSocket)
  readyState?: number | string;
}
```

Esta interfaz es compatible con:

- WebSocket
- BroadcastChannel mediante `syncWithBroadcastChannel` o un adaptador fino `send`/`postMessage`
- Mensajería de Worker / `MessagePort`
- postMessage de iframe (con un adaptador)
- Puentes SSE de entrada + `fetch` POST de salida para hosts serverless
- Mecanismos de transporte personalizados

Un `BroadcastChannel` nativo del navegador tiene `postMessage`, y no `send`. Usa `syncWithBroadcastChannel` de `jods/sync`, o envuelve el canal para que `send` llame a `postMessage`.

### SyncOptions

```typescript
interface SyncOptions<T extends StoreState> {
  /**
   * Número de milisegundos a esperar antes de enviar actualizaciones (throttling)
   * @default 100
   */
  throttleMs?: number;

  /**
   * Prefijo para el tipo de mensaje, útil para multiplexar varios stores en un solo socket
   * @default "jods-sync"
   */
  prefix?: string;

  /**
   * Función de filtro para sincronizar de forma selectiva partes del store
   * Devuelve true para permitir cambios, false para bloquearlos
   */
  filter?: (changes: Changes<T>) => boolean;

  /**
   * Se llama cuando se envía un diff al remoto
   */
  onDiffSend?: (message: SyncMessage<T>) => void;

  /**
   * Se llama cuando se recibe un patch del remoto, antes de aplicarlo
   * Devuelve un mensaje para aplicarlo en su lugar, null para bloquear el patch,
   * o nada para aplicarlo tal como llegó. Lanzar un error también lo bloquea
   */
  onPatchReceive?: (message: SyncMessage<T>) => SyncMessage<T> | null | void;

  /**
   * Manejador de errores para las operaciones de sync
   */
  onError?: (err: Error) => void;

  /**
   * Solo recibir actualizaciones, nunca enviar cambios locales
   * @default false
   */
  receiveOnly?: boolean;

  /**
   * Array de claves de primer nivel que se permite sincronizar (por seguridad)
   * Si se proporciona, solo se sincronizarán estas propiedades
   */
  allowKeys?: Array<keyof T>;

  /**
   * Array de rutas de propiedades anidadas que se permite sincronizar
   * Ejemplos: ["user.settings", "preferences.*"]
   */
  allowPaths?: string[];

  /**
   * Array de rutas de propiedades que nunca deben sincronizarse
   * Tiene prioridad sobre allowKeys y allowPaths
   * Ejemplos: ["user.apiKey", "secrets"]
   */
  sensitiveKeys?: string[];

  /**
   * Tamaño máximo de los mensajes en bytes
   * @default 1048576 (1 MB)
   */
  maxMessageSize?: number;

  /**
   * Valida los cambios entrantes antes de aplicarlos
   * Un esquema con parse() (como Zod) comprueba el estado resultante
   * Una función recibe los cambios sin procesar y devuelve true o false
   */
  validateSchema?:
    | { parse: (state: any) => unknown }
    | ((changes: Changes<T>) => boolean | { valid: boolean; message?: string });
}
```

### SyncMessage

El formato de mensaje que usa la API de sync:

```typescript
interface SyncMessage<T extends StoreState> {
  /** ID único del cliente que envió el mensaje */
  clientId: string;

  /** Cambios a aplicar al store */
  changes: Changes<T>;

  /** Espacio de nombres/canal opcional del mensaje */
  prefix?: string;

  /** Marca de tiempo opcional para depuración */
  timestamp?: number;
}
```

## `patch(target, changes)`

`sync()` aplica las actualizaciones remotas con `patch()`. También puedes llamar a `patch()` tú mismo. Muta `target` en el sitio y lo devuelve.

`patch()` acepta actualizaciones anidadas planas y los objetos marcadores que produce `diff()`:

- `{ __old, __new }` sustituye un valor, incluidos `null`, `false`, `0`, `""`, arrays y objetos anidados
- `{ __added: value }` escribe una clave de objeto o un elemento de array nuevos
- `{ __removed: value }` elimina una clave de objeto o un elemento de array
- Los diffs de objetos anidados y de índices de array recorren el valor actual. Si no hay objeto ni lista que cambiar, por ejemplo porque se eliminó, el diff anidado se omite. Un valor simple sin marcadores se escribe entero
- `{ removed: null }` sigue eliminando una clave para llamadores antiguos
- Se ignoran las claves `__proto__`, `constructor` y `prototype`

```javascript
import { store, diff, json } from "jods";
import { patch } from "jods/sync";

const local = store({ cards: [] });
const remote = store({ cards: [] });

local.cards.push("c1");
patch(remote, diff(json({ cards: [] }), json(local)));
// remote.cards es ["c1"]
```

Los diffs de arrays mantienen un array denso. Las eliminaciones al final reducen `length`. Los reordenamientos y splices reescriben los índices afectados. Si la lista de destino cambió entretanto, un índice más allá del final añade al final, y una eliminación cierra su hueco. Una posición puesta a `undefined` queda vacía.

## Referencia de opciones

### Opciones de seguridad

#### `allowKeys`

Limita qué propiedades de primer nivel se pueden sincronizar:

```javascript
// Sincronizar solo estas propiedades
const stopSync = sync(socket, store, {
  allowKeys: ["messages", "users", "status"],
});
```

#### `allowPaths`

Controla qué propiedades anidadas se pueden sincronizar:

```javascript
// Sincronizar solo estas rutas anidadas
const stopSync = sync(socket, store, {
  allowPaths: [
    "user.profile", // Permitir todo user.profile
    "settings.theme", // Permitir solo settings.theme
    "messages.*", // Permitir todas las propiedades bajo messages
  ],
});
```

`*` coincide con una clave cualquiera, así que `"messages.*.text"` permite solo `text` en cada mensaje. Las rutas se suman a `allowKeys`. Una ruta por debajo de una clave de `allowKeys` limita esa clave: con `allowKeys: ["user"]` y `allowPaths: ["user.name"]`, solo se sincroniza `user.name`.

#### `sensitiveKeys`

Impide que se sincronicen propiedades concretas:

```javascript
// Nunca sincronizar estas propiedades, aunque estén bajo allowKeys
const stopSync = sync(socket, store, {
  allowKeys: ["user", "settings"],
  sensitiveKeys: ["user.apiKey", "user.password", "settings.authToken"],
});
```

La regla se aplica en ambas direcciones. Los valores bloqueados no se envían, ni siquiera dentro de un objeto padre que se añade, se reemplaza o se elimina. Los cambios entrantes no pueden asignarlos ni borrarlos: si el remoto reemplaza o elimina `user`, el `user.password` local se conserva.

- Una ruta con puntos bloquea esa ruta y todo lo que hay debajo. `*` coincide con una clave cualquiera: `"users.*.email"`.
- Un nombre sin punto, como `"password"`, se bloquea a cualquier profundidad.
- Un número en una ruta bloqueada, como el `1` de `users.1.email`, bloquea todas las claves numéricas en ese lugar, en listas y en objetos. Los elementos de una lista se mueven, así que una posición no identifica a uno. En `allowPaths`, un número por debajo del primer nivel no permite nada. Usa `*`.
- No uses `__old`, `__new`, `__added`, `__removed` ni `__circular` como claves en tus datos. Marcan cambios en los mensajes.
- Un punto siempre empieza un nivel nuevo, así que una clave que tiene un punto en su propio nombre no se puede bloquear. Cambia el nombre de la clave.
- Cuando el remoto elimina un elemento completo de una lista, también desaparecen los valores bloqueados que contiene. Los cambios de listas se envían por índice, así que un borrado remoto en medio de una lista puede dejar un valor bloqueado junto a otro elemento. Guarda los valores privados en un objeto indexado por id, no dentro de los elementos de la lista.
- `mapToPatch` y `onDiffSend` se ejecutan después de esta comprobación. No añadas valores privados ahí.

#### `validateSchema`

Valida los datos entrantes frente a un esquema:

```javascript
import { z } from "zod";
// o import { j } from "jods/zod";

const schema = z.object({
  messages: z.array(
    z.object({
      id: z.string(),
      text: z.string(),
      user: z.string(),
    })
  ),
  users: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
    })
  ),
});

const stopSync = sync(socket, store, {
  validateSchema: schema,
});
```

Un esquema con `parse()` comprueba el estado que producirían los cambios, sin las claves `computed()`. Si lanza un error, se rechaza el mensaje completo y se llama a `onError`. El resultado de `parse()` no se usa, así que los valores por defecto y las transformaciones no cambian el store. El estado es JSON, así que un `Date` es texto ahí: usa `z.coerce.date()`, no `z.date()`.

También puedes pasar una función. Recibe los cambios sin procesar, que usan los marcadores de `diff()` descritos arriba (`{ __old, __new }`), así que no les apliques un esquema de estado. Devuelve `true` para aceptar. Cualquier otro valor, o un error, rechaza el mensaje:

```javascript
const stopSync = sync(socket, store, {
  validateSchema: (changes) => !("role" in changes),
});
```

### Opciones de rendimiento

#### `throttleMs`

Controla con qué frecuencia se envían las actualizaciones:

```javascript
const stopSync = sync(socket, store, {
  throttleMs: 300, // Enviar como máximo una actualización cada 300 ms
});
```

#### `maxMessageSize`

Impide transmitir mensajes excesivamente grandes:

```javascript
const stopSync = sync(socket, store, {
  maxMessageSize: 100 * 1024, // máximo 100 kB
});
```

### Manejadores de eventos

#### `onDiffSend`

Se llama antes de enviar cambios al remoto:

```javascript
const stopSync = sync(socket, store, {
  onDiffSend: (message) => {
    console.log("Sending changes:", message.changes);
    // Modificar el mensaje de forma opcional
  },
});
```

#### `onPatchReceive`

Se llama al recibir cambios, antes de aplicarlos:

```javascript
const stopSync = sync(socket, store, {
  onPatchReceive: (message) => {
    console.log("Received changes:", message.changes);

    // Los cambios usan marcadores de diff(), o valores simples de otros emisores
    const { count } = message.changes;
    if ((count?.__new ?? count) < 0) return null; // Bloquear el patch

    // Devuelve un mensaje para aplicarlo en su lugar, o nada para aplicarlo tal como llegó
  },
});
```

Los cambios entrantes pasan por estos pasos en orden: `mapFromPatch`, reglas de rutas y `filter`, `validateSchema`, `sanitize`, `onPatchReceive` y, de nuevo, las reglas de rutas. Un error en cualquiera de ellos rechaza el mensaje y llama a `onError`. Deben responder al momento. Un `onPatchReceive` `async` no puede bloquear ni sustituir un patch, porque devuelve una promesa y jods no la espera.

#### `onError`

Se llama cuando la sincronización encuentra un error:

```javascript
const stopSync = sync(socket, store, {
  onError: (error) => {
    console.error("Sync error:", error);
    store.status = "error";
  },
});
```

### Opciones especiales

#### `prefix`

Multiplexa varios stores por el mismo socket:

```javascript
// Mismo socket, prefijos distintos
const stopUserSync = sync(socket, userStore, {
  prefix: "users",
});

const stopMessageSync = sync(socket, messageStore, {
  prefix: "messages",
});
```

#### `receiveOnly`

Crea una sincronización de solo lectura que nunca envía cambios:

```javascript
// Solo recibir actualizaciones, nunca enviar
const stopSync = sync(socket, store, {
  receiveOnly: true,
});
```

#### `filter`

Proporciona una lógica de filtrado personalizada:

```javascript
const stopSync = sync(socket, store, {
  filter: (changes) => {
    // Sincronizar solo si se cumplen ciertas condiciones
    // Los cambios de una lista van por índice y no tienen length
    if (Object.keys(changes.hugeArray ?? {}).length > 1000) {
      return false; // No sincronizar cambios enormes de esta lista
    }
    return true; // Sincronizar todo lo demás
  },
});
```

`filter` acepta o rechaza el mensaje entero. Todo lo que hay en un mensaje rechazado se omite para siempre, no se guarda para después. Para pausar la sincronización, llama a `stopSync()` y vuelve a cargar el estado al reanudarla.

## Qué garantiza sync

Una escritura tuya llega al otro lado si se cumple todo esto:

- **Los dos lados empiezan con el mismo estado.** Solo se envían cambios. Un cambio dentro de un objeto que el otro lado no tiene se omite allí. Para llenar un lado que empieza vacío, envíale el estado completo como `changes` sin marcadores, o llama allí a `patch(store, state)` antes de `sync()`. Después de `sync()`, ese patch se envía a todos y sustituye objetos enteros.
- **Solo un lado escribe cada clave.** Si dos lados cambian la misma clave casi a la vez, pueden quedar con valores distintos. Esto incluye añadir a la misma lista: ningún elemento se convierte en un hueco, pero el orden puede diferir, y un elemento puede perderse o aparecer dos veces. Da a cada lado su propia clave o guarda los elementos por id en un objeto.
- **Nadie elimina el objeto que la contiene.** Si un lado elimina un objeto mientras otro cambia algo dentro, gana la eliminación. El cambio no recupera una parte del objeto.
- **Los mensajes llegan en orden.** WebSocket, `BroadcastChannel` y `MessagePort` lo cumplen. Las llamadas separadas a `fetch` no.
- **El socket sigue abierto, o solo se cierra el del emisor.** Lo que escribes con tu socket cerrado se envía cuando se vuelve a abrir. Los mensajes que otros enviaron mientras tanto no se repiten, así que vuelve a cargar el estado actual tras una desconexión. Esto vale para un mismo objeto socket que se vuelve a abrir. Si creas un socket nuevo y llamas otra vez a `sync()`, lo escrito entre medias no se envía.
- **No se hace mientras se aplica un cambio remoto.** Cuando un suscriptor escribe en el store como respuesta a un cambio remoto, esa escritura no envía un mensaje propio, para que los dos lados no se respondan sin fin. Puede salir con una escritura posterior, o no salir nunca, así que no cuentes con que llegue al otro lado.
- **El mensaje no supera `maxMessageSize`** y `filter` lo acepta. Si no, se descarta.
- **Una lista sigue siendo una lista.** Sustituir una lista por un objeto, o un objeto por una lista, no se transmite. Usa una clave distinta para cada uno.

## Ejemplo: aplicación de chat segura

```javascript
import { store } from "jods";
import { sync } from "jods/sync";

// Crear el store del chat
const chatStore = store({
  messages: [],
  users: [],
  privateNotes: {}, // No debe sincronizarse
  authToken: "", // No debe sincronizarse
  status: "disconnected",
});

// Conectar al servidor de chat
const socket = new WebSocket("wss://chat.example.com");

// Iniciar sync segura
const stopSync = sync(socket, chatStore, {
  // Sincronizar solo messages, users y status
  allowKeys: ["messages", "users", "status"],

  // Nunca sincronizar estas rutas sensibles
  sensitiveKeys: ["messages.*.privateFlag", "users.*.email"],

  // Limitar la frecuencia de actualización
  throttleMs: 300,

  // Manejar errores de conexión
  onError: (err) => {
    console.error("Sync error:", err);
    chatStore.status = "error";
  },

  // Filtrar mensajes salientes
  onDiffSend: (message) => {
    // Registrar los datos salientes
    console.log("Syncing:", Object.keys(message.changes));
  },

  // Validar datos entrantes
  onPatchReceive: (message) => {
    // Quitar las etiquetas HTML de cada texto entrante
    return JSON.parse(JSON.stringify(message), (key, value) =>
      typeof value === "string" ? value.replace(/<[^>]*>/g, "") : value
    );
  },
});

// Actualizar el store - los cambios se sincronizarán
chatStore.status = "connected";
chatStore.messages.push({
  id: 1,
  text: "Hello!",
  timestamp: Date.now(),
});

// No se sincronizará (no está en allowKeys)
chatStore.privateNotes = { todo: "Remember to buy milk" };
chatStore.authToken = "jwt-token-123";

// Limpiar al terminar
stopSync();
socket.close();
```

## 🧪 Transportes que no son WebSocket

### 1. `BroadcastChannel` (de pestaña a pestaña)

```javascript
import { store } from "jods";
import { syncWithBroadcastChannel } from "jods/sync";

const sharedStore = store({
  theme: "light",
  count: 0,
});

// Abre un BroadcastChannel, lo adapta a SyncSocket y sincroniza
const stopSync = syncWithBroadcastChannel(sharedStore, "app-state", {
  allowKeys: ["theme", "count"],
});

sharedStore.count++;
// más tarde: stopSync();
```

Adaptador manual si ya eres dueño del canal:

```javascript
import { sync } from "jods/sync";

const channel = new BroadcastChannel("app-state");

const channelSocket = {
  send: (msg) => channel.postMessage(msg),
  onmessage: null,
  addEventListener: (type, listener) => channel.addEventListener(type, listener),
  removeEventListener: (type, listener) =>
    channel.removeEventListener(type, listener),
};

const stopSync = sync(channelSocket, sharedStore, { autoReconnect: false });
```

### 2. `MessagePort` / workers

Prefiere la ruta `onmessage` al adaptar un worker o un `MessagePort`. `sync` asigna `socket.onmessage` cuando no hay `addEventListener`:

```javascript
import { store } from "jods";
import { sync } from "jods/sync";

const workerStore = store({ jobs: [], status: "idle" });
const worker = new Worker("/workers/sync-worker.js");

const portSocket = {
  send: (msg) => worker.postMessage(msg),
  onmessage: null,
};

// Reenviar los mensajes del worker al gancho onmessage de SyncSocket
worker.onmessage = (event) => {
  if (!portSocket.onmessage) return;
  const data =
    typeof event.data === "string" ? event.data : JSON.stringify(event.data);
  portSocket.onmessage({ data });
};

const stopSync = sync(portSocket, workerStore, {
  allowKeys: ["jobs", "status"],
});
```

El mismo patrón funciona con un `MessagePort` de `MessageChannel` o un puerto de SharedWorker. `sync` espera cargas de texto en `event.data` (mensajes de sync en JSON).

### 3. SSE de entrada + `fetch` POST de salida (apto para serverless)

Muchos hosts exponen Server-Sent Events de entrada y HTTP plano de salida. Únelos en un solo `SyncSocket`:

```javascript
import { store } from "jods";
import { sync } from "jods/sync";

const board = store({ cards: [], revision: 0 });

function createSseFetchSocket(sseUrl, postUrl) {
  const source = new EventSource(sseUrl);
  const messageListeners = new Set();

  const dispatch = (event) => {
    const payload = { data: event.data };
    for (const listener of messageListeners) listener(payload);
    if (socket.onmessage) socket.onmessage(payload);
  };

  source.addEventListener("message", dispatch);

  const socket = {
    send: (msg) => {
      // POST sin esperar respuesta; sync ya serializó el SyncMessage
      void fetch(postUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: msg,
      });
    },
    onmessage: null,
    addEventListener: (type, listener) => {
      if (type === "message") messageListeners.add(listener);
    },
    removeEventListener: (type, listener) => {
      if (type === "message") messageListeners.delete(listener);
    },
    close: () => {
      source.removeEventListener("message", dispatch);
      source.close();
      messageListeners.clear();
    },
  };

  return socket;
}

const socket = createSseFetchSocket("/api/sync/events", "/api/sync/push");
const stopSync = sync(socket, board, {
  allowKeys: ["cards", "revision"],
  throttleMs: 200,
});
```

## Adaptadores de transporte

### Adaptador de Socket.io

```javascript
function createSocketIOAdapter(socket) {
  return {
    send: (message) => {
      socket.emit("jods-sync", JSON.parse(message));
    },
    addEventListener: (type, listener) => {
      if (type === "message") {
        socket.on("jods-sync", (data) => {
          listener({ data: JSON.stringify(data) });
        });
      }
    },
    removeEventListener: (type) => {
      if (type === "message") {
        socket.off("jods-sync");
      }
    },
  };
}

// Uso
import io from "socket.io-client";
const socket = io("https://example.com");
const adapter = createSocketIOAdapter(socket);
const stopSync = sync(adapter, store);
```

### Adaptador de postMessage para iframe

```javascript
function createIframeAdapter(iframe) {
  const handler = (event) => {
    if (
      event.source === iframe.contentWindow &&
      event.data &&
      event.data.type === "jods-sync"
    ) {
      if (adapter.onmessage) {
        adapter.onmessage({ data: JSON.stringify(event.data.payload) });
      }

      const listeners = adapter.eventListeners?.get("message") || [];
      listeners.forEach((fn) =>
        fn({ data: JSON.stringify(event.data.payload) })
      );
    }
  };

  window.addEventListener("message", handler);

  const adapter = {
    eventListeners: new Map([["message", []]]),
    onmessage: null,

    send: (message) => {
      iframe.contentWindow.postMessage(
        {
          type: "jods-sync",
          payload: JSON.parse(message),
        },
        "*"
      );
    },

    addEventListener: (type, fn) => {
      if (type === "message") {
        if (!adapter.eventListeners.has(type)) {
          adapter.eventListeners.set(type, []);
        }
        adapter.eventListeners.get(type).push(fn);
      }
    },

    removeEventListener: (type, fn) => {
      if (type === "message" && adapter.eventListeners.has(type)) {
        const listeners = adapter.eventListeners.get(type);
        const index = listeners.indexOf(fn);
        if (index !== -1) {
          listeners.splice(index, 1);
        }
      }
    },

    close: () => {
      window.removeEventListener("message", handler);
      adapter.eventListeners.clear();
    },
  };

  return adapter;
}

// Uso
const iframe = document.getElementById("my-iframe");
const adapter = createIframeAdapter(iframe);
const stopSync = sync(adapter, store);
```

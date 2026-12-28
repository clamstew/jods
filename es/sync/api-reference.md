# Referencia de la API

> Todas las opciones de jods/sync, y qué garantiza

# Referencia de la API de sync

¿Es tu primera vez? Empieza por [Sincronizar un store](https://jods.run/es/sync/framework-integration.md).

## `sync(socket, store, options?)` {#sync}

Envía los cambios de `store` por `socket` y aplica los cambios que llegan. Devuelve una función que detiene las dos cosas.

```js
import { store } from "jods";
import { sync } from "jods/sync";

const board = store({ tasks: [], title: "Acorns" });
const socket = new WebSocket("wss://example.com/board");

const stopSync = sync(socket, board);
```

`socket` es un `WebSocket`, un `BroadcastChannel` o [cualquier objeto que pueda enviar y recibir texto](#transports).

## Opciones {#options-reference}

**Qué se comparte**

| Opción | Qué hace |
| --- | --- |
| `protect` | `protect({ allowKeys, allowPaths, sensitiveKeys })` de `jods/sync/protect`. Sin él, esas opciones antiguas lanzan un error |
| `filter` | `(changes) => boolean`. `false` descarta todo el mensaje para siempre |
| `receiveOnly` | Con `true` nunca envía |
| `prefix` | Un nombre para este store, cuando varios comparten un socket. Los dos lados necesitan el mismo. `"jods-sync"` por defecto |

**Comprobar y cambiar mensajes**

| Opción | Qué hace |
| --- | --- |
| `validateSchema` | Comprueba lo que entra, [mira más abajo](#validateschema) |
| `sanitize` | `(changes) => changes`, para lo que entra |
| `mapToPatch`, `mapFromPatch` | `(changes) => changes`, para lo que sale y lo que entra |
| `onDiffSend` | `(message) => void`, antes de enviar un mensaje |
| `onPatchReceive` | `(message) => message`, antes de aplicarlo. Devuelve `null` para bloquearlo, o nada para dejarlo como está |
| `maxMessageSize` | El mensaje más grande que se envía, contando 2 bytes por carácter. Sin límite por defecto (1 MB hasta la 5.2.1). [Qué pasa con uno mayor](#guarantees) |

**Tiempo y conexión**

| Opción | Qué hace |
| --- | --- |
| `throttleMs` | Reúne los cambios durante este tiempo y los envía juntos. 100 por defecto, 0 envía enseguida |
| `batchUpdates`, `batchTimeWindow` | Con `true`, espera además este tiempo. 300 ms por defecto |
| `onError` | `(error) => void` |
| `onConnectionStatusChange` | `(status) => void`, con `"connecting"`, `"connected"`, `"disconnected"` o `"error"` |
| `autoReconnect` | Llama a `socket.reconnect()` cuando se cae la conexión, si el socket tiene ese método. Un `WebSocket` del navegador no lo tiene. `true` por defecto |
| `maxReconnectAttempts`, `reconnectDelay` | 5 intentos por defecto, con 1000 ms antes del primero y esperas más largas después |

### Rutas {#security-options}

```js
import { protect } from "jods/sync/protect";

sync(socket, board, {
  protect: protect({
    allowKeys: ["tasks", "user"],
    allowPaths: ["user.name", "settings.*"],
    sensitiveKeys: ["password", "tasks.*.email"],
  }),
});
```

- `*` vale por cualquier clave, así que `"messages.*.text"` permite solo `text` en cada mensaje.
- `allowPaths` se suma a `allowKeys`. Una ruta por debajo de una clave de `allowKeys` limita esa clave: aquí solo se comparte `name` de `user`.
- **`sensitiveKeys` funciona en las dos direcciones.** Los valores bloqueados no se envían, ni siquiera dentro de un objeto que se añade, se reemplaza o se borra. Los cambios que llegan no pueden ponerlos ni borrarlos.
- Un nombre bloqueado sin punto, como `"password"`, se bloquea a cualquier profundidad. Una ruta con puntos bloquea esa ruta y todo lo que hay debajo.
- Un número en una ruta bloqueada, como el `1` de `users.1.email`, bloquea todas las claves numéricas de ese lugar. En `allowPaths`, un número por debajo del primer nivel no permite nada. Usa `*`.
- **No pongas valores privados en los elementos de una lista.** Ponlos en un objeto con el id como clave. Cuando el otro lado quita un elemento, sus valores bloqueados también desaparecen, y si borra uno en medio de la lista, un valor bloqueado puede acabar junto a otro elemento.
- `mapToPatch` y `onDiffSend` se ejecutan después de esta comprobación. No añadas ahí valores privados.
- No uses `__old`, `__new`, `__added`, `__removed` ni `__circular` como claves en tus datos.

Tu servidor también tiene que comprobar quién puede leer y cambiar cada cosa.

### `validateSchema` {#validateschema}

Un esquema con `parse()`, como los de [Zod](https://jods.run/es/zod-integration.md), comprueba el estado al que llevarían los cambios:

```js
import { j } from "jods/zod";

sync(socket, board, {
  validateSchema: j.object({
    title: j.string(),
    tasks: j.array(j.object({ id: j.string(), text: j.string() })),
  }),
});
```

Si lanza un error, se descarta todo el mensaje y se llama a `onError`. Lo que devuelve el esquema no se usa, así que los valores por defecto y las transformaciones no tienen efecto. Las claves `computed()` quedan fuera de la comprobación.

Una función recibe los propios cambios. Devuelve `true` para aceptarlos, o `{ valid, message }` para dar un motivo:

```js
sync(socket, board, {
  validateSchema: changes => !("role" in changes),
});
```

### El orden de las comprobaciones {#order}

Los cambios que llegan pasan por `mapFromPatch`, las reglas de rutas y `filter`, `validateSchema`, `sanitize`, `onPatchReceive`, y otra vez por las reglas de rutas. Un error en cualquiera de ellos descarta el mensaje y llama a `onError`.

## Qué garantiza sync {#guarantees}

Una escritura tuya llega al otro lado si se cumple todo esto:

- **Los dos lados empiezan con el mismo estado.** Solo se envían cambios. Desde la 6.0, un cambio dentro de un objeto que el otro lado no tiene se omite allí. Para llenar un lado que empieza vacío, envíale el estado completo como `changes` sin marcadores, o llama allí a `patch(store, state)` antes de `sync()`. Después de `sync()`, ese patch se envía a todos y sustituye objetos enteros.
- **Solo un lado escribe cada clave.** Si dos lados cambian la misma clave casi a la vez, pueden quedar con valores distintos. Esto incluye añadir a la misma lista: ningún elemento se convierte en un hueco, pero el orden puede diferir y puede perderse un elemento. Da a cada lado su propia clave o guarda los elementos por id en un objeto.
- **Nadie elimina el objeto que la contiene.** Si un lado elimina un objeto mientras otro cambia algo dentro, gana la eliminación (desde la 6.0). El cambio no recupera una parte del objeto.
- **Los mensajes llegan en orden.** WebSocket, `BroadcastChannel` y `MessagePort` lo cumplen. Las llamadas separadas a `fetch` no.
- **El socket sigue abierto, o solo se cierra el del emisor.** Lo que escribes con tu socket cerrado se envía cuando se vuelve a abrir. Los mensajes que otros enviaron mientras tanto no se repiten, así que vuelve a cargar el estado actual tras una desconexión. Esto vale para un mismo objeto socket que se vuelve a abrir. Si creas un socket nuevo y llamas otra vez a `sync()`, lo escrito entre medias no se envía.
- **No se hace mientras se aplica un cambio remoto.** Cuando un suscriptor escribe en el store como respuesta a un cambio remoto, esa escritura no envía un mensaje propio, para que los dos lados no se respondan sin fin. Puede salir con una escritura posterior, o no salir nunca, así que no cuentes con que llegue al otro lado.
- **El mensaje no supera `maxMessageSize`,** si defines uno, y `filter` lo acepta. Si no, se descarta. Si era un cambio en una lista, los cambios posteriores pueden llegar a otra fila en el otro lado, así que vuelve a cargar el estado.
- **Tu servidor acepta mensajes de ese tamaño.** Si no, suele cerrar la conexión, y `onError` no se entera del cambio perdido. Sube el límite allí (`maxHttpBufferSize` en Socket.io, 1 MB por defecto), o pon ese valor en `maxMessageSize`: así solo se descarta ese mensaje, y se llama a `onError`. Un `RTCDataChannel` también tiene un límite, `connection.sctp.maxMessageSize`.
- **Una lista puede convertirse en un objeto, y un objeto en una lista** (desde la 4.8). Si el lado que escribe tiene una versión anterior, el otro lado recibe un valor incorrecto.
- **`undefined` llega como en JSON** (desde la 4.6). Una clave puesta a `undefined` no existe en el otro lado, y un elemento de una lista es `null` allí. Si el lado que escribe tiene la 4.5 o una anterior, una clave o un elemento nuevo puesto a `undefined` llega como `{}`.

**¿Miles de filas?** Una fila que se añade a una lista o se quita de ella envía todas las filas que van detrás. Guárdalas en un objeto con el id como clave, y da a cada fila un número para ordenarlas. Así solo se envía esa fila.

## Mensajes {#syncmessage}

`send` recibe esto como texto JSON, y el `event.data` que llega debe tener la misma forma:

```ts
interface SyncMessage<T> {
  clientId: string; // un mensaje con tu propio id se ignora
  changes: Changes<T>;
  prefix?: string;
  timestamp?: number;
}
```

`changes` tiene la forma de lo que devuelve [`diff()`](https://jods.run/es/api-reference.md#diff): `{ count: { __old: 1, __new: 2 } }`. `{ __added: value }` es una clave o un elemento nuevo, y `{ __removed: value }` uno borrado.

**Un valor nuevo llega entero,** en `__new` o `__added`, con todas sus claves. Si tu propio `filter` o `mapToPatch` busca una clave, mira también ahí dentro.

### `patch(target, changes)` {#patch}

Aplica esos cambios a un store o a un objeto, y lo devuelve. Un servidor puede usarlo para mantener su propia copia:

```js
import { json, store } from "jods";
import { diff } from "jods/diff";
import { patch } from "jods/sync";

const local = store({ cards: [] });
const remote = store({ cards: [] });

const before = json(local);
local.cards.push("c1");
patch(remote, diff(before, json(local))); // remote.cards es ["c1"]
```

También acepta valores normales, `{ count: 2 }`. Se saltan las claves `__proto__`, `constructor` y `prototype`, y las claves `computed()`. Desde la 6.0 también se salta un cambio dentro de un objeto o de un elemento de una lista que no está ahí. Una lista u otro valor que no sea un objeto plano se ignora, igual que `null`.

## Otros transportes {#transports}

`sync` necesita un objeto con `send(text)`, y con `addEventListener` u `onmessage`:

```ts
interface SyncSocket {
  send: (text: string) => void;
  onmessage?: ((event: { data: string }) => void) | null;
  // type es "message", "open", "close" o "error"
  addEventListener?: (type: string, listener: (event: any) => void) => void;
  removeEventListener?: (type: string, listener: (event: any) => void) => void;
  readyState?: number | string;
}
```

### Pestañas {#broadcastchannel}

```js
import { syncWithBroadcastChannel } from "jods/sync";
import { protect } from "jods/sync/protect";

const stopSync = syncWithBroadcastChannel(board, "board", {
  protect: protect({ allowKeys: ["title"] }),
});
```

`syncWithBroadcastChannel()` abre el canal, y lo cierra cuando detienes la sincronización. Desde la 4.8 también puedes usar un canal propio: llama a `sync(channel, board)` y ciérralo tú.

### Workers y `MessagePort` {#workers}

```js
const worker = new Worker("/board-worker.js");

const stopSync = sync(
  {
    send: text => worker.postMessage(text),
    addEventListener: (type, fn) => worker.addEventListener(type, fn),
    removeEventListener: (type, fn) => worker.removeEventListener(type, fn),
  },
  board
);
```

Con un `MessagePort`, llama también a `port.start()`.

### Server-Sent Events y `fetch` {#sse}

Para servidores sin WebSockets. Los mensajes llegan por `EventSource` y salen con `fetch`:

```js
const source = new EventSource("/api/board/events");

const stopSync = sync(
  {
    send: text => {
      fetch("/api/board", { method: "POST", body: text });
    },
    addEventListener: (type, fn) => source.addEventListener(type, fn),
    removeEventListener: (type, fn) => source.removeEventListener(type, fn),
  },
  board,
  { throttleMs: 500 }
);
```

Dos llamadas a `fetch` pueden llegar en otro orden. Si eso importa, envía la siguiente cuando haya terminado la anterior.

### Socket.io {#socket-io}

```js
import { io } from "socket.io-client";

const socket = io("https://example.com");
let receive;

const stopSync = sync(
  {
    send: text => socket.emit("board", text),
    addEventListener: (type, fn) => {
      if (type !== "message") return;
      receive = text => fn({ data: text });
      socket.on("board", receive);
    },
    removeEventListener: type => {
      if (type === "message") socket.off("board", receive);
    },
  },
  board
);
```

### Un iframe {#iframe}

Da a `postMessage` la dirección de la otra página, y comprueba de dónde vienen los mensajes:

```js
const origin = "https://widget.example.com";
const frame = document.querySelector("iframe");
let receive;

const stopSync = sync(
  {
    send: text => frame.contentWindow.postMessage(text, origin),
    addEventListener: (type, fn) => {
      if (type !== "message") return;
      receive = event => {
        if (event.origin === origin && event.source === frame.contentWindow) fn(event);
      };
      window.addEventListener("message", receive);
    },
    removeEventListener: type => {
      if (type === "message") window.removeEventListener("message", receive);
    },
  },
  board
);
```

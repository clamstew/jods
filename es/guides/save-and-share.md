# Guardar y compartir

> Guarda un store en el dispositivo, trabaja sin conexión y muestra cada cambio a todos

# 🔗 Guardar y Compartir {#save-and-share}

Una línea guarda un store en este dispositivo y en cada pestaña abierta. Otra línea lo comparte con todos los demás a través de tu servidor. Cambias tus datos como siempre, `todo.done = true`. Nunca escribes código que cargue, guarde o envíe.

| El store es para | Importas | Escribes |
| --- | --- | --- |
| Este dispositivo | `persist` de `jods/live` | `persist(settings, "settings")` |
| Todos | `persist` y `sync` de `jods/live` | `persist(list, "list")` y `sync(list, "/live")` |

## En este dispositivo {#on-this-device}

```js
import { store } from "jods";
import { persist } from "jods/live";

const settings = store({ theme: "light", size: 16 });
persist(settings, "settings");

settings.theme = "dark"; // sigue oscuro después de recargar
```

- **La línea siguiente ya tiene lo guardado.** Eso cuenta más que lo que está en el código. Una clave que es nueva en el código se queda, y una que alguien borró no vuelve. Un cambio hecho mientras se leen esas líneas guardadas, también cuando la página vuelve de la caché, se queda.
- **Desde el primer cambio se guarda cada cambio.** Si más tarde cambias `size: 16` en el código, quien ya cambió algo antes sigue con 16. Por eso los textos y las opciones que pertenecen a tu código se quedan fuera del store.
- **Las pestañas con el mismo nombre se siguen al momento.** Si dos de ellas cambian cosas distintas, [los dos cambios se quedan](#two-people).
- **Cada cambio se guarda por separado,** con claves que empiezan por `jods:`. Lo que la versión 6 guardó como JSON con la misma clave no se carga. [Tómalo](https://jods.run/es/upgrading.md#saved-data) una vez si lo necesitas.
- Las funciones no se guardan. Un `computed()` que tu código pone en el store vuelve a estar ahí después de recargar, pero no uno en una fila que alguien añadió. Para un valor de cada fila escribe una función, `const total = line => line.price * line.count`, y muestra `total(line)`.
- Una fecha vuelve como texto.
- Usa `localStorage`, donde caben unos 5 MB. Solo hasta que se cierre la pestaña: `persist(draft, "draft", sessionStorage)`.
- `persist()` devuelve una función que lo termina. Lo que cambiaste justo antes también se guarda. Un cambio hecho justo antes de que la página se oculte también se guarda.

**Lo que no debe guardarse** va en un store propio:

```js
const board = store({ cards: [] });
const view = store({ filter: "", openId: null }); // solo aquí, solo ahora
persist(board, "board");
```

No guardes nunca una contraseña ni un token: cualquier script de la página puede leerlos.

**Si el almacenamiento está lleno o bloqueado,** la página sigue sin él, y la consola lo dice. Para mostrarlo, lee `open`:

```js
const device = persist(board, "board");
// en render():
html`${!device.open && html`<p>No se guarda en este dispositivo</p>`}`;
```

**Cuando tu código necesita otra forma,** cambia los datos después de `persist()`:

```js
persist(settings, "settings");
// Antes, size era un texto como "16px"
if (typeof settings.size === "string") settings.size = parseInt(settings.size);
```

Lo que guardó una versión anterior de tu aplicación se carga tal cual. Si tu página no puede funcionar sin una lista, dilo en el mismo lugar: `if (!Array.isArray(board.cards)) board.cards = [];`. Si los datos guardados por jods/live están dañados, `persist()` copia primero esa línea en `<key>.backup` y después la informa con `onError`. La clave de la copia es la clave de persist más `.backup`, sin el prefijo `jods:`. Para `persist(todos, "todos")` esa clave es `todos.backup`. Solo se guarda la primera copia. Esto cubre el JSON malo, y el JSON que no es una línea guardada, incluido `{}`, una lista `ops` mala, un `done` que no es una lista, y `{"of":123}`. Una línea dañada se copia siempre que aplicarla falla, incluida una línea como `{"all":1,"ops":0}`. `persist()` no escribe encima de la línea dañada hasta que algo cambia. Si la propia copia no se puede escribir, `onError` recibe primero ese `Error` de escritura, después el `Error` de la línea dañada, y la línea dañada se queda. Los cambios posteriores se siguen guardando. Si `onError` lanza un error, las demás líneas guardadas se cargan igual.

```js
localStorage.getItem("todos.backup")
```

**Cerrar sesión:** quita las claves que empiezan por `jods:` y terminan en `/settings`, quita también `settings.backup`, escribe una clave que solo cambia el cierre de sesión, y después `location.reload()`. ¿El mismo clic también cambia datos, como `app.user = null`? Entonces llama antes a `flush()`, o ese cambio lo guarda todo otra vez. Las otras pestañas abiertas aún tienen los datos. Con esta línea, una vez en tu aplicación, también se van. No escuches una clave `jods:` quitada: un guardado normal quita las claves antiguas cuando las junta.

```js
for (const key of Object.keys(localStorage)) {
  if (key.startsWith("jods:") && key.endsWith("/settings")) localStorage.removeItem(key);
}
localStorage.removeItem("settings.backup");
localStorage.setItem("signed-out", String(Date.now()) + Math.random());
location.reload();
```

```js
addEventListener("storage", e => e.key === "signed-out" && location.reload());
```

**En un servidor** no hace nada. Si tu servidor genera el HTML, llámalo después del primer render, en React con `useEffect(() => persist(draft, "draft"), [])`. Si no, ese render muestra algo distinto de lo que mostró el servidor.

## Con todos los demás {#with-everybody-else}

```js
import { store } from "jods";
import { history } from "jods/history";
import { persist, sync } from "jods/live";

const list = store({ todos: [] });
const mine = history(list); // deshacer, solo lo que se hizo en esta página
persist(list, "list"); // en este dispositivo, también lo que el servidor aún no tiene
const server = sync(list, "/live"); // todos los demás
```

Cada línea funciona sin las otras. Aquí `persist()` también viene de `jods/live`: guarda cada cambio por separado, para poder enviarlo más tarde. Además guarda el primer contenido del store, antes de que alguien cambie algo.

El servidor, en Node. Ejecuta `npm install ws`, guarda esto como `server.mjs` y arráncalo con `node server.mjs`:

```js
import { WebSocketServer } from "ws";
import { store } from "jods";
import { persist, serve } from "jods/live/server";

const list = store({ todos: [] });
persist(list, "list.jsonl"); // antes de que se conecte la primera página

new WebSocketServer({ port: 3000 }).on("connection", socket => serve(list, socket));
```

La página: `sync(list, "ws://localhost:3000")`. Una dirección como `/live` está en el servidor del que viene la página.

El servidor tiene un store como el de la página. Cuando escribe `list.todos.push(…)`, todos lo ven.

**Sin conexión** la página sigue funcionando. Lo que haces se envía cuando vuelve la conexión, como muy tarde 8 segundos después de que vuelva el servidor. Con `persist()`, también después de recargar.

`sync()` devuelve lo que necesitas para mostrarlo. Lee ambos en `render()`:

```js
class OnlineSign extends JodsElement {
  render() {
    return html`${server.open ? "En línea" : "Sin conexión"}${server.waiting ? `, ${server.waiting} sin enviar` : ""}`;
  }
}
```

`server()` lo termina. Si la red desaparece sin avisar, `server.open` lo nota en 30 segundos como máximo.

**¿Tu aplicación guardaba antes como JSON con la misma clave?** `jods/live` no lo lee solo. [Estas líneas](https://jods.run/es/upgrading.md#saved-data) lo toman una vez.

## Deshacer {#undo}

`history(list)` deshace solo lo que se hizo en esta página. Si otra persona ha cambiado lo mismo desde entonces, su cambio se queda. Si borras una fila y lo deshaces, la recuperas con todo lo que otros hicieron en ella mientras tanto.

Un turno de tu código es un paso, y también lo es escribir en un campo sin pausa.

## Dos personas a la vez {#two-people}

| Hacen esto | Todos reciben |
| --- | --- |
| Cambiar dos campos de una fila | Ambos |
| Cambiar el mismo campo | El último, entero. Dos textos no se mezclan |
| Añadir una fila cada una | Ambas filas |
| Mover una fila y cambiarla | Ambos |
| Borrar una fila y cambiarla | La fila ya no está. Deshacer la trae de vuelta con el cambio |
| Borrar una fila y deshacer un cambio en ella | El cambio se queda en la fila borrada. Deshacer sigue con lo que se ve |
| Añadir una etiqueta cada una, en una lista de textos | Ambas etiquetas |

"El último" es lo que se escribió más tarde, no lo que llegó más tarde: un teléfono que estaba sin conexión envía sus cambios con su hora. Cuenta el reloj del servidor, así que un dispositivo con la hora mal puesta no cambia nada de esto.

## Reglas para datos compartidos {#rules}

1. **Cada fila tiene un `id` que nadie más puede crear:** `crypto.randomUUID()`. No `length + 1`. Los navegadores lo tienen con `https` y en `localhost`. Para probar un teléfono en `http://192.168.1.5`, usa `Math.random().toString(36).slice(2)`.
2. **No cuentes con `total++`.** Dos personas que lo hacen a la vez cuentan uno. Da a cada voto una fila o un nombre en una lista, y cuéntalos con `computed()`.
3. **Una tarjeta que cambia de columna:** una sola lista y un campo `column`. No una lista por columna.
4. **Lo que solo necesita esta página va en otro store:** un filtro, la fila abierta. De esa fila guarda el `id`.

## Quién puede ver y hacer qué {#who-may}

Quien se conecta recibe todo el store, también lo que se cambió o borró desde que arrancó el servidor. Así que usa un store por sala, y averigua quién es antes de llamar a `serve()`:

```js
const rooms = new Map();
const room = name => {
  if (!rooms.has(name)) {
    const board = store({ tasks: [] });
    persist(board, `${name}.jsonl`);
    rooms.set(name, board);
  }
  return rooms.get(name);
};

new WebSocketServer({ port: 3000 }).on("connection", (socket, request) => {
  const user = whoIs(request); // tuyo: lee la cookie
  if (!user) return socket.close();
  serve(room(user.team), socket, {
    canWrite: (path, value) => user.isAdmin || path[0] === "tasks",
  });
});
```

`canWrite` recibe cada cambio. Una fila está en `path` con su `id`: `["tasks", "x7", "title"]`. Lo que se borra tiene el valor `undefined`, y una fila nueva o movida está entera. Si dice que no, el cambio se deshace en la página que lo hizo, y nadie más lo ve. Tiene que responder al momento: una promesa o un error cuentan como no.

**Di lo que está permitido, no lo que está prohibido.** `path[2] !== "locked"` no protege ese campo: alguien puede enviar también la fila entera, y entonces `path` termina en su `id`.

```js
canWrite: path => path[0] === "tasks" && path[2] === "done" // puede marcar, nada más
```

## Dónde funciona el servidor {#where-it-runs}

El servidor guarda el store en su memoria y en un archivo. Por eso tiene que ser un programa que siga encendido. Un servicio que arranca tu código de nuevo en cada petición no puede hacerlo.

- **Node, Bun y Deno** ejecutan el servidor de arriba tal como está. Un servidor pequeño basta para unos cientos de personas en una sala, o para mil salas.
- **Una versión nueva** puede arrancar mientras la anterior aún funciona. No se pierde nada: la anterior termina con su siguiente cambio, y sus páginas pasan a la nueva. Pero dos servidores que siguen encendidos no pueden compartir un archivo.
- **Si no se puede escribir en el archivo,** por ejemplo porque el disco está lleno, el servidor termina con un error, y ninguna página cree que su cambio ha llegado. Así que deja que algo lo arranque otra vez: systemd, pm2, Docker o tu proveedor.
- **Muchos proveedores dan un disco vacío a cada versión nueva.** Pon el archivo en uno que se conserve, a menudo llamado volumen.
- Detén el servidor antes de cambiar el archivo a mano.

Bun y Deno tienen sus propios WebSockets, así que no necesitan `ws`. En Bun:

```js
Bun.serve({
  port: 3000,
  fetch: (request, server) => (server.upgrade(request, { data: new EventTarget() }) ? undefined : new Response("A WebSocket, please", { status: 400 })),
  websocket: {
    closeOnBackpressureLimit: true, // una página que se ha parado vuelve más tarde
    open(socket) {
      socket.data.send = text => socket.send(text);
      socket.data.close = () => socket.close();
      serve(list, socket.data);
    },
    message: (socket, data) => socket.data.dispatchEvent(new MessageEvent("message", { data })),
    close: socket => socket.data.dispatchEvent(new Event("close")),
  },
});
```

En Deno:

```js
Deno.serve({ port: 3000 }, request => {
  const { socket, response } = Deno.upgradeWebSocket(request);
  serve(list, socket);
  return response;
});
```

**Cloudflare** no tiene archivos. Allí una sala es un Durable Object, y su pequeña base de datos guarda el store:

```js
const inDatabase = sql => {
  sql.exec("CREATE TABLE IF NOT EXISTS lines (data TEXT)");
  let hear, lines = 0;
  return {
    postMessage(data) {
      if (data.slice(0, 20).includes('"all":1,')) sql.exec("DELETE FROM lines"), (lines = 0); // esta línea lo tiene todo
      sql.exec("INSERT INTO lines VALUES (?)", data);
      if (++lines > 5000) hear({ data: '{"hi":1}' }); // pide todo en una sola línea
    },
    addEventListener(type, fn) {
      if (type !== "message") return;
      hear = fn;
      sql.exec("SELECT data FROM lines ORDER BY rowid").toArray().forEach(fn);
    },
  };
};

export class Room {
  constructor({ storage }) {
    this.list = store({ todos: [] });
    persist(this.list, inDatabase(storage.sql));
  }
  fetch() {
    const { 0: page, 1: socket } = new WebSocketPair();
    socket.accept();
    serve(this.list, socket);
    return new Response(null, { status: 101, webSocket: page });
  }
}
```

## Para qué no sirve {#limits}

- **Datos grandes.** Es para un tablero, una lista o un formulario de un equipo: hasta 1 MB más o menos. Cada página lo recibe todo.
- **Pestañas que escriben todas muchas veces por segundo,** cada una con un temporizador. `jods/live` conserva el orden exacto.
- **Un texto que dos personas escriben juntas.** Usa [Yjs](https://jods.run/es/guides/yjs-crdt.md) para eso.
- **Abrir la propia página sin conexión.** Eso necesita un service worker.
- **Estar fuera más de 30 días.** Cuando arranca, el servidor olvida lo que se borró hace más tiempo. Una pestaña que ha dormido más puede traerlo de vuelta.

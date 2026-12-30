---
title: Guardar y compartir
description: Guarda un store en el dispositivo, trabaja sin conexión y muestra cada cambio a todos
---

# 🔗 Guardar y Compartir {#save-and-share}

`jods/live` mantiene un store al día: en este dispositivo, en otras pestañas y con todos los demás a través de tu servidor. Cambias tus datos como siempre, `todo.done = true`. Nunca escribes código que cargue, guarde o envíe.

```js
import { store } from "jods";
import { history } from "jods/history";
import { persist, sync } from "jods/live";

const list = store({ todos: [] });
const mine = history(list); // deshacer, solo lo que se hizo en esta página
persist(list, "list"); // en este dispositivo
const server = sync(list, "/live"); // todos los demás
```

Cada línea funciona sin las otras.

## En este dispositivo {#on-this-device}

```js
import { store } from "jods";
import { persist } from "jods/live";

const settings = store({ theme: "light", size: 16 });
persist(settings, "settings");

settings.theme = "dark"; // sigue oscuro después de recargar
```

- **La línea siguiente ya tiene lo guardado.** Eso cuenta más que lo que está en el código. Una clave que es nueva en el código se queda.
- **También se guarda aquello con lo que empieza el código, en la primera visita.** Si más tarde cambias `size: 16` en el código, quien ya estuvo aquí sigue con 16. Por eso los textos y las opciones que pertenecen a tu código se quedan fuera del store.
- **Las pestañas con el mismo nombre se siguen al momento.** Si dos de ellas cambian cosas distintas, [los dos cambios se quedan](#two-people).
- Los valores de `computed()` y las funciones no se guardan. Una fecha vuelve como texto.
- Usa `localStorage`, donde caben unos 5 MB. Solo hasta que se cierre la pestaña: `persist(draft, "draft", sessionStorage)`.
- `persist()` devuelve una función que lo termina. Lo que cambiaste justo antes también se guarda.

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

**Cerrar sesión:** `localStorage.clear()`, y después `location.reload()`.

**En un servidor,** `persist()` de `jods/live` no hace nada. Si tu servidor genera el HTML, llámalo después del primer render, en React con `useEffect(() => persist(draft, "draft"), [])`. Si no, ese render muestra algo distinto de lo que mostró el servidor.

## Con todos los demás {#with-everybody-else}

El servidor, en Node, con `ws` de npm:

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

`server()` lo termina.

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
| Añadir una etiqueta cada una, en una lista de textos | Ambas etiquetas |

## Reglas para datos compartidos {#rules}

1. **Cada fila tiene un `id` que nadie más puede crear:** `crypto.randomUUID()`. No `length + 1`. Los navegadores lo tienen con `https` y en `localhost`. Para probar un teléfono en `http://192.168.1.5`, usa `Math.random().toString(36).slice(2)`.
2. **No cuentes con `total++`.** Dos personas que lo hacen a la vez cuentan uno. Da a cada voto una fila o un nombre en una lista, y cuéntalos con `computed()`.
3. **Una tarjeta que cambia de columna:** una sola lista y un campo `column`. No una lista por columna.
4. **Lo que solo necesita esta página va en otro store:** un filtro, la fila abierta. De esa fila guarda el `id`.

## Quién puede ver y hacer qué {#who-may}

Quien se conecta recibe todo el store. Así que usa un store por sala, y averigua quién es antes de llamar a `serve()`:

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

server.on("connection", (socket, request) => {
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

## Para qué no sirve {#limits}

- **Datos grandes.** Es para un tablero, una lista o un formulario de un equipo: hasta 1 MB más o menos. Cada página lo recibe todo.
- **Un texto que dos personas escriben juntas.** Usa [Yjs](./yjs-crdt) para eso.
- **Abrir la propia página sin conexión.** Eso necesita un service worker.
- **Estar fuera más de 30 días.** Cuando arranca, el servidor olvida lo que se borró hace más tiempo. Una pestaña que ha dormido más puede traerlo de vuelta.

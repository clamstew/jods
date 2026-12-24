---
sidebar_position: 1
title: Streaming
description: Streaming unidireccional de eventos desde fuentes asíncronas hacia un store de jods con stream() de jods/stream
---

# 📡 Streaming con `stream()`

`stream()` es un transporte unidireccional y de solo anexado. **No es exclusivo de WebSocket**. Cualquier fuente admitida puede empujar eventos a un store de jods **mutando el proxy del store directamente**.

Las fuentes admitidas incluyen `WebSocket`, `EventSource` (SSE), `BroadcastChannel`, `EventTarget` del DOM, `EventEmitter` de Node, `ReadableStream`, `AsyncIterable` y una función de callback simple.

Se publica como **entrada independiente** para que las apps que nunca hacen streaming no paguen nada:

```javascript
import { store } from "jods";
import { stream } from "jods/stream";
```

Complementa las demás primitivas de transporte:

- **`stream()`** - solo recibe. De solo anexado y transformable. Ideal para feeds de chat, telemetría, fragmentos de archivos y difusión entre pestañas.
- **`sync()`** - bidireccional. Detecta cambios locales y los envía mientras aplica los remotos.
- **`persist()`** - hace instantáneas y restaura el estado completo en el almacenamiento.

```javascript
import { store } from "jods";
import { stream } from "jods/stream";

const chat = store({ messages: [] });
const socket = new WebSocket("wss://chat.example.com");

const stop = stream(socket, chat, {
  into: "messages",
  transform: (m) => JSON.parse(m.data),
});

// más tarde, cuando hayas terminado:
stop();
```

## Cómo funciona

Cada evento pasa por un pipeline opcional antes de tocar el store:

```
parseJson → filter → transform → schema → apply
```

Cada etapa es opcional. Todo lo que lance una excepción (un payload JSON mal formado, un esquema que rechace, un `transform` defectuoso) se informa a través de `onError` y se omite. Un solo mensaje incorrecto nunca derriba el stream.

### Dónde van los datos (`into`)

| `into` | Comportamiento |
| --- | --- |
| `"messages"` / `"chat.messages"` / `["chat","messages"]` | Si el destino es un **array**, **empuja** el evento; de lo contrario, lo **asigna** |
| `(event, store) => { ... }` | Mutas el store tú mismo |
| omitido | **Fusión superficial** del objeto del evento en el store |

También puedes pasar el manejador de mutación como 3.er argumento (las opciones como 4.º):

```javascript
stream(socket, chat, (msg, store) => {
  store.messages.push(msg);
  store.lastAt = Date.now();
});
```

## Fuentes admitidas

| Fuente | Notas |
| --- | --- |
| `WebSocket`, `EventSource` | Escucha eventos `message`; el payload está en `event.data` |
| `BroadcastChannel` | Misma forma de evento `message`; ideal para varias pestañas |
| `EventTarget` del DOM | Pasa un `eventName` personalizado |
| `EventEmitter` de Node | Pasa un `eventName` personalizado (por defecto `"message"`) |
| `ReadableStream` | Se consume mediante un reader hasta que el stream se cierra |
| `AsyncIterable` | Se consume con `for await` |
| `function` | `(emit, onError) => teardown` - totalmente conectable |

## Opciones

| Opción | Tipo | Descripción |
| --- | --- | --- |
| `into` | `string \| string[] \| (event, store) => void` | Dónde aterriza cada evento (véase arriba) |
| `filter` | `(event) => boolean` | Descarta eventos que devuelvan `false` |
| `transform` | `(event) => any` | Remodela o convierte antes de la validación |
| `schema` | Tipo Zod o predicado | Valida cada evento; los eventos no válidos se omiten |
| `throttleMs` | `number` (ms) | Encola eventos y los vacía juntos como máximo una vez por ventana |
| `batch` | `boolean` | Agrupa cada vaciado en un único `batch(store, fn)` de `jods/batch` |
| `parseJson` | `boolean` | Aplica `JSON.parse` automáticamente a payloads `event.data` de tipo cadena |
| `eventName` | `string` | Nombre del evento para fuentes `EventTarget` / `EventEmitter` |
| `ssrSafe` | `boolean` (por defecto `true`) | Omite fuentes solo de navegador durante el SSR |
| `useRAF` | `boolean` | Programa los vaciados con throttle mediante `requestAnimationFrame` |
| `onMessage` | `(event) => void` | Gancho de observabilidad para los eventos que sobreviven |
| `onError` | `(err, event?) => void` | Se llama ante cualquier fallo por evento |

## 🧪 Ejemplos de transporte

### 1. Streaming HTTP (`ReadableStream` / NDJSON)

`fromLineStream` convierte un `ReadableStream` de bytes en un generador asíncrono de valores JSON, uno por línea delimitada por salto de línea:

```javascript
import { store } from "jods";
import { stream, fromLineStream } from "jods/stream";

const eventStore = store({ events: [] });

const res = await fetch("/api/events");
if (!res.body) throw new Error("missing response body");

const stop = stream(fromLineStream(res.body), eventStore, {
  into: "events",
});
```

También puedes pasar `res.body` directamente cuando los fragmentos ya son objetos decodificados. Para NDJSON UTF-8 por HTTP, prefiere `fromLineStream`.

### 2. `EventSource` (SSE)

```javascript
import { store } from "jods";
import { stream } from "jods/stream";

const live = store({ ticks: [] });
const source = new EventSource("/api/ticks");

const stop = stream(source, live, {
  into: "ticks",
  parseJson: true, // JSON.parse en event.data de tipo cadena
});
```

### 3. `BroadcastChannel`

```javascript
import { store } from "jods";
import { stream, streamFromBroadcastChannel } from "jods/stream";

const shared = store({ tabState: null });

// Helper de conveniencia (abre y cierra el canal por ti)
const stop = streamFromBroadcastChannel(shared, "tabs", {
  into: "tabState",
  transform: (event) => event.data,
});

// O conecta el canal tú mismo
const channel = new BroadcastChannel("tabs");
stream(channel, shared, {
  into: "tabState",
  transform: (event) => event.data,
});
```

### 4. `AsyncIterable`

```javascript
import { store } from "jods";
import { stream } from "jods/stream";

const feed = store({ items: [] });

async function* poll() {
  while (true) {
    const res = await fetch("/api/next");
    yield await res.json();
  }
}

const stop = stream(poll(), feed, { into: "items" });
```

### 5. Fuentes de callback

Una fuente de función recibe `emit` y `onError`. Devuelve un teardown si necesitas limpieza:

```javascript
import { store } from "jods";
import { stream } from "jods/stream";

const sensor = store({ reading: null });

const stop = stream(
  (emit, onError) => {
    const id = setInterval(async () => {
      try {
        const res = await fetch("/api/sensor");
        emit(await res.json());
      } catch (err) {
        onError(err instanceof Error ? err : new Error(String(err)));
      }
    }, 1000);

    return () => clearInterval(id);
  },
  sensor,
  { into: "reading" }
);
```

## Más ejemplos

### Fragmentos de subida de archivos

```javascript
const fileStore = store({ chunks: [] });

stream(file.stream(), fileStore, { into: "chunks" });
```

### Telemetría validada con esquema

```javascript
import { z } from "zod";

const schema = z.object({ id: z.string(), value: z.number() });

stream(socket, telemetry, {
  parseJson: true,
  schema,
  into: (msg, store) => {
    store.readings[msg.id] = msg;
  },
  onError: (err) => console.warn("lectura incorrecta descartada", err),
});
```

## Contrapresión

Los streams de alto volumen pueden saturar la UI. Usa `throttleMs` para encolar eventos y aplicarlos en vaciados periódicos. Cada vaciado agrupado (throttle o `batch: true`) se ejecuta dentro de `batch(store, fn)` de `jods/batch`, de modo que los suscriptores se disparan **una vez por vaciado**:

```javascript
stream(socket, store, {
  into: "messages",
  throttleMs: 200,
  transform: (m) => JSON.parse(m.data),
});
```

Los eventos en cola **no** se descartan: se aplican juntos en el siguiente vaciado, conservando el orden.

## Seguridad en SSR

`stream()` está orientado al cliente. Por defecto (`ssrSafe: true`) los transportes solo de navegador (`WebSocket`, `EventSource`, `BroadcastChannel`) se omiten en el servidor y devuelven un teardown que no hace nada. Inicializa los streams en el cliente, por ejemplo dentro de `useEffect` o `entry.client.tsx`. Los iterables asíncronos, los readable streams, los `EventEmitter` de Node y las fuentes de función siguen ejecutándose en el servidor.

## Limpieza

`stream()` devuelve una función de teardown. Llámala para desconectar listeners, cancelar readers y limpiar cualquier temporizador pendiente de throttle/batch. Es seguro llamarla varias veces.

```javascript
const stop = stream(source, store, options);
// ...
stop();
```

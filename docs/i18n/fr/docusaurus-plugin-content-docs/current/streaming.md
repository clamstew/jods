---
sidebar_position: 1
title: Streaming
description: Streaming d'événements unidirectionnel depuis des sources asynchrones vers un store jods avec stream() de jods/stream
---

# 📡 Streaming avec `stream()`

`stream()` est un transport unidirectionnel et en ajout seulement. Il n'est **pas limité à WebSocket**. Toute source prise en charge peut pousser des événements dans un store jods en **mutant directement le proxy du store**.

Les sources prises en charge comprennent `WebSocket`, `EventSource` (SSE), `BroadcastChannel`, `EventTarget` du DOM, `EventEmitter` de Node, `ReadableStream`, `AsyncIterable` et une simple fonction de callback.

Il est livré comme **entrée séparée** pour que les apps qui ne font jamais de streaming ne paient rien :

```javascript
import { store } from "jods";
import { stream } from "jods/stream";
```

Il complète les autres primitives de transport :

- **`stream()`** - reçoit uniquement. En ajout seulement et transformable. Idéal pour les fils de discussion, la télémétrie, les fragments de fichiers et la diffusion multi-onglets.
- **`sync()`** - bidirectionnel. Détecte les changements locaux et les envoie tout en appliquant ceux qui arrivent à distance.
- **`persist()`** - capture et restaure l'état complet vers le stockage.

```javascript
import { store } from "jods";
import { stream } from "jods/stream";

const chat = store({ messages: [] });
const socket = new WebSocket("wss://chat.example.com");

const stop = stream(socket, chat, {
  into: "messages",
  transform: (m) => JSON.parse(m.data),
});

// plus tard, lorsque vous avez terminé :
stop();
```

## Fonctionnement

Chaque événement passe par un pipeline optionnel avant de toucher le store :

```
parseJson → filter → transform → schema → apply
```

Chaque étape est optionnelle. Tout ce qui lève une exception (un payload JSON mal formé, un schéma qui rejette, un `transform` défectueux) est signalé via `onError` et ignoré. Un seul message incorrect ne fait jamais tomber le stream.

### Où vont les données (`into`)

| `into` | Comportement |
| --- | --- |
| `"messages"` / `"chat.messages"` / `["chat","messages"]` | Si la cible est un **tableau**, **pousse** l'événement ; sinon l'**assigne** |
| `(event, store) => { ... }` | Mutez le store vous-même |
| omis | **Fusion superficielle** de l'objet événement dans le store |

Vous pouvez aussi passer le gestionnaire de mutation comme 3e argument (les options comme 4e) :

```javascript
stream(socket, chat, (msg, store) => {
  store.messages.push(msg);
  store.lastAt = Date.now();
});
```

## Sources prises en charge

| Source | Notes |
| --- | --- |
| `WebSocket`, `EventSource` | Écoute les événements `message` ; le payload est sur `event.data` |
| `BroadcastChannel` | Même forme d'événement `message` ; idéal pour le multi-onglets |
| `EventTarget` du DOM | Passez un `eventName` personnalisé |
| `EventEmitter` de Node | Passez un `eventName` personnalisé (par défaut `"message"`) |
| `ReadableStream` | Consommé via un reader jusqu'à la fermeture du stream |
| `AsyncIterable` | Consommé avec `for await` |
| `function` | `(emit, onError) => teardown` - entièrement branchable |

## Options

| Option | Type | Description |
| --- | --- | --- |
| `into` | `string \| string[] \| (event, store) => void` | Où atterrit chaque événement (voir ci-dessus) |
| `filter` | `(event) => boolean` | Écarte les événements qui renvoient `false` |
| `transform` | `(event) => any` | Remodèle ou convertit avant la validation |
| `schema` | Type Zod ou prédicat | Valide chaque événement ; les événements invalides sont ignorés |
| `throttleMs` | `number` (ms) | Met les événements en file et les vide ensemble au plus une fois par fenêtre |
| `batch` | `boolean` | Regroupe chaque vidage dans un seul `batch(store, fn)` depuis `jods/batch` |
| `parseJson` | `boolean` | Applique automatiquement `JSON.parse` aux payloads `event.data` de type chaîne |
| `eventName` | `string` | Nom d'événement pour les sources `EventTarget` / `EventEmitter` |
| `ssrSafe` | `boolean` (par défaut `true`) | Ignore les sources uniquement navigateur pendant le SSR |
| `useRAF` | `boolean` | Planifie les vidages avec throttle via `requestAnimationFrame` |
| `onMessage` | `(event) => void` | Crochet d'observabilité pour les événements conservés |
| `onError` | `(err, event?) => void` | Appelé à toute défaillance par événement |

## 🧪 Exemples de transport

### 1. Streaming HTTP (`ReadableStream` / NDJSON)

`fromLineStream` transforme un `ReadableStream` d'octets en générateur asynchrone de valeurs JSON, une par ligne délimitée par un saut de ligne :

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

Vous pouvez aussi passer `res.body` lui-même lorsque les fragments sont déjà des objets décodés. Pour du NDJSON UTF-8 en HTTP, préférez `fromLineStream`.

### 2. `EventSource` (SSE)

```javascript
import { store } from "jods";
import { stream } from "jods/stream";

const live = store({ ticks: [] });
const source = new EventSource("/api/ticks");

const stop = stream(source, live, {
  into: "ticks",
  parseJson: true, // JSON.parse sur event.data de type chaîne
});
```

### 3. `BroadcastChannel`

```javascript
import { store } from "jods";
import { stream, streamFromBroadcastChannel } from "jods/stream";

const shared = store({ tabState: null });

// Helper de commodité (ouvre et ferme le canal pour vous)
const stop = streamFromBroadcastChannel(shared, "tabs", {
  into: "tabState",
  transform: (event) => event.data,
});

// Ou branchez le canal vous-même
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

### 5. Sources de callback

Une source fonction reçoit `emit` et `onError`. Renvoyez un teardown si vous avez besoin d'un nettoyage :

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

## Autres exemples

### Fragments d'envoi de fichier

```javascript
const fileStore = store({ chunks: [] });

stream(file.stream(), fileStore, { into: "chunks" });
```

### Télémétrie validée par schéma

```javascript
import { z } from "zod";

const schema = z.object({ id: z.string(), value: z.number() });

stream(socket, telemetry, {
  parseJson: true,
  schema,
  into: (msg, store) => {
    store.readings[msg.id] = msg;
  },
  onError: (err) => console.warn("lecture incorrecte ignorée", err),
});
```

## Contre-pression

Les streams à fort volume peuvent saturer l'UI. Utilisez `throttleMs` pour mettre les événements en file et les appliquer lors de vidages périodiques. Chaque vidage regroupé (throttle ou `batch: true`) s'exécute dans `batch(store, fn)` depuis `jods/batch`, de sorte que les abonnés se déclenchent **une fois par vidage** :

```javascript
stream(socket, store, {
  into: "messages",
  throttleMs: 200,
  transform: (m) => JSON.parse(m.data),
});
```

Les événements en file **ne sont pas** écartés : ils sont appliqués ensemble au vidage suivant, en conservant l'ordre.

## Sécurité SSR

`stream()` est orienté client. Par défaut (`ssrSafe: true`), les transports uniquement navigateur (`WebSocket`, `EventSource`, `BroadcastChannel`) sont ignorés sur le serveur et renvoient un teardown sans effet. Initialisez les streams côté client, par exemple dans `useEffect` ou `entry.client.tsx`. Les itérables asynchrones, les readable streams, les `EventEmitter` Node et les sources fonction s'exécutent toujours sur le serveur.

## Nettoyage

`stream()` renvoie une fonction de teardown. Appelez-la pour détacher les listeners, annuler les readers et vider tout timer throttle/batch en attente. Il est sûr de l'appeler plusieurs fois.

```javascript
const stop = stream(source, store, options);
// ...
stop();
```

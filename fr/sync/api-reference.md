# Référence de l'API

> Toutes les options de jods/sync, et ce qu'il garantit

# Référence de l'API sync

C'est votre première fois ? Commencez par [Synchroniser un store](https://jods.run/fr/sync/framework-integration.md).

## `sync(socket, store, options?)` {#sync}

Envoie les changements de `store` par `socket`, et applique ceux qui arrivent. Retourne une fonction qui arrête les deux.

```js
import { store } from "jods";
import { sync } from "jods/sync";

const board = store({ tasks: [], title: "Acorns" });
const socket = new WebSocket("wss://example.com/board");

const stopSync = sync(socket, board);
```

`socket` est un `WebSocket`, un `BroadcastChannel` ou [tout objet capable d'envoyer et de recevoir du texte](#transports).

## Options {#options-reference}

**Ce qui est partagé**

| Option | Ce qu'elle fait |
| --- | --- |
| `protect` | `protect({ allowKeys, allowPaths, sensitiveKeys })` de `jods/sync/protect`. Sans lui, ces anciennes options lèvent une erreur |
| `filter` | `(changes) => boolean`. `false` abandonne tout le message pour de bon |
| `receiveOnly` | Avec `true`, n'envoie jamais |
| `prefix` | Un nom pour ce store, quand plusieurs partagent un socket. Les deux côtés doivent avoir le même. `"jods-sync"` par défaut |

**Vérifier et modifier les messages**

| Option | Ce qu'elle fait |
| --- | --- |
| `validateSchema` | Vérifie ce qui arrive, [voir plus bas](#validateschema) |
| `sanitize` | `(changes) => changes`, pour ce qui arrive |
| `mapToPatch`, `mapFromPatch` | `(changes) => changes`, pour ce qui part et ce qui arrive |
| `onDiffSend` | `(message) => void`, avant l'envoi d'un message |
| `onPatchReceive` | `(message) => message`, avant son application. Retournez `null` pour le bloquer, ou rien pour le laisser tel quel |
| `maxMessageSize` | Le plus grand message à envoyer, compté à 2 octets par caractère. Sans limite par défaut (1 Mo jusqu'à la 5.2.1). [Ce qui arrive à un message plus grand](#guarantees) |

**Temps et connexion**

| Option | Ce qu'elle fait |
| --- | --- |
| `throttleMs` | Rassemble les changements pendant cette durée, puis les envoie ensemble. 100 par défaut, 0 envoie tout de suite |
| `batchUpdates`, `batchTimeWindow` | Avec `true`, attend en plus cette durée. 300 ms par défaut |
| `onError` | `(error) => void` |
| `onConnectionStatusChange` | `(status) => void`, avec `"connecting"`, `"connected"`, `"disconnected"` ou `"error"` |
| `autoReconnect` | Appelle `socket.reconnect()` après une coupure, si le socket a cette méthode. Un `WebSocket` du navigateur ne l'a pas. `true` par défaut |
| `maxReconnectAttempts`, `reconnectDelay` | 5 essais par défaut, avec 1000 ms avant le premier et des attentes plus longues ensuite |

### Chemins {#security-options}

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

- `*` correspond à n'importe quelle clé : `"messages.*.text"` n'autorise donc que `text` dans chaque message.
- `allowPaths` s'ajoute à `allowKeys`. Un chemin sous une clé de `allowKeys` restreint cette clé : ici, seul `name` de `user` est partagé.
- **`sensitiveKeys` agit dans les deux sens.** Les valeurs bloquées ne sont pas envoyées, même dans un objet ajouté, remplacé ou supprimé. Les changements qui arrivent ne peuvent ni les écrire ni les supprimer.
- Un nom bloqué sans point, comme `"password"`, est bloqué à toute profondeur. Un chemin avec des points bloque ce chemin et tout ce qu'il contient.
- Un nombre dans un chemin bloqué, comme le `1` de `users.1.email`, bloque toutes les clés numériques à cet endroit. Dans `allowPaths`, un nombre sous le premier niveau n'autorise rien. Utilisez `*`.
- **Ne mettez pas de valeurs privées dans les éléments d'une liste.** Rangez-les dans un objet avec l'id comme clé. Quand l'autre côté retire un élément, ses valeurs bloquées partent aussi, et après une suppression au milieu d'une liste, une valeur bloquée peut se retrouver à côté d'un autre élément.
- `mapToPatch` et `onDiffSend` s'exécutent après cette vérification. N'y ajoutez pas de valeurs privées.
- N'utilisez pas `__old`, `__new`, `__added`, `__removed` ni `__circular` comme clés dans vos données.

Votre serveur doit quand même vérifier qui peut lire et modifier quoi.

### `validateSchema` {#validateschema}

Un schéma avec `parse()`, comme ceux de [Zod](https://jods.run/fr/zod-integration.md), vérifie l'état auquel les changements mèneraient :

```js
import { j } from "jods/zod";

sync(socket, board, {
  validateSchema: j.object({
    title: j.string(),
    tasks: j.array(j.object({ id: j.string(), text: j.string() })),
  }),
});
```

S'il lève une erreur, tout le message est abandonné et `onError` est appelé. Ce que le schéma retourne n'est pas utilisé : les valeurs par défaut et les transformations n'ont donc aucun effet. Les clés `computed()` sont exclues de la vérification.

Une fonction reçoit les changements eux-mêmes. Retournez `true` pour les accepter, ou `{ valid, message }` pour donner une raison :

```js
sync(socket, board, {
  validateSchema: changes => !("role" in changes),
});
```

### L'ordre des vérifications {#order}

Les changements qui arrivent passent par `mapFromPatch`, les règles de chemins et `filter`, `validateSchema`, `sanitize`, `onPatchReceive`, puis de nouveau par les règles de chemins. Une erreur dans l'un d'eux abandonne le message et appelle `onError`.

## Ce que sync garantit {#guarantees}

Une écriture de votre part arrive de l'autre côté si toutes ces conditions sont réunies :

- **Les deux côtés partent du même état.** Seuls les changements sont envoyés. À partir de la 6.0, un changement dans un objet que l'autre côté n'a pas y est ignoré. Pour remplir un côté qui part vide, envoyez-lui l'état complet dans `changes`, sans marqueurs, ou appelez-y `patch(store, state)` avant `sync()`. Après `sync()`, ce patch est envoyé à tous et remplace des objets entiers.
- **Un seul côté écrit chaque clé.** Si deux côtés modifient la même clé presque en même temps, ils peuvent finir avec des valeurs différentes. Cela vaut aussi pour les ajouts à une même liste : aucun élément ne devient un trou, mais l'ordre peut différer et un élément peut être perdu. Donnez à chaque côté sa propre clé, ou rangez les éléments par id dans un objet.
- **Personne ne supprime l'objet qui la contient.** Si un côté supprime un objet pendant qu'un autre y change quelque chose, la suppression l'emporte (à partir de la 6.0). Le changement ne ramène pas une partie de l'objet.
- **Les messages arrivent dans l'ordre.** C'est le cas de WebSocket, `BroadcastChannel` et `MessagePort`, mais pas d'appels `fetch` séparés.
- **Le socket reste ouvert, ou seul celui de l'émetteur se ferme.** Ce que vous écrivez pendant que votre socket est fermé est envoyé à sa réouverture. Les messages envoyés par les autres entre-temps ne sont pas répétés : rechargez l'état actuel après une déconnexion. Cela vaut pour un même objet socket qui se rouvre. Si vous créez un nouveau socket et rappelez `sync()`, ce qui a été écrit entre-temps n'est pas envoyé.
- **Elle n'est pas faite pendant l'application d'un changement distant.** Quand un abonné écrit dans le store en réponse à un changement distant, cette écriture n'envoie pas de message à elle seule, pour que les deux côtés ne se répondent pas sans fin. Elle peut partir avec une écriture suivante, ou jamais : ne comptez pas sur son arrivée de l'autre côté.
- **Le message ne dépasse pas `maxMessageSize`,** si vous en définissez un, et `filter` l'accepte. Sinon, il est abandonné. Si c'était un changement dans une liste, les changements suivants peuvent toucher une autre ligne de l'autre côté : rechargez alors l'état.
- **Votre serveur accepte des messages de cette taille.** Sinon, il ferme en général la connexion, et `onError` n'apprend rien du changement perdu. Augmentez la limite sur le serveur (`maxHttpBufferSize` dans Socket.io, 1 Mo par défaut), ou donnez cette valeur à `maxMessageSize` : seul ce message est alors abandonné, et `onError` est appelé. Un `RTCDataChannel` a aussi une limite, `connection.sctp.maxMessageSize`.
- **Une liste peut devenir un objet, et un objet une liste** (à partir de la 4.8). Si le côté qui écrit a une version plus ancienne, l'autre côté reçoit une valeur fausse.
- **`undefined` arrive comme en JSON** (à partir de la 4.6). Une clé mise à `undefined` n'existe pas de l'autre côté, et un élément de liste y vaut `null`. Si le côté qui écrit est en 4.5 ou avant, une nouvelle clé ou un nouvel élément mis à `undefined` arrive sous la forme `{}`.

**Des milliers de lignes ?** Une ligne ajoutée à une liste ou retirée envoie toutes les lignes qui la suivent. Gardez-les dans un objet dont la clé est l'id, et donnez à chaque ligne un numéro pour les trier. Seule cette ligne est alors envoyée.

## Messages {#syncmessage}

`send` reçoit ceci sous forme de texte JSON, et le `event.data` qui arrive doit avoir la même forme :

```ts
interface SyncMessage<T> {
  clientId: string; // un message avec votre propre id est ignoré
  changes: Changes<T>;
  prefix?: string;
  timestamp?: number;
}
```

`changes` ressemble à ce que retourne [`diff()`](https://jods.run/fr/api-reference.md#diff) : `{ count: { __old: 1, __new: 2 } }`. `{ __added: value }` est une clé ou un élément nouveau, et `{ __removed: value }` un élément supprimé.

**Une nouvelle valeur arrive entière,** dans `__new` ou `__added`, avec toutes ses clés. Si votre propre `filter` ou `mapToPatch` cherche une clé, regardez aussi à l'intérieur.

### `patch(target, changes)` {#patch}

Applique ces changements à un store ou à un objet, et le retourne. Un serveur peut s'en servir pour tenir sa propre copie :

```js
import { json, store } from "jods";
import { diff } from "jods/diff";
import { patch } from "jods/sync";

const local = store({ cards: [] });
const remote = store({ cards: [] });

const before = json(local);
local.cards.push("c1");
patch(remote, diff(before, json(local))); // remote.cards vaut ["c1"]
```

Il accepte aussi des valeurs simples, `{ count: 2 }`. Les clés `__proto__`, `constructor` et `prototype`, ainsi que les clés `computed()`, sont ignorées. À partir de la 6.0, un changement dans un objet ou un élément de liste qui n'est pas là l'est aussi. Une liste ou une autre valeur qui n'est pas un objet simple est ignorée, comme `null`.

## Autres transports {#transports}

`sync` a besoin d'un objet avec `send(text)`, et avec `addEventListener` ou `onmessage` :

```ts
interface SyncSocket {
  send: (text: string) => void;
  onmessage?: ((event: { data: string }) => void) | null;
  // type vaut "message", "open", "close" ou "error"
  addEventListener?: (type: string, listener: (event: any) => void) => void;
  removeEventListener?: (type: string, listener: (event: any) => void) => void;
  readyState?: number | string;
}
```

### Onglets {#broadcastchannel}

```js
import { syncWithBroadcastChannel } from "jods/sync";
import { protect } from "jods/sync/protect";

const stopSync = syncWithBroadcastChannel(board, "board", {
  protect: protect({ allowKeys: ["title"] }),
});
```

`syncWithBroadcastChannel()` ouvre le canal, et le ferme quand vous arrêtez. À partir de la 4.8, vous pouvez aussi utiliser votre propre canal : appelez `sync(channel, board)` et fermez-le vous-même.

### Workers et `MessagePort` {#workers}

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

Avec un `MessagePort`, appelez aussi `port.start()`.

### Server-Sent Events et `fetch` {#sse}

Pour les serveurs sans WebSockets. Les messages arrivent par `EventSource` et partent avec `fetch` :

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

Deux appels `fetch` peuvent arriver dans le mauvais ordre. Si c'est important, envoyez le suivant quand le précédent est terminé.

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

### Une iframe {#iframe}

Donnez à `postMessage` l'adresse de l'autre page, et vérifiez d'où viennent les messages :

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

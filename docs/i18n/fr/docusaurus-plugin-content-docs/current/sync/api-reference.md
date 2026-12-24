---
sidebar_position: 2
title: Référence de l'API
description: Référence complète de l'API sync de jods
---

# Référence de l'API sync

L'API `sync` permet la synchronisation bidirectionnelle de l'état entre des stores jods. Elle **ne se limite pas à WebSocket**. Tout objet ayant la forme de `SyncSocket` (`send` + `onmessage`, et éventuellement `addEventListener` / `removeEventListener`) fonctionne.

Cela inclut les WebSockets, un adaptateur léger pour `BroadcastChannel`, `MessagePort` / les workers, des ponts SSE en entrée plus `fetch` POST en sortie, et des transports personnalisés.

```javascript
import { store } from "jods";
import { sync } from "jods/sync";
```

## Utilisation de base

```javascript
import { store } from "jods";
import { sync } from "jods/sync";

// Créer un store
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

// Se connecter à un WebSocket
const socket = new WebSocket("wss://example.com");

// Commencer à synchroniser le store avec le socket
const stopSync = sync(socket, myStore);

// Plus tard, pour arrêter la synchronisation
stopSync();
```

## Signature de l'API

```typescript
function sync<T extends StoreState>(
  socket: SyncSocket,
  store: T,
  options?: SyncOptions<T>
): () => void;
```

### Paramètres

- **socket** (`SyncSocket`) : Un objet de type socket capable d'envoyer et de recevoir des messages
- **store** (`T`) : Un store jods créé avec la fonction `store`
- **options** (`SyncOptions<T>`) : Options de configuration facultatives
- **Retourne** : Une fonction qui arrête la synchronisation et retire tous les écouteurs

## Définitions de types

### SyncSocket

Tout objet qui fournit les méthodes suivantes :

```typescript
interface SyncSocket {
  // Envoyer un message sous forme de chaîne
  send: (msg: string) => void;

  // Gestionnaire onmessage facultatif
  onmessage?: ((event: any) => void) | null;

  // Méthodes addEventListener/removeEventListener facultatives
  addEventListener?: (
    type: "message",
    fn: (event: { data: string }) => void
  ) => void;

  removeEventListener?: (
    type: "message",
    fn: (event: { data: string }) => void
  ) => void;

  // Propriété readyState facultative (comme WebSocket)
  readyState?: number | string;
}
```

Cette interface est compatible avec :

- WebSocket
- BroadcastChannel via `syncWithBroadcastChannel` ou un adaptateur léger `send`/`postMessage`
- La messagerie Worker / `MessagePort`
- postMessage d'iframe (avec un adaptateur)
- Des ponts SSE en entrée + `fetch` POST en sortie pour les hôtes serverless
- Des mécanismes de transport personnalisés

Un `BroadcastChannel` natif du navigateur dispose de `postMessage`, et non de `send`. Utilisez `syncWithBroadcastChannel` depuis `jods/sync`, ou enveloppez le canal pour que `send` appelle `postMessage`.

### SyncOptions

```typescript
interface SyncOptions<T extends StoreState> {
  /**
   * Nombre de millisecondes à attendre avant d'envoyer les mises à jour (throttling)
   * @default 100
   */
  throttleMs?: number;

  /**
   * Préfixe du type de message, utile pour multiplexer plusieurs stores sur un seul socket
   * @default "jods-sync"
   */
  prefix?: string;

  /**
   * Fonction de filtre pour synchroniser sélectivement des parties du store
   * Retourner true pour autoriser les changements, false pour les bloquer
   */
  filter?: (changes: Changes<T>) => boolean;

  /**
   * Appelé lorsqu'un diff est envoyé au pair distant
   */
  onDiffSend?: (message: SyncMessage<T>) => void;

  /**
   * Appelé lorsqu'un patch est reçu du pair distant, avant son application
   * Retourner un message pour l'appliquer à la place, null pour bloquer le patch,
   * ou rien pour l'appliquer tel quel. Lever une erreur le bloque aussi
   */
  onPatchReceive?: (message: SyncMessage<T>) => SyncMessage<T> | null | void;

  /**
   * Gestionnaire d'erreurs pour les opérations de sync
   */
  onError?: (err: Error) => void;

  /**
   * Recevoir uniquement les mises à jour, sans jamais envoyer les changements locaux
   * @default false
   */
  receiveOnly?: boolean;

  /**
   * Tableau des clés de premier niveau autorisées à être synchronisées (pour la sécurité)
   * Si fourni, seules ces propriétés seront synchronisées
   */
  allowKeys?: Array<keyof T>;

  /**
   * Tableau des chemins de propriétés imbriquées autorisés à être synchronisés
   * Exemples : ["user.settings", "preferences.*"]
   */
  allowPaths?: string[];

  /**
   * Tableau des chemins de propriétés qui ne doivent jamais être synchronisés
   * Prend le pas sur allowKeys et allowPaths
   * Exemples : ["user.apiKey", "secrets"]
   */
  sensitiveKeys?: string[];

  /**
   * Taille maximale des messages en octets
   * @default 1048576 (1 Mo)
   */
  maxMessageSize?: number;

  /**
   * Valide les changements entrants avant leur application
   * Un schéma avec parse() (comme Zod) vérifie l'état obtenu
   * Une fonction reçoit les changements bruts et retourne true ou false
   */
  validateSchema?:
    | { parse: (state: any) => unknown }
    | ((changes: Changes<T>) => boolean | { valid: boolean; message?: string });
}
```

### SyncMessage

Le format de message utilisé par l'API sync :

```typescript
interface SyncMessage<T extends StoreState> {
  /** ID unique du client qui a envoyé le message */
  clientId: string;

  /** Changements à appliquer au store */
  changes: Changes<T>;

  /** Espace de noms/canal facultatif du message */
  prefix?: string;

  /** Horodatage facultatif pour le débogage */
  timestamp?: number;
}
```

## `patch(target, changes)`

`sync()` applique les mises à jour distantes avec `patch()`. Vous pouvez aussi appeler `patch()` vous-même. Cette fonction mute `target` sur place et le retourne.

`patch()` accepte des mises à jour imbriquées simples et les objets marqueurs produits par `diff()` :

- `{ __old, __new }` remplace une valeur, y compris `null`, `false`, `0`, `""`, les tableaux et les objets imbriqués
- `{ __added: value }` écrit une nouvelle clé d'objet ou un nouvel élément de tableau
- `{ __removed: value }` supprime une clé d'objet ou un élément de tableau
- Les diffs d'objets imbriqués et d'index de tableau parcourent la valeur actuelle. S'il n'y a ni objet ni liste à modifier, par exemple après une suppression, le diff imbriqué est ignoré. Une valeur simple sans marqueur est écrite en entier
- `{ removed: null }` supprime encore une clé pour les anciens appelants
- Les clés `__proto__`, `constructor` et `prototype` sont ignorées

```javascript
import { store, diff, json } from "jods";
import { patch } from "jods/sync";

const local = store({ cards: [] });
const remote = store({ cards: [] });

local.cards.push("c1");
patch(remote, diff(json({ cards: [] }), json(local)));
// remote.cards vaut ["c1"]
```

Les diffs de tableaux conservent un tableau dense. Les suppressions en fin de liste réduisent `length`. Les réordonnancements et les splices réécrivent les index concernés. Si la liste cible a changé entre-temps, un index au-delà de la fin ajoute à la fin, et une suppression referme son trou. Un emplacement mis à `undefined` reste vide.

## Référence des options

### Options de sécurité

#### `allowKeys`

Limite les propriétés de premier niveau qui peuvent être synchronisées :

```javascript
// Synchroniser uniquement ces propriétés
const stopSync = sync(socket, store, {
  allowKeys: ["messages", "users", "status"],
});
```

#### `allowPaths`

Contrôle les propriétés imbriquées qui peuvent être synchronisées :

```javascript
// Synchroniser uniquement ces chemins imbriqués
const stopSync = sync(socket, store, {
  allowPaths: [
    "user.profile", // Autoriser tout user.profile
    "settings.theme", // Autoriser uniquement settings.theme
    "messages.*", // Autoriser toutes les propriétés sous messages
  ],
});
```

`*` correspond à n'importe quelle clé, donc `"messages.*.text"` n'autorise que `text` sur chaque message. Les chemins s'ajoutent à `allowKeys`. Un chemin situé sous une clé de `allowKeys` restreint cette clé : avec `allowKeys: ["user"]` et `allowPaths: ["user.name"]`, seul `user.name` est synchronisé.

#### `sensitiveKeys`

Empêche la synchronisation de propriétés spécifiques :

```javascript
// Ne jamais synchroniser ces propriétés, même si elles sont sous allowKeys
const stopSync = sync(socket, store, {
  allowKeys: ["user", "settings"],
  sensitiveKeys: ["user.apiKey", "user.password", "settings.authToken"],
});
```

La règle s'applique dans les deux sens. Les valeurs bloquées ne sont pas envoyées, même à l'intérieur d'un parent ajouté, remplacé ou supprimé. Les changements entrants ne peuvent ni les définir ni les supprimer : si le pair distant remplace ou supprime `user`, le `user.password` local est conservé.

- Un chemin avec des points bloque ce chemin et tout ce qui se trouve en dessous. `*` correspond à n'importe quelle clé : `"users.*.email"`.
- Un nom sans point, comme `"password"`, est bloqué à toute profondeur.
- Un nombre dans un chemin bloqué, comme le `1` de `users.1.email`, bloque toutes les clés numériques à cet endroit, dans les listes et les objets. Les éléments d'une liste se déplacent, donc une position n'en désigne pas un seul. Dans `allowPaths`, un nombre sous le premier niveau n'autorise rien. Utilisez `*`.
- N'utilisez pas `__old`, `__new`, `__added`, `__removed` ou `__circular` comme clés dans vos données. Ils marquent les changements dans les messages.
- Un point commence toujours un nouveau niveau : une clé dont le nom contient un point ne peut donc pas être bloquée. Renommez la clé.
- Quand le pair distant supprime un élément entier d'une liste, les valeurs bloquées qu'il contient disparaissent aussi. Les changements de liste sont envoyés par index : une suppression distante au milieu d'une liste peut donc laisser une valeur bloquée à côté d'un autre élément. Gardez les valeurs privées dans un objet indexé par id plutôt que dans les éléments de la liste.
- `mapToPatch` et `onDiffSend` s'exécutent après cette vérification. N'y ajoutez pas de valeurs privées.

#### `validateSchema`

Valide les données entrantes par rapport à un schéma :

```javascript
import { z } from "zod";
// ou import { j } from "jods/zod";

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

Un schéma avec `parse()` vérifie l'état que les changements produiraient, sans les clés `computed()`. S'il lève une erreur, le message entier est rejeté et `onError` est appelé. Le résultat de `parse()` n'est pas utilisé : les valeurs par défaut et les transformations ne modifient pas le store. L'état est du JSON, donc un `Date` y est du texte : utilisez `z.coerce.date()`, pas `z.date()`.

Vous pouvez aussi passer une fonction. Elle reçoit les changements bruts, qui utilisent les marqueurs de `diff()` décrits plus haut (`{ __old, __new }`) : n'y appliquez donc pas un schéma d'état. Retournez `true` pour accepter. Toute autre valeur, ou une erreur, rejette le message :

```javascript
const stopSync = sync(socket, store, {
  validateSchema: (changes) => !("role" in changes),
});
```

### Options de performance

#### `throttleMs`

Contrôle la fréquence d'envoi des mises à jour :

```javascript
const stopSync = sync(socket, store, {
  throttleMs: 300, // Envoyer au plus une mise à jour toutes les 300 ms
});
```

#### `maxMessageSize`

Empêche la transmission de messages trop volumineux :

```javascript
const stopSync = sync(socket, store, {
  maxMessageSize: 100 * 1024, // 100 kB max
});
```

### Gestionnaires d'événements

#### `onDiffSend`

Appelé avant d'envoyer les changements au pair distant :

```javascript
const stopSync = sync(socket, store, {
  onDiffSend: (message) => {
    console.log("Sending changes:", message.changes);
    // Modifier le message si besoin
  },
});
```

#### `onPatchReceive`

Appelé à la réception des changements, avant de les appliquer :

```javascript
const stopSync = sync(socket, store, {
  onPatchReceive: (message) => {
    console.log("Received changes:", message.changes);

    // Les changements utilisent les marqueurs de diff(), ou des valeurs simples venant d'autres émetteurs
    const { count } = message.changes;
    if ((count?.__new ?? count) < 0) return null; // Bloquer le patch

    // Retourner un message pour l'appliquer à la place, ou rien pour l'appliquer tel quel
  },
});
```

Les changements entrants passent par ces étapes dans l'ordre : `mapFromPatch`, règles de chemins et `filter`, `validateSchema`, `sanitize`, `onPatchReceive`, puis de nouveau les règles de chemins. Une erreur dans l'une d'elles rejette le message et appelle `onError`. Elles doivent répondre tout de suite. Un `onPatchReceive` `async` ne peut ni bloquer ni remplacer un patch, car il retourne une promesse que jods n'attend pas.

#### `onError`

Appelé lorsque la synchronisation rencontre une erreur :

```javascript
const stopSync = sync(socket, store, {
  onError: (error) => {
    console.error("Sync error:", error);
    store.status = "error";
  },
});
```

### Options spéciales

#### `prefix`

Multiplexe plusieurs stores sur le même socket :

```javascript
// Même socket, préfixes différents
const stopUserSync = sync(socket, userStore, {
  prefix: "users",
});

const stopMessageSync = sync(socket, messageStore, {
  prefix: "messages",
});
```

#### `receiveOnly`

Crée une synchronisation en lecture seule qui n'envoie jamais de changements :

```javascript
// Recevoir uniquement les mises à jour, jamais envoyer
const stopSync = sync(socket, store, {
  receiveOnly: true,
});
```

#### `filter`

Fournit une logique de filtrage personnalisée :

```javascript
const stopSync = sync(socket, store, {
  filter: (changes) => {
    // Synchroniser uniquement si certaines conditions sont remplies
    // Les changements d'une liste vont par index et n'ont pas de length
    if (Object.keys(changes.hugeArray ?? {}).length > 1000) {
      return false; // Ne pas synchroniser les changements énormes de cette liste
    }
    return true; // Synchroniser tout le reste
  },
});
```

`filter` accepte ou refuse le message entier. Tout ce que contient un message refusé est ignoré définitivement, pas gardé pour plus tard. Pour suspendre la synchronisation, appelez `stopSync()` et rechargez l'état à la reprise.

## Ce que sync garantit

Une écriture de votre part arrive de l'autre côté si toutes ces conditions sont réunies :

- **Les deux côtés partent du même état.** Seuls les changements sont envoyés. Un changement dans un objet que l'autre côté n'a pas y est ignoré. Pour remplir un côté qui part vide, envoyez-lui l'état complet dans `changes`, sans marqueurs, ou appelez-y `patch(store, state)` avant `sync()`. Après `sync()`, ce patch est envoyé à tous et remplace des objets entiers.
- **Un seul côté écrit chaque clé.** Si deux côtés modifient la même clé presque en même temps, ils peuvent finir avec des valeurs différentes. Cela vaut aussi pour les ajouts à une même liste : aucun élément ne devient un trou, mais l'ordre peut différer, et un élément peut être perdu ou apparaître deux fois. Donnez à chaque côté sa propre clé, ou rangez les éléments par id dans un objet.
- **Personne ne supprime l'objet qui la contient.** Si un côté supprime un objet pendant qu'un autre y change quelque chose, la suppression l'emporte. Le changement ne ramène pas une partie de l'objet.
- **Les messages arrivent dans l'ordre.** C'est le cas de WebSocket, `BroadcastChannel` et `MessagePort`, mais pas d'appels `fetch` séparés.
- **Le socket reste ouvert, ou seul celui de l'émetteur se ferme.** Ce que vous écrivez pendant que votre socket est fermé est envoyé à sa réouverture. Les messages envoyés par les autres entre-temps ne sont pas répétés : rechargez l'état actuel après une déconnexion. Cela vaut pour un même objet socket qui se rouvre. Si vous créez un nouveau socket et rappelez `sync()`, ce qui a été écrit entre-temps n'est pas envoyé.
- **Elle n'est pas faite pendant l'application d'un changement distant.** Quand un abonné écrit dans le store en réponse à un changement distant, cette écriture n'envoie pas de message à elle seule, pour que les deux côtés ne se répondent pas sans fin. Elle peut partir avec une écriture suivante, ou jamais : ne comptez pas sur son arrivée de l'autre côté.
- **Le message ne dépasse pas `maxMessageSize`** et `filter` l'accepte. Sinon, il est abandonné.
- **Une liste reste une liste.** Remplacer une liste par un objet, ou un objet par une liste, n'est pas transmis. Utilisez une clé différente pour chacun.

## Exemple : application de chat sécurisée

```javascript
import { store } from "jods";
import { sync } from "jods/sync";

// Créer le store du chat
const chatStore = store({
  messages: [],
  users: [],
  privateNotes: {}, // Ne doit pas être synchronisé
  authToken: "", // Ne doit pas être synchronisé
  status: "disconnected",
});

// Se connecter au serveur de chat
const socket = new WebSocket("wss://chat.example.com");

// Démarrer une sync sécurisée
const stopSync = sync(socket, chatStore, {
  // Synchroniser uniquement messages, users et status
  allowKeys: ["messages", "users", "status"],

  // Ne jamais synchroniser ces chemins sensibles
  sensitiveKeys: ["messages.*.privateFlag", "users.*.email"],

  // Limiter la fréquence des mises à jour
  throttleMs: 300,

  // Gérer les erreurs de connexion
  onError: (err) => {
    console.error("Sync error:", err);
    chatStore.status = "error";
  },

  // Filtrer les messages sortants
  onDiffSend: (message) => {
    // Journaliser les données sortantes
    console.log("Syncing:", Object.keys(message.changes));
  },

  // Valider les données entrantes
  onPatchReceive: (message) => {
    // Retirer les balises HTML de chaque texte entrant
    return JSON.parse(JSON.stringify(message), (key, value) =>
      typeof value === "string" ? value.replace(/<[^>]*>/g, "") : value
    );
  },
});

// Mettre à jour le store - les changements seront synchronisés
chatStore.status = "connected";
chatStore.messages.push({
  id: 1,
  text: "Hello!",
  timestamp: Date.now(),
});

// Ne sera pas synchronisé (absent de allowKeys)
chatStore.privateNotes = { todo: "Remember to buy milk" };
chatStore.authToken = "jwt-token-123";

// Nettoyer une fois terminé
stopSync();
socket.close();
```

## 🧪 Transports hors WebSocket

### 1. `BroadcastChannel` (d'onglet à onglet)

```javascript
import { store } from "jods";
import { syncWithBroadcastChannel } from "jods/sync";

const sharedStore = store({
  theme: "light",
  count: 0,
});

// Ouvre un BroadcastChannel, l'adapte à SyncSocket et synchronise
const stopSync = syncWithBroadcastChannel(sharedStore, "app-state", {
  allowKeys: ["theme", "count"],
});

sharedStore.count++;
// plus tard : stopSync();
```

Adaptateur manuel si vous possédez déjà le canal :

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

Préférez le chemin `onmessage` lorsque vous adaptez un worker ou un `MessagePort`. `sync` assigne `socket.onmessage` lorsque `addEventListener` est absent :

```javascript
import { store } from "jods";
import { sync } from "jods/sync";

const workerStore = store({ jobs: [], status: "idle" });
const worker = new Worker("/workers/sync-worker.js");

const portSocket = {
  send: (msg) => worker.postMessage(msg),
  onmessage: null,
};

// Transmettre les messages du worker au hook onmessage de SyncSocket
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

Le même schéma fonctionne avec un `MessagePort` issu de `MessageChannel` ou un port SharedWorker. `sync` attend des charges utiles sous forme de chaînes dans `event.data` (messages sync en JSON).

### 3. SSE en entrée + `fetch` POST en sortie (adapté au serverless)

De nombreux hôtes exposent les Server-Sent Events en entrée et le HTTP simple en sortie. Reliez-les dans un seul `SyncSocket` :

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
      // POST sans attendre la réponse ; sync a déjà sérialisé le SyncMessage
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

## Adaptateurs de transport

### Adaptateur Socket.io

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

// Utilisation
import io from "socket.io-client";
const socket = io("https://example.com");
const adapter = createSocketIOAdapter(socket);
const stopSync = sync(adapter, store);
```

### Adaptateur postMessage pour iframe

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

// Utilisation
const iframe = document.getElementById("my-iframe");
const adapter = createIframeAdapter(iframe);
const stopSync = sync(adapter, store);
```

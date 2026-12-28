---
sidebar_position: 1
title: Synchroniser un store
description: Gardez un store identique dans plusieurs navigateurs, onglets ou appareils
---

# Synchroniser un store

`jods/sync` envoie les changements d'un store par un socket et applique ceux qui arrivent. Il envoie seulement ce qui a changé.

```js
import { store } from "jods";
import { sync } from "jods/sync";

const board = store({ tasks: [], title: "Acorns" });
const socket = new WebSocket("wss://example.com/board");

const stop = sync(socket, board);
```

L'autre côté peut être un autre navigateur avec le même code, et un serveur qui transmet chaque message aux autres.

## Entre onglets

Aucun serveur n'est nécessaire :

```js
import { syncWithBroadcastChannel } from "jods/sync";

const stop = syncWithBroadcastChannel(board, "board");
```

## Dans React ou Preact

Connectez-vous dans un effet, et arrêtez quand le composant disparaît :

```jsx
import { useEffect } from "react"; // or "preact/hooks"
import { useJods } from "jods/react"; // or "jods/preact"
import { sync } from "jods/sync";
import { board } from "./board";

export function Board() {
  const { tasks } = useJods(board);

  useEffect(() => {
    const socket = new WebSocket("wss://example.com/board");
    const stop = sync(socket, board);
    return () => {
      stop();
      socket.close();
    };
  }, []);

  return <ul>{tasks.map(task => <li key={task.id}>{task.text}</li>)}</ul>;
}
```

Dans Remix et React Router, le code est le même. Les effets s'exécutent seulement dans le navigateur, donc le serveur n'ouvre jamais de socket.

## Dans un Web Component

```js
class TaskBoard extends JodsElement {
  onconnect() {
    const socket = new WebSocket("wss://example.com/board");
    const stop = sync(socket, board);
    // Le signal prend fin quand l'élément quitte la page
    this.signal.addEventListener("abort", () => {
      stop();
      socket.close();
    });
  }
  render() {
    return html`<ul>
      ${board.tasks.map(task => html`<li key=${task.id}>${task.text}</li>`)}
    </ul>`;
  }
}
TaskBoard.define("task-board");
```

## Choisissez ce qui peut être partagé

Indiquez les clés qui peuvent être envoyées et reçues. Le reste demeure local :

```js
import { protect } from "jods/sync/protect";

sync(socket, board, {
  protect: protect({ allowKeys: ["tasks", "title"] }),
});
```

`allowPaths` fait de même pour les valeurs imbriquées. Vérifiez les données reçues avec `validateSchema`. Votre serveur doit aussi vérifier qui peut lire et modifier quoi, car n'importe qui peut lui envoyer un message.

## Affichez la connexion

Gardez l'état de la connexion dans son propre store, pour qu'il ne soit pas synchronisé aussi :

```js
const connection = store({ status: "disconnected" });

sync(socket, board, {
  onConnectionStatusChange: status => {
    connection.status = status;
  },
  onError: error => console.error(error),
});
```

## Quand la connexion tombe

Les changements faits pendant que le socket est fermé sont envoyés dès qu'il s'ouvre de nouveau. Un `WebSocket` de navigateur ne se rouvre pas seul. Utilisez un socket qui le fait, comme le paquet `reconnecting-websocket`, et passez-le à `sync` de la même façon.

## Quand deux personnes changent la même valeur

jods ne fusionne pas les textes et ne règle pas les conflits. Le dernier changement arrivé l'emporte, et deux personnes qui écrivent au même moment peuvent finir chacune avec la valeur de l'autre. Si c'est important pour le même champ ou texte, ou pour des modifications hors ligne qui doivent fusionner, utilisez [Yjs avec Jods](../guides/yjs-crdt.md). Ou laissez un serveur garder l'état final et l'envoyer à tous.

## Autres transports

Tout ce qui peut envoyer du texte et recevoir des événements `message` convient. Par exemple, un shared worker :

```js
const port = worker.port; // from new SharedWorker("board.js")
port.start();

sync(
  {
    send: message => port.postMessage(message),
    addEventListener: (type, fn) => port.addEventListener(type, fn),
    removeEventListener: (type, fn) => port.removeEventListener(type, fn),
  },
  board
);
```

Voir la [Référence de l'API de sync](./api-reference.md) pour toutes les options. Pour envoyer moins souvent, réglez `throttleMs` ; il vaut 100 par défaut.

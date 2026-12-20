---
sidebar_position: 3
title: Intégration frameworks
description: Utiliser l'API sync avec React, Preact et Remix
---

# Intégration frameworks

Ce guide montre comment utiliser l'API `sync` de jods avec les frameworks React, Preact et Remix.

## Intégration React

Les applications React peuvent tirer parti de l'API sync de jods pour créer des expériences collaboratives en temps réel et une synchronisation entre onglets.

### Configuration React de base

```jsx
import { useEffect, useState } from "react";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/react";

// Créer un store
const chatStore = store({
  messages: [],
  users: [],
  status: "disconnected",
});

function ChatApp() {
  const state = useJods(chatStore);
  const [syncActive, setSyncActive] = useState(false);

  // Configurer la connexion WebSocket et sync
  useEffect(() => {
    // Créer la connexion WebSocket
    const socket = new WebSocket("wss://chat-server.example.com");

    // Commencer à synchroniser lorsque le socket est connecté
    const stopSync = sync(socket, chatStore, {
      // Sync sécurisée en n'autorisant que des propriétés précises
      allowKeys: ["messages", "users", "status"],
      // Réduire le trafic réseau en limitant les mises à jour
      throttleMs: 300,
      // Gestion des erreurs
      onError: (err) => console.error("Sync error:", err),
    });

    setSyncActive(true);

    // Mettre à jour l'état de connexion selon l'état du socket
    socket.addEventListener("open", () => {
      chatStore.status = "connected";
    });

    socket.addEventListener("close", () => {
      chatStore.status = "disconnected";
    });

    // Nettoyer au démontage du composant
    return () => {
      stopSync();
      socket.close();
      setSyncActive(false);
    };
  }, []);

  return (
    <div>
      <div className={`status ${state.status}`}>
        {state.status === "connected" ? "Connecté" : "Déconnecté"}
        {syncActive && " (Sync actif)"}
      </div>

      <div className="messages">
        {state.messages.map((msg) => (
          <div key={msg.id} className="message">
            <strong>{msg.user} :</strong> {msg.text}
          </div>
        ))}
      </div>

      <button
        onClick={() => {
          chatStore.messages.push({
            id: Date.now(),
            user: "Local User",
            text: `Message à ${new Date().toLocaleTimeString()}`,
          });
        }}
      >
        Envoyer un message
      </button>
    </div>
  );
}
```

### Hook d'état de connexion

Pour une gestion réutilisable de l'état de connexion, vous pouvez créer un hook personnalisé :

```jsx
function useSyncConnection(store, socketUrl, options = {}) {
  const [status, setStatus] = useState("disconnected");

  useEffect(() => {
    const socket = new WebSocket(socketUrl);
    let stopSync = null;

    const handleOpen = () => {
      setStatus("connected");
      store.connectionStatus = "connected";

      // Démarrer sync une fois connecté
      stopSync = sync(socket, store, options);
    };

    const handleClose = () => {
      setStatus("disconnected");
      store.connectionStatus = "disconnected";
    };

    socket.addEventListener("open", handleOpen);
    socket.addEventListener("close", handleClose);

    // S'il est déjà ouvert, gérer immédiatement
    if (socket.readyState === WebSocket.OPEN) {
      handleOpen();
    }

    return () => {
      if (stopSync) stopSync();
      socket.removeEventListener("open", handleOpen);
      socket.removeEventListener("close", handleClose);
      socket.close();
    };
  }, [store, socketUrl, options]);

  return status;
}
```

## Intégration Preact

L'intégration Preact est très proche de React, avec de légères différences dans les imports et l'usage des hooks.

```jsx
import { useEffect, useState } from "preact/hooks";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/preact";

// Créer un store
const todoStore = store({
  todos: [],
  filter: "all",
  syncStatus: "inactive",
});

function TodoApp() {
  const state = useJods(todoStore);

  // Configurer sync avec BroadcastChannel pour la sync entre onglets
  useEffect(() => {
    // Créer un canal avec un nom unique pour cette application
    const channel = new BroadcastChannel("todo-app-sync");

    // Commencer à synchroniser entre les onglets
    const stopSync = sync(channel, todoStore, {
      throttleMs: 100,
      onError: (err) => {
        console.error("Sync error:", err);
        todoStore.syncStatus = "error";
      },
    });

    todoStore.syncStatus = "active";

    return () => {
      stopSync();
      channel.close();
      todoStore.syncStatus = "inactive";
    };
  }, []);

  return (
    <div>
      <div class="sync-status">
        État de sync : {state.syncStatus}
        {state.syncStatus === "active" && (
          <span> (Les changements se synchronisent entre les onglets du navigateur)</span>
        )}
      </div>

      <ul>
        {state.todos
          .filter((todo) => {
            if (state.filter === "completed") return todo.completed;
            if (state.filter === "active") return !todo.completed;
            return true; // filtre 'all'
          })
          .map((todo) => (
            <li key={todo.id}>
              <input
                type="checkbox"
                checked={todo.completed}
                onChange={() => {
                  todo.completed = !todo.completed;
                }}
              />
              <span
                style={{
                  textDecoration: todo.completed ? "line-through" : "none",
                }}
              >
                {todo.text}
              </span>
            </li>
          ))}
      </ul>

      <div class="filters">
        <button onClick={() => (todoStore.filter = "all")}>Toutes</button>
        <button onClick={() => (todoStore.filter = "active")}>Actives</button>
        <button onClick={() => (todoStore.filter = "completed")}>
          Terminées
        </button>
      </div>
    </div>
  );
}
```

## Intégration Remix

Remix a des considérations particulières pour le rendu côté serveur (SSR) et l'hydratation client. L'API sync ne doit s'activer qu'une fois l'hydratation terminée.

### Configurer sync dans Remix

```jsx
import { useEffect, useState } from "react";
import { json } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import { defineStore } from "jods/remix";
import { useJodsStore } from "jods/remix";
import { sync } from "jods/sync";

// Définir un store jods pour Remix
export const chatStore = defineStore({
  name: "chat",
  schema: z.object({
    messages: z.array(
      z.object({
        id: z.string(),
        text: z.string(),
        user: z.string(),
        timestamp: z.number(),
      })
    ),
    users: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        status: z.enum(["online", "offline"]),
      })
    ),
    syncStatus: z.enum(["connected", "disconnected", "error"]).optional(),
  }),
  // Charger les données initiales depuis le serveur
  loader: async () => {
    return {
      messages: await loadMessagesFromDb(),
      users: await loadUsersFromDb(),
    };
  },
  // Gérer les soumissions de formulaires
  handlers: {
    async addMessage({ current, form }) {
      const text = form.get("message");
      if (!text || typeof text !== "string") {
        return current;
      }

      const newMessage = {
        id: crypto.randomUUID(),
        text,
        user: "Current User",
        timestamp: Date.now(),
      };

      return {
        ...current,
        messages: [...current.messages, newMessage],
      };
    },
  },
});

export async function loader() {
  return json(await chatStore.loader());
}

export async function action({ request }) {
  const form = await request.formData();
  return json(await chatStore.actions.addMessage({ form }));
}

export default function ChatRoute() {
  const initialData = useLoaderData();
  const state = useJodsStore(chatStore);
  const [isHydrated, setIsHydrated] = useState(false);
  const [syncActive, setSyncActive] = useState(false);

  // Détecter l'hydratation côté client
  useEffect(() => {
    setIsHydrated(true);
  }, []);

  // Configurer sync UNIQUEMENT APRÈS la fin de l'hydratation
  useEffect(() => {
    if (!isHydrated) return;

    const socket = new WebSocket("wss://chat-server.example.com");

    const stopSync = sync(socket, chatStore, {
      // Ne pas synchroniser la propriété syncStatus vers le serveur
      allowKeys: ["messages", "users"],
      throttleMs: 300,
      onError: (err) => {
        console.error("Sync error:", err);
        chatStore.syncStatus = "error";
      },
    });

    socket.addEventListener("open", () => {
      chatStore.syncStatus = "connected";
      setSyncActive(true);
    });

    socket.addEventListener("close", () => {
      chatStore.syncStatus = "disconnected";
      setSyncActive(false);
    });

    return () => {
      stopSync();
      socket.close();
    };
  }, [isHydrated]);

  return (
    <div>
      <div className="hydration-status">
        {isHydrated ? "Client hydraté" : "Rendu serveur"}
      </div>

      <div className="sync-status">
        {syncActive ? "Sync temps réel actif" : "Sync inactif"}
        {state.syncStatus && ` (${state.syncStatus})`}
      </div>

      <div className="messages">
        {state.messages.map((msg) => (
          <div key={msg.id} className="message">
            <strong>{msg.user} :</strong> {msg.text}
            <span className="timestamp">
              {new Date(msg.timestamp).toLocaleTimeString()}
            </span>
          </div>
        ))}
      </div>

      <form method="post">
        <input name="message" placeholder="Saisissez un message..." />
        <button type="submit">Envoyer</button>
      </form>
    </div>
  );
}
```

### Intégration Remix avec plusieurs stores synchronisés

Pour des applications Remix plus complexes, vous pouvez avoir besoin de synchroniser plusieurs stores avec des sockets ou des canaux différents :

```jsx
// Dans votre composant de route
export default function Dashboard() {
  const [isHydrated, setIsHydrated] = useState(false);

  // Détecter l'hydratation client
  useEffect(() => {
    setIsHydrated(true);
  }, []);

  return (
    <div>
      <h1>Tableau de bord</h1>

      {/* Chaque composant gère sa propre sync */}
      <UserList isHydrated={isHydrated} />
      <ChatPanel isHydrated={isHydrated} />
      <NotificationCenter isHydrated={isHydrated} />
    </div>
  );
}

// Composant de liste d'utilisateurs avec sync
function UserList({ isHydrated }) {
  const state = useJodsStore(userStore);

  // Configurer sync seulement après l'hydratation
  useEffect(() => {
    if (!isHydrated) return;

    const socket = new WebSocket('wss://users-api.example.com');
    const stopSync = sync(socket, userStore, {
      allowKeys: ['users', 'filter'],
      prefix: 'users', // Utiliser prefix pour multiplexer
    });

    return () => {
      stopSync();
      socket.close();
    };
  }, [isHydrated]);

  return (/* JSX du composant */);
}
```

## Bonnes pratiques

### Considérations de sécurité

1. **Utilisez toujours l'option `allowKeys`** pour limiter les propriétés qui peuvent être synchronisées :

```jsx
const stopSync = sync(socket, store, {
  allowKeys: ["publicData", "sharedSettings"],
  // Ne pas synchroniser celles-ci même si elles sont imbriquées sous allowKeys
  sensitiveKeys: ["publicData.apiKeys", "sharedSettings.tokens"],
});
```

2. **Ne synchronisez jamais de données sensibles** comme les jetons d'authentification, les mots de passe ou les informations personnelles.

3. **Validez les données entrantes** avant d'appliquer les changements :

```jsx
const stopSync = sync(socket, store, {
  onPatchReceive: (patch) => {
    // Valider le patch avant de l'appliquer
    try {
      MySchema.parse(patch.changes);
      return patch; // Valide, poursuivre la sync
    } catch (error) {
      console.error("Invalid incoming data:", error);
      return null; // Rejeter le patch
    }
  },
});
```

### Optimisation des performances

1. **Utilisez le throttling** pour réduire le trafic réseau :

```jsx
const stopSync = sync(socket, store, {
  throttleMs: 300, // N'envoyer les mises à jour qu'au plus toutes les 300 ms
});
```

2. **Synchronisez uniquement ce qui est nécessaire** pour minimiser la taille de la charge utile :

```jsx
// Pour un contrôle fin de ce qui est synchronisé
const stopSync = sync(socket, store, {
  filter: (changes) => {
    // Synchroniser uniquement les changements qui répondent à certains critères
    if (changes.hugeDataArray) {
      // Ne pas synchroniser tout le tableau, seulement un résumé
      changes.hugeDataSummary = summarizeData(changes.hugeDataArray);
      delete changes.hugeDataArray;
    }
    return changes;
  },
});
```

3. **Envisagez de synchroniser le statut séparément** des données pour des interfaces plus réactives :

```jsx
// Stores séparés pour les données et le statut
const dataStore = store({
  /* ... */
});
const statusStore = store({
  connected: false,
  lastSync: null,
});

// Dans le composant
useEffect(() => {
  const socket = new WebSocket("wss://example.com");

  socket.addEventListener("open", () => {
    statusStore.connected = true;
    statusStore.lastSync = Date.now();
  });

  const stopSync = sync(socket, dataStore, {
    onDiffSend: () => {
      statusStore.lastSync = Date.now();
    },
    onPatchReceive: () => {
      statusStore.lastSync = Date.now();
    },
  });

  return () => {
    stopSync();
    socket.close();
  };
}, []);
```

### Gestion des erreurs et reconnexion

Pour une gestion d'erreurs robuste et une reconnexion automatique :

```jsx
function ChatApp() {
  const state = useJods(chatStore);
  const [socket, setSocket] = useState(null);
  const [stopSyncFn, setStopSyncFn] = useState(null);

  // Se connecter et configurer sync
  const connectAndSync = useCallback(() => {
    if (socket) {
      socket.close();
    }

    if (stopSyncFn) {
      stopSyncFn();
    }

    const newSocket = new WebSocket('wss://chat-server.example.com');
    setSocket(newSocket);

    newSocket.addEventListener('open', () => {
      chatStore.status = 'connected';
      const stopSync = sync(newSocket, chatStore, {
        allowKeys: ['messages', 'users', 'status'],
        onError: (err) => {
          console.error('Sync error:', err);
          chatStore.status = 'error';
        }
      });
      setStopSyncFn(() => stopSync);
    });

    newSocket.addEventListener('close', () => {
      chatStore.status = 'disconnected';
      // Tenter une reconnexion après un délai
      setTimeout(connectAndSync, 3000);
    });

    newSocket.addEventListener('error', (err) => {
      console.error('Socket error:', err);
      chatStore.status = 'error';
      // Le socket se fermera automatiquement après l'erreur
    });
  }, [socket, stopSyncFn]);

  // Connexion initiale
  useEffect(() => {
    connectAndSync();

    return () => {
      if (stopSyncFn) stopSyncFn();
      if (socket) socket.close();
    };
  }, []);

  return (/* JSX du composant */);
}
```

## Adaptateurs de transport personnalisés

Vous pouvez créer des adaptateurs personnalisés pour différents mécanismes de transport :

```jsx
// Adaptateur Socket.io
function createSocketIOAdapter(socket) {
  return {
    send: (message) => {
      socket.emit("jods-sync", message);
    },
    // Configurer l'écouteur d'événements
    addEventListener: (type, listener) => {
      if (type === "message") {
        socket.on("jods-sync", (data) => {
          listener({ data: JSON.stringify(data) });
        });
      }
    },
    removeEventListener: (type, listener) => {
      if (type === "message") {
        socket.off("jods-sync");
      }
    },
  };
}

// Utilisation
const socket = io("https://example.com");
const socketAdapter = createSocketIOAdapter(socket);
const stopSync = sync(socketAdapter, store);
```

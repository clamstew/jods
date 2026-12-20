---
sidebar_position: 3
title: Integración con frameworks
description: Uso de la API de sync con React, Preact y Remix
---

# Integración con frameworks

Esta guía muestra cómo usar la API `sync` de jods con los frameworks React, Preact y Remix.

## Integración con React

Las aplicaciones React pueden aprovechar la API de sync de jods para crear experiencias colaborativas en tiempo real y sincronización entre pestañas.

### Configuración básica de React

```jsx
import { useEffect, useState } from "react";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/react";

// Crear un store
const chatStore = store({
  messages: [],
  users: [],
  status: "disconnected",
});

function ChatApp() {
  const state = useJods(chatStore);
  const [syncActive, setSyncActive] = useState(false);

  // Configurar la conexión WebSocket y sync
  useEffect(() => {
    // Crear la conexión WebSocket
    const socket = new WebSocket("wss://chat-server.example.com");

    // Empezar a sincronizar cuando el socket esté conectado
    const stopSync = sync(socket, chatStore, {
      // Sync segura al permitir solo propiedades concretas
      allowKeys: ["messages", "users", "status"],
      // Reducir el tráfico de red limitando las actualizaciones
      throttleMs: 300,
      // Manejo de errores
      onError: (err) => console.error("Sync error:", err),
    });

    setSyncActive(true);

    // Actualizar el estado de conexión según el estado del socket
    socket.addEventListener("open", () => {
      chatStore.status = "connected";
    });

    socket.addEventListener("close", () => {
      chatStore.status = "disconnected";
    });

    // Limpiar al desmontar el componente
    return () => {
      stopSync();
      socket.close();
      setSyncActive(false);
    };
  }, []);

  return (
    <div>
      <div className={`status ${state.status}`}>
        {state.status === "connected" ? "Conectado" : "Desconectado"}
        {syncActive && " (Sync activo)"}
      </div>

      <div className="messages">
        {state.messages.map((msg) => (
          <div key={msg.id} className="message">
            <strong>{msg.user}:</strong> {msg.text}
          </div>
        ))}
      </div>

      <button
        onClick={() => {
          chatStore.messages.push({
            id: Date.now(),
            user: "Local User",
            text: `Mensaje a las ${new Date().toLocaleTimeString()}`,
          });
        }}
      >
        Enviar mensaje
      </button>
    </div>
  );
}
```

### Hook de estado de conexión

Para gestionar de forma reutilizable el estado de la conexión, puedes crear un hook personalizado:

```jsx
function useSyncConnection(store, socketUrl, options = {}) {
  const [status, setStatus] = useState("disconnected");

  useEffect(() => {
    const socket = new WebSocket(socketUrl);
    let stopSync = null;

    const handleOpen = () => {
      setStatus("connected");
      store.connectionStatus = "connected";

      // Empezar sync cuando esté conectado
      stopSync = sync(socket, store, options);
    };

    const handleClose = () => {
      setStatus("disconnected");
      store.connectionStatus = "disconnected";
    };

    socket.addEventListener("open", handleOpen);
    socket.addEventListener("close", handleClose);

    // Si ya está abierto, manejarlo de inmediato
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

## Integración con Preact

La integración con Preact es muy similar a React, con diferencias menores en las importaciones y el uso de hooks.

```jsx
import { useEffect, useState } from "preact/hooks";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/preact";

// Crear un store
const todoStore = store({
  todos: [],
  filter: "all",
  syncStatus: "inactive",
});

function TodoApp() {
  const state = useJods(todoStore);

  // Configurar sync con BroadcastChannel para sincronización entre pestañas
  useEffect(() => {
    // Crear un canal con un nombre único para esta app
    const channel = new BroadcastChannel("todo-app-sync");

    // Empezar a sincronizar entre pestañas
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
        Estado de sync: {state.syncStatus}
        {state.syncStatus === "active" && (
          <span> (Los cambios se sincronizan entre pestañas del navegador)</span>
        )}
      </div>

      <ul>
        {state.todos
          .filter((todo) => {
            if (state.filter === "completed") return todo.completed;
            if (state.filter === "active") return !todo.completed;
            return true; // filtro 'all'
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
        <button onClick={() => (todoStore.filter = "all")}>Todas</button>
        <button onClick={() => (todoStore.filter = "active")}>Activas</button>
        <button onClick={() => (todoStore.filter = "completed")}>
          Completadas
        </button>
      </div>
    </div>
  );
}
```

## Integración con Remix

Remix tiene consideraciones especiales por el renderizado en el servidor (SSR) y la hidratación del cliente. La API de sync solo debe activarse cuando la hidratación haya terminado.

### Configurar sync en Remix

```jsx
import { useEffect, useState } from "react";
import { json } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import { defineStore } from "jods/remix";
import { useJodsStore } from "jods/remix";
import { sync } from "jods/sync";

// Definir un store de jods para Remix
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
  // Cargar datos iniciales desde el servidor
  loader: async () => {
    return {
      messages: await loadMessagesFromDb(),
      users: await loadUsersFromDb(),
    };
  },
  // Manejar envíos de formularios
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

  // Detectar la hidratación en el cliente
  useEffect(() => {
    setIsHydrated(true);
  }, []);

  // Configurar sync SOLO DESPUÉS de que termine la hidratación
  useEffect(() => {
    if (!isHydrated) return;

    const socket = new WebSocket("wss://chat-server.example.com");

    const stopSync = sync(socket, chatStore, {
      // No sincronizar la propiedad syncStatus con el servidor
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
        {isHydrated ? "Cliente hidratado" : "Renderizado en el servidor"}
      </div>

      <div className="sync-status">
        {syncActive ? "Sync en tiempo real activo" : "Sync inactivo"}
        {state.syncStatus && ` (${state.syncStatus})`}
      </div>

      <div className="messages">
        {state.messages.map((msg) => (
          <div key={msg.id} className="message">
            <strong>{msg.user}:</strong> {msg.text}
            <span className="timestamp">
              {new Date(msg.timestamp).toLocaleTimeString()}
            </span>
          </div>
        ))}
      </div>

      <form method="post">
        <input name="message" placeholder="Escribe un mensaje..." />
        <button type="submit">Enviar</button>
      </form>
    </div>
  );
}
```

### Integración con Remix y varios stores sincronizados

Para aplicaciones Remix más complejas, puede que necesites sincronizar varios stores con distintos sockets o canales:

```jsx
// En tu componente de ruta
export default function Dashboard() {
  const [isHydrated, setIsHydrated] = useState(false);

  // Detectar la hidratación del cliente
  useEffect(() => {
    setIsHydrated(true);
  }, []);

  return (
    <div>
      <h1>Panel</h1>

      {/* Cada componente gestiona su propio sync */}
      <UserList isHydrated={isHydrated} />
      <ChatPanel isHydrated={isHydrated} />
      <NotificationCenter isHydrated={isHydrated} />
    </div>
  );
}

// Componente de lista de usuarios con sync
function UserList({ isHydrated }) {
  const state = useJodsStore(userStore);

  // Configurar sync solo después de la hidratación
  useEffect(() => {
    if (!isHydrated) return;

    const socket = new WebSocket('wss://users-api.example.com');
    const stopSync = sync(socket, userStore, {
      allowKeys: ['users', 'filter'],
      prefix: 'users', // Usar prefix para multiplexar
    });

    return () => {
      stopSync();
      socket.close();
    };
  }, [isHydrated]);

  return (/* JSX del componente */);
}
```

## Mejores prácticas

### Consideraciones de seguridad

1. **Usa siempre la opción `allowKeys`** para limitar qué propiedades se pueden sincronizar:

```jsx
const stopSync = sync(socket, store, {
  allowKeys: ["publicData", "sharedSettings"],
  // No sincronizar estas aunque estén anidadas bajo allowKeys
  sensitiveKeys: ["publicData.apiKeys", "sharedSettings.tokens"],
});
```

2. **Nunca sincronices datos sensibles** como tokens de autenticación, contraseñas o información personal.

3. **Valida los datos entrantes** antes de aplicar los cambios:

```jsx
const stopSync = sync(socket, store, {
  onPatchReceive: (patch) => {
    // Validar el patch antes de aplicarlo
    try {
      MySchema.parse(patch.changes);
      return patch; // Válido, continuar con sync
    } catch (error) {
      console.error("Invalid incoming data:", error);
      return null; // Rechazar el patch
    }
  },
});
```

### Optimización del rendimiento

1. **Usa throttling** para reducir el tráfico de red:

```jsx
const stopSync = sync(socket, store, {
  throttleMs: 300, // Enviar actualizaciones como máximo cada 300 ms
});
```

2. **Sincroniza solo lo necesario** para minimizar el tamaño de la carga útil:

```jsx
// Para un control detallado de lo que se sincroniza
const stopSync = sync(socket, store, {
  filter: (changes) => {
    // Sincronizar solo los cambios que cumplan ciertos criterios
    if (changes.hugeDataArray) {
      // No sincronizar el array completo, solo un resumen
      changes.hugeDataSummary = summarizeData(changes.hugeDataArray);
      delete changes.hugeDataArray;
    }
    return changes;
  },
});
```

3. **Considera sincronizar el estado por separado** de los datos para interfaces más receptivas:

```jsx
// Stores separados para datos y estado
const dataStore = store({
  /* ... */
});
const statusStore = store({
  connected: false,
  lastSync: null,
});

// En el componente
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

### Manejo de errores y reconexión

Para un manejo de errores robusto y reconexión automática:

```jsx
function ChatApp() {
  const state = useJods(chatStore);
  const [socket, setSocket] = useState(null);
  const [stopSyncFn, setStopSyncFn] = useState(null);

  // Conectar y configurar sync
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
      // Intentar reconectar tras un retraso
      setTimeout(connectAndSync, 3000);
    });

    newSocket.addEventListener('error', (err) => {
      console.error('Socket error:', err);
      chatStore.status = 'error';
      // El socket se cerrará automáticamente tras el error
    });
  }, [socket, stopSyncFn]);

  // Conexión inicial
  useEffect(() => {
    connectAndSync();

    return () => {
      if (stopSyncFn) stopSyncFn();
      if (socket) socket.close();
    };
  }, []);

  return (/* JSX del componente */);
}
```

## Adaptadores de transporte personalizados

Puedes crear adaptadores personalizados para distintos mecanismos de transporte:

```jsx
// Adaptador de Socket.io
function createSocketIOAdapter(socket) {
  return {
    send: (message) => {
      socket.emit("jods-sync", message);
    },
    // Configurar el listener de eventos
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

// Uso
const socket = io("https://example.com");
const socketAdapter = createSocketIOAdapter(socket);
const stopSync = sync(socketAdapter, store);
```

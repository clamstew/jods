# Integración con frameworks

> La API `sync` está diseñada para funcionar de forma fluida con todas las integraciones de frameworks de jods. Esta página muestra cómo integrar la API de sync con React, Preact y Remix.

## Integración con React

### Integración básica a nivel de componente

En una aplicación React, lo habitual es configurar la conexión de sync cuando el componente se monta y limpiarla cuando se desmonta:

```tsx
import React, { useEffect, useState } from "react";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/react";

// Crear tu store
const counterStore = store({
  count: 0,
  user: {
    name: "User",
    status: "online",
  },
});

function Counter() {
  const state = useJods(counterStore);
  const [syncActive, setSyncActive] = useState(false);
  const [socket, setSocket] = useState(null);

  // Configurar WebSocket y sync al montar
  useEffect(() => {
    // Crear la conexión WebSocket
    const ws = new WebSocket("wss://yourapidomain.com/counters");

    // Esperar a que se abra la conexión
    ws.addEventListener("open", () => {
      // Configurar sync y obtener la función de limpieza
      const stopSync = sync(ws, counterStore, {
        // Sincronizar solo count, no la información del usuario
        allowKeys: ["count"],
        // Limitar las actualizaciones para reducir el tráfico de red
        throttleMs: 300,
      });

      // Guardar el socket para más tarde y marcar sync como activo
      setSocket(ws);
      setSyncActive(true);

      // Devolver la función de limpieza para useEffect
      return () => {
        stopSync();
        ws.close();
        setSyncActive(false);
      };
    });

    // Manejar el cierre del socket
    ws.addEventListener("close", () => {
      setSyncActive(false);
    });

    // Limpiar al desmontar
    return () => {
      if (ws) ws.close();
    };
  }, []);

  return (
    <div>
      <div>{syncActive ? "Conectado" : "Desconectado"}</div>
      <h1>Count: {state.count}</h1>
      <button onClick={() => counterStore.count++}>Incrementar</button>
      <p>
        Usuario: {state.user.name} ({state.user.status})
      </p>
    </div>
  );
}
```

### Patrón de hook personalizado

Para reutilizar la funcionalidad de sync entre componentes, crea un hook personalizado:

```tsx
import { useEffect, useState } from "react";
import { Store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/react";

// Hook personalizado para sincronizar un store con un WebSocket
function useSyncedStore<T>(store: T & Store<T>, url: string, options = {}) {
  const storeValue = useJods(store);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let stopSync: (() => void) | null = null;
    const socket = new WebSocket(url);

    socket.addEventListener("open", () => {
      stopSync = sync(socket, store, {
        ...options,
        onError: (err) => {
          setError(err);
          if (options.onError) options.onError(err);
        },
      });
      setIsConnected(true);
    });

    socket.addEventListener("close", () => {
      setIsConnected(false);
    });

    socket.addEventListener("error", (event) => {
      setError(new Error("WebSocket error"));
      setIsConnected(false);
    });

    return () => {
      if (stopSync) stopSync();
      socket.close();
    };
  }, [store, url, options]);

  return { value: storeValue, isConnected, error };
}

// Uso en un componente
function ChatApp() {
  const chatStore = store({
    messages: [],
    activeUsers: [],
  });

  const { value, isConnected } = useSyncedStore(
    chatStore,
    "wss://example.com/chat",
    { allowKeys: ["messages", "activeUsers"] }
  );

  return (
    <div>
      <div className={isConnected ? "status-connected" : "status-disconnected"}>
        {isConnected ? "Conectado" : "Desconectado"}
      </div>

      <ul>
        {value.messages.map((msg, i) => (
          <li key={i}>{msg.text}</li>
        ))}
      </ul>

      <div>
        <h3>Usuarios activos ({value.activeUsers.length})</h3>
        <ul>
          {value.activeUsers.map((user) => (
            <li key={user.id}>{user.name}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
```

### Sincronización entre pestañas

Sincroniza el estado entre varias pestañas del mismo navegador con BroadcastChannel:

```tsx
import { useEffect } from "react";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/react";

// Crear un store con datos iniciales
const appStore = store({
  theme: "light",
  sidebarOpen: true,
  notifications: [],
});

function AppSettings() {
  const state = useJods(appStore);

  // Configurar sync entre pestañas al montar
  useEffect(() => {
    // Crear un canal con un nombre único para tu app
    const channel = new BroadcastChannel("app-state-sync");

    // Empezar a sincronizar
    const stopSync = sync(channel, appStore);

    // Limpiar al desmontar
    return () => {
      stopSync();
      channel.close();
    };
  }, []);

  return (
    <div>
      <h1>Ajustes</h1>
      <div>
        <label>
          Tema:
          <select
            value={state.theme}
            onChange={(e) => {
              appStore.theme = e.target.value;
            }}
          >
            <option value="light">Claro</option>
            <option value="dark">Oscuro</option>
            <option value="system">Sistema</option>
          </select>
        </label>
      </div>

      <button onClick={() => (appStore.sidebarOpen = !state.sidebarOpen)}>
        {state.sidebarOpen ? "Ocultar" : "Mostrar"} barra lateral
      </button>

      <div>
        <h3>Notificaciones ({state.notifications.length})</h3>
        <button
          onClick={() => {
            appStore.notifications.push({
              id: Date.now(),
              text: "Nueva notificación a las " + new Date().toLocaleTimeString(),
            });
          }}
        >
          Añadir notificación
        </button>
      </div>
    </div>
  );
}
```

## Integración con Preact

La integración con Preact sigue los mismos patrones que React, pero usa los hooks y componentes de Preact.

### Ejemplo básico de componente

```tsx
import { h } from "preact";
import { useEffect, useState } from "preact/hooks";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/preact";

// Crear el store
const taskStore = store({
  tasks: [],
  filter: "all",
});

function TaskList() {
  const state = useJods(taskStore);
  const [isConnected, setIsConnected] = useState(false);

  // Configurar sync al montar
  useEffect(() => {
    const socket = new WebSocket("wss://tasks-api.example.com");

    socket.addEventListener("open", () => {
      const stopSync = sync(socket, taskStore);
      setIsConnected(true);

      return () => {
        stopSync();
        setIsConnected(false);
      };
    });

    socket.addEventListener("close", () => {
      setIsConnected(false);
    });

    return () => {
      socket.close();
    };
  }, []);

  // Filtrar tareas según el filtro actual
  const filteredTasks = state.tasks.filter((task) => {
    if (state.filter === "all") return true;
    if (state.filter === "active") return !task.completed;
    if (state.filter === "completed") return task.completed;
    return true;
  });

  return (
    <div>
      <div class={isConnected ? "connected" : "disconnected"}>
        {isConnected ? "Conectado" : "Desconectado"}
      </div>

      <h1>Tareas</h1>

      <div class="filters">
        <button
          class={state.filter === "all" ? "active" : ""}
          onClick={() => (taskStore.filter = "all")}
        >
          Todas
        </button>
        <button
          class={state.filter === "active" ? "active" : ""}
          onClick={() => (taskStore.filter = "active")}
        >
          Activas
        </button>
        <button
          class={state.filter === "completed" ? "active" : ""}
          onClick={() => (taskStore.filter = "completed")}
        >
          Completadas
        </button>
      </div>

      <ul class="task-list">
        {filteredTasks.map((task) => (
          <li key={task.id} class={task.completed ? "completed" : ""}>
            <input
              type="checkbox"
              checked={task.completed}
              onChange={() => {
                const t = taskStore.tasks.find((t) => t.id === task.id);
                if (t) t.completed = !t.completed;
              }}
            />
            <span>{task.text}</span>
          </li>
        ))}
      </ul>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const input = e.currentTarget.elements.namedItem(
            "task"
          ) as HTMLInputElement;
          if (input?.value) {
            taskStore.tasks.push({
              id: Date.now().toString(),
              text: input.value,
              completed: false,
            });
            input.value = "";
          }
        }}
      >
        <input name="task" placeholder="Añadir una tarea" />
        <button type="submit">Añadir</button>
      </form>
    </div>
  );
}
```

### Hook personalizado para Preact

Similar al hook personalizado de React, pero usando los hooks de Preact:

```tsx
import { useEffect, useState } from "preact/hooks";
import { Store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/preact";

// Hook personalizado para sincronizar un store con un WebSocket en Preact
function useSyncedStore<T>(store: T & Store<T>, url: string, options = {}) {
  const storeValue = useJods(store);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let stopSync: (() => void) | null = null;
    const socket = new WebSocket(url);

    socket.addEventListener("open", () => {
      stopSync = sync(socket, store, {
        ...options,
        onError: (err) => {
          setError(err);
          if (options.onError) options.onError(err);
        },
      });
      setIsConnected(true);
    });

    socket.addEventListener("close", () => {
      setIsConnected(false);
    });

    socket.addEventListener("error", (event) => {
      setError(new Error("WebSocket error"));
      setIsConnected(false);
    });

    return () => {
      if (stopSync) stopSync();
      socket.close();
    };
  }, [store, url, options]);

  return { value: storeValue, isConnected, error };
}
```

## Integración con Remix

Remix requiere un tratamiento especial por su renderizado en el servidor (SSR) y el proceso de hidratación. La clave es activar sync solo cuando la hidratación haya terminado.

### Integración básica con Remix

```tsx
import { useEffect, useState } from "react";
import { json } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/remix";

// Loader del servidor
export async function loader() {
  // Obtener datos iniciales de la API/base de datos
  const todos = await fetchTodosFromDatabase();

  return json({ todos });
}

// Store del cliente - créalo fuera del componente
const todoStore = store({
  todos: [],
  filter: "all",
});

export default function TodoApp() {
  // Obtener datos iniciales del loader
  const initialData = useLoaderData();

  // Seguir el estado de hidratación
  const [isHydrated, setIsHydrated] = useState(false);

  // Seguir el estado de sync
  const [isConnected, setIsConnected] = useState(false);

  // Usar el store con el hook useJods de Remix
  const state = useJods(todoStore);

  // Inicializar el store con datos del servidor al montar
  useEffect(() => {
    // Hacer esto solo una vez en la carga inicial
    if (!isHydrated) {
      // Rellenar el store con datos del servidor
      todoStore.todos = initialData.todos;
      todoStore.filter = "all";

      // Marcar como hidratado
      setIsHydrated(true);
    }
  }, [initialData]);

  // Configurar sync SOLO DESPUÉS de que termine la hidratación
  useEffect(() => {
    // Omitir si aún no está hidratado
    if (!isHydrated) return;

    // Ahora es seguro configurar WebSocket y sync
    const socket = new WebSocket("wss://remix-todos-api.example.com");

    socket.addEventListener("open", () => {
      const stopSync = sync(socket, todoStore, {
        // Opciones de sync aquí
        throttleMs: 100,
      });

      setIsConnected(true);

      return () => {
        stopSync();
        socket.close();
        setIsConnected(false);
      };
    });

    socket.addEventListener("close", () => {
      setIsConnected(false);
    });

    return () => {
      socket.close();
    };
  }, [isHydrated]); // Ejecutar solo cuando cambie el estado de hidratación

  return (
    <div>
      <div className="status">
        {!isHydrated
          ? "Hidratando..."
          : isConnected
          ? "Conectado"
          : "Desconectado"}
      </div>

      <h1>Lista de tareas</h1>

      <ul>
        {state.todos.map((todo) => (
          <li key={todo.id}>
            <input
              type="checkbox"
              checked={todo.completed}
              onChange={() => {
                const t = todoStore.todos.find((t) => t.id === todo.id);
                if (t) t.completed = !t.completed;
              }}
            />
            <span>{todo.text}</span>
          </li>
        ))}
      </ul>

      {/* Formulario para añadir tareas */}
      <form
        method="post"
        onSubmit={(e) => {
          e.preventDefault();
          const formData = new FormData(e.currentTarget);
          const text = formData.get("text") as string;

          // Actualizar el store local
          todoStore.todos.push({
            id: Date.now().toString(),
            text,
            completed: false,
          });

          // Reiniciar el formulario
          e.currentTarget.reset();
        }}
      >
        <input name="text" placeholder="¿Qué hay que hacer?" />
        <button type="submit">Añadir tarea</button>
      </form>
    </div>
  );
}
```

### Integración con acciones de formulario de Remix

Para una integración más completa con las acciones de formulario de Remix:

```tsx
import { useEffect, useState } from "react";
import { json, redirect } from "@remix-run/node";
import { useLoaderData, useActionData, Form } from "@remix-run/react";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/remix";

// Loader del servidor
export async function loader() {
  // Obtener tareas de la base de datos
  const todos = await fetchTodosFromDatabase();

  return json({ todos });
}

// Manejador de acciones del servidor
export async function action({ request }) {
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "add-todo") {
    const text = formData.get("text");

    // Crear en la base de datos
    const newTodo = await createTodoInDatabase({
      text,
      completed: false,
    });

    return json({ success: true, todo: newTodo });
  }

  if (intent === "toggle-todo") {
    const id = formData.get("id");
    const completed = formData.get("completed") === "true";

    // Actualizar en la base de datos
    await updateTodoInDatabase(id, { completed: !completed });

    return json({ success: true });
  }

  return json({ success: false, error: "Unknown intent" });
}

// Store del cliente
const todoStore = store({
  todos: [],
  filter: "all",
});

export default function TodoApp() {
  const loaderData = useLoaderData();
  const actionData = useActionData();

  const [isHydrated, setIsHydrated] = useState(false);
  const [isConnected, setIsConnected] = useState(false);

  // Usar el store con el hook useJods de Remix
  const state = useJods(todoStore);

  // Inicializar el store con datos del servidor al montar
  useEffect(() => {
    if (!isHydrated) {
      todoStore.todos = loaderData.todos;
      setIsHydrated(true);
    }
  }, [loaderData]);

  // Manejar actualizaciones de los datos de la acción
  useEffect(() => {
    if (actionData?.success && actionData?.todo) {
      // Comprobar si la tarea ya existe (para evitar duplicados de sync)
      const exists = todoStore.todos.some((t) => t.id === actionData.todo.id);

      if (!exists) {
        todoStore.todos.push(actionData.todo);
      }
    }
  }, [actionData]);

  // Configurar sync DESPUÉS de la hidratación
  useEffect(() => {
    if (!isHydrated) return;

    const socket = new WebSocket("wss://remix-todos-api.example.com");

    socket.addEventListener("open", () => {
      const stopSync = sync(socket, todoStore);
      setIsConnected(true);

      return () => {
        stopSync();
        socket.close();
        setIsConnected(false);
      };
    });

    socket.addEventListener("close", () => {
      setIsConnected(false);
    });

    return () => {
      socket.close();
    };
  }, [isHydrated]);

  return (
    <div>
      <div className="status">
        {!isHydrated
          ? "Hidratando..."
          : isConnected
          ? "Conectado"
          : "Desconectado"}
      </div>

      <h1>Lista de tareas</h1>

      <ul>
        {state.todos.map((todo) => (
          <li key={todo.id}>
            <Form method="post" className="inline-form">
              <input type="hidden" name="intent" value="toggle-todo" />
              <input type="hidden" name="id" value={todo.id} />
              <input
                type="hidden"
                name="completed"
                value={String(todo.completed)}
              />
              <button
                type="submit"
                className={todo.completed ? "completed" : ""}
                onClick={(e) => {
                  // Actualización optimista de la UI
                  e.preventDefault();

                  // Actualizar el estado local de inmediato
                  const t = todoStore.todos.find((t) => t.id === todo.id);
                  if (t) t.completed = !t.completed;

                  // Luego enviar el formulario de forma programática
                  e.currentTarget.form.submit();
                }}
              >
                {todo.completed ? "✓" : "○"}
              </button>
            </Form>
            <span>{todo.text}</span>
          </li>
        ))}
      </ul>

      <Form method="post" className="add-form">
        <input type="hidden" name="intent" value="add-todo" />
        <input name="text" placeholder="¿Qué hay que hacer?" required />
        <button type="submit">Añadir tarea</button>
      </Form>
    </div>
  );
}
```

## Mejores prácticas

### Gestión de la conexión

1. **Limpia siempre las conexiones** cuando los componentes se desmontan:

   ```jsx
   useEffect(() => {
     const socket = new WebSocket(url);
     const stopSync = sync(socket, store);

     return () => {
       stopSync(); // Primero detener la sincronización
       socket.close(); // Luego cerrar el socket
     };
   }, []);
   ```

2. **Maneja los errores de conexión y la reconexión**:
   ```jsx
   useEffect(() => {
     let socket = null;
     let stopSync = null;
     let reconnectTimer = null;

     const connect = () => {
       socket = new WebSocket(url);

       socket.addEventListener("open", () => {
         stopSync = sync(socket, store);
         setIsConnected(true);
       });

       socket.addEventListener("close", () => {
         setIsConnected(false);
         // Intentar reconectar a los 3 segundos
         reconnectTimer = setTimeout(connect, 3000);
       });

       socket.addEventListener("error", () => {
         socket.close();
       });
     };

     connect();

     return () => {
       if (stopSync) stopSync();
       if (socket) socket.close();
       if (reconnectTimer) clearTimeout(reconnectTimer);
     };
   }, [url]);
   ```

### Mejores prácticas de seguridad

1. **Sincroniza solo los datos necesarios** con la opción `allowKeys`:

   ```jsx
   const stopSync = sync(socket, userStore, {
     // Sincronizar solo estas propiedades
     allowKeys: ["preferences", "publicProfile"],
     // Nunca sincronizar propiedades sensibles
     sensitiveKeys: ["password", "authTokens", "personalData.ssn"],
   });
   ```

2. **Usa el modo `receiveOnly`** para fuentes no confiables:

   ```jsx
   // Para pantallas públicas que nunca deben devolver datos
   const stopSync = sync(publicSocket, displayStore, {
     receiveOnly: true,
   });
   ```

3. **Valida los datos entrantes**:
   ```jsx
   const stopSync = sync(socket, store, {
     validateSchema: (changes) => {
       // Usar Zod, Yup o validación personalizada
       try {
         mySchema.parse(changes);
         return true;
       } catch (error) {
         console.error("Invalid data received:", error);
         return false;
       }
     },
   });
   ```

### Optimización del rendimiento

1. **Ajusta el throttling** según las necesidades de tu aplicación:

   ```jsx
   // Para edición colaborativa en tiempo real, usa un throttle bajo
   const stopSync = sync(socket, documentStore, {
     throttleMs: 50, // Enviar actualizaciones con rapidez
   });

   // Para actualizaciones menos críticas, usa un throttle más alto
   const stopSync = sync(socket, analyticsStore, {
     throttleMs: 1000, // Enviar solo cada segundo
   });
   ```

2. **Filtra los cambios innecesarios**:
   ```jsx
   const stopSync = sync(socket, store, {
     filter: (changes) => {
       // Sincronizar solo si los cambios son significativos
       return Object.keys(changes).some(
         (key) =>
           key === "important" ||
           (changes[key] &&
             typeof changes[key] === "object" &&
             Object.keys(changes[key]).length > 0)
       );
     },
   });
   ```

### Recomendaciones específicas por framework

1. **Para React/Preact**: Crea hooks personalizados reutilizables para la funcionalidad de sync.

2. **Para Remix**:

   - Espera siempre a que termine la hidratación antes de activar sync
   - Coordina con los envíos de formularios para evitar actualizaciones duplicadas
   - Considera actualizaciones optimistas de la UI para una mejor experiencia

3. **Para todos los frameworks**:
   - Mantén la lógica del socket y de sync en componentes de nivel superior
   - Usa el estado de la conexión para dar información visual a los usuarios
   - Implementa un manejo de errores y una lógica de reconexión adecuados

## Consejos de depuración

Para ayudar a depurar problemas de sync, usa los callbacks `onDiffSend` y `onPatchReceive`:

```jsx
const stopSync = sync(socket, store, {
  onDiffSend: (message) => {
    console.log("Sending:", message);
  },
  onPatchReceive: (message) => {
    console.log("Received:", message);
  },
  onError: (error) => {
    console.error("Sync error:", error);
  },
});
```

Para una depuración más avanzada, activa el registro de depuración de jods:

```jsx
import { debug } from "jods";

// Activar el registro de depuración para las operaciones de sync
debug.configure({
  enabled: true,
  categories: ["sync"],
});
```

## Siguientes pasos

- Consulta la [referencia de la API de sync](https://jods.run/es/sync/api-reference.md) para ver todas las opciones disponibles
- Consulta la [referencia de la API de sync](https://jods.run/es/sync/api-reference.md) para las opciones de transporte y la configuración
- Prefiere canales autenticados y tokens con el mínimo privilegio al sincronizar con servidores remotos

# Ejemplos de integración con frameworks

> Esta página ofrece ejemplos prácticos y listos para usar de la API `sync` con distintos frameworks. Cada ejemplo muestra un caso de uso habitual que puedes adaptar a tus propias aplicaciones.

## Ejemplos de React

### Aplicación de chat en tiempo real

Este ejemplo muestra cómo construir una aplicación de chat sencilla en tiempo real con React y la API `sync`:

```tsx
import React, { useState, useEffect, useRef } from "react";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/react";

// Definir la estructura del store del chat
interface Message {
  id: string;
  user: string;
  text: string;
  timestamp: number;
}

interface User {
  id: string;
  name: string;
  status: "online" | "offline" | "typing";
}

interface ChatStore {
  messages: Message[];
  users: User[];
  currentUser: User;
}

// Crear el store
const chatStore = store<ChatStore>({
  messages: [],
  users: [],
  currentUser: {
    id: `user-${Math.random().toString(36).substr(2, 9)}`,
    name: "Guest",
    status: "online",
  },
});

// Componente de chat
function ChatApp() {
  const state = useJods(chatStore);
  const [connected, setConnected] = useState(false);
  const [inputText, setInputText] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Desplazarse automáticamente al final de los mensajes
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [state.messages.length]);

  // Configurar WebSocket y sync
  useEffect(() => {
    // Una app real usaría aquí la URL del servidor
    const socket = new WebSocket("wss://chat-server.example.com/ws");

    // Manejadores del estado de conexión
    socket.addEventListener("open", () => {
      setConnected(true);

      // Anunciar que nuestro usuario se ha unido
      socket.send(
        JSON.stringify({
          type: "user-joined",
          payload: chatStore.currentUser,
        })
      );
    });

    socket.addEventListener("close", () => {
      setConnected(false);
    });

    // Configurar sync cuando el socket esté listo
    let stopSync: (() => void) | null = null;

    socket.addEventListener("open", () => {
      stopSync = sync(socket, chatStore, {
        // Sincronizar solo estas propiedades por seguridad
        allowKeys: ["messages", "users"],
        // No sincronizar con demasiada frecuencia
        throttleMs: 300,
      });
    });

    // Limpiar
    return () => {
      if (stopSync) stopSync();

      // Avisar al servidor de que nos vamos
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(
          JSON.stringify({
            type: "user-left",
            payload: { id: chatStore.currentUser.id },
          })
        );
      }

      socket.close();
    };
  }, []);

  // Enviar un mensaje nuevo
  const sendMessage = (e: React.FormEvent) => {
    e.preventDefault();

    if (!inputText.trim()) return;

    // Añadir al store local
    chatStore.messages.push({
      id: `msg-${Date.now()}`,
      user: chatStore.currentUser.name,
      text: inputText,
      timestamp: Date.now(),
    });

    setInputText("");
  };

  // Establecer el estado de escritura
  const handleTyping = () => {
    chatStore.currentUser.status = "typing";

    // Restablecer el estado tras un retraso
    setTimeout(() => {
      if (chatStore.currentUser.status === "typing") {
        chatStore.currentUser.status = "online";
      }
    }, 2000);
  };

  return (
    <div className="chat-container">
      <div className="chat-header">
        <h2>Sala de chat</h2>
        <div className={`status ${connected ? "connected" : "disconnected"}`}>
          {connected ? "Conectado" : "Desconectado"}
        </div>
      </div>

      <div className="chat-main">
        <div className="message-list">
          {state.messages.map((msg) => (
            <div
              key={msg.id}
              className={`message ${
                msg.user === state.currentUser.name ? "own" : ""
              }`}
            >
              <div className="message-header">
                <strong>{msg.user}</strong>
                <span className="time">
                  {new Date(msg.timestamp).toLocaleTimeString()}
                </span>
              </div>
              <div className="message-body">{msg.text}</div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        <div className="users-list">
          <h3>Usuarios en línea ({state.users.length})</h3>
          <ul>
            {state.users.map((user) => (
              <li key={user.id}>
                {user.name}
                {user.status === "typing" && <span> (escribiendo...)</span>}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <form className="message-form" onSubmit={sendMessage}>
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={handleTyping}
          placeholder="Escribe un mensaje..."
          disabled={!connected}
        />
        <button type="submit" disabled={!connected}>
          Enviar
        </button>
      </form>
    </div>
  );
}
```

### Aplicación colaborativa de tareas con actualizaciones en tiempo real

Este ejemplo muestra una aplicación colaborativa de tareas en la que varios usuarios pueden trabajar en la misma lista:

```tsx
import React, { useEffect, useState } from "react";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/react";

// Definir los tipos de tarea
interface Todo {
  id: string;
  text: string;
  completed: boolean;
  assignee: string | null;
  createdBy: string;
  createdAt: number;
}

interface TodoStore {
  todos: Todo[];
  filter: "all" | "active" | "completed";
  users: string[];
}

// Crear el store
const todoStore = store<TodoStore>({
  todos: [],
  filter: "all",
  users: [],
});

// Generar un ID de usuario (en una app real vendría de la autenticación)
const userId = `user-${Math.random().toString(36).substr(2, 9)}`;

function TodoApp() {
  const state = useJods(todoStore);
  const [isConnected, setIsConnected] = useState(false);
  const [newTodoText, setNewTodoText] = useState("");

  // Configurar WebSocket y sync
  useEffect(() => {
    // Añadir al usuario actual
    if (!todoStore.users.includes(userId)) {
      todoStore.users.push(userId);
    }

    // Conectar al WebSocket
    const socket = new WebSocket("wss://todos-api.example.com/collab");

    socket.addEventListener("open", () => {
      setIsConnected(true);
    });

    socket.addEventListener("close", () => {
      setIsConnected(false);
    });

    // Empezar a sincronizar
    let stopSync: (() => void) | null = null;

    socket.addEventListener("open", () => {
      stopSync = sync(socket, todoStore);
    });

    // Limpiar
    return () => {
      // Quitar a este usuario
      todoStore.users = todoStore.users.filter((id) => id !== userId);

      if (stopSync) stopSync();
      socket.close();
    };
  }, []);

  // Obtener las tareas filtradas
  const filteredTodos = state.todos.filter((todo) => {
    if (state.filter === "active") return !todo.completed;
    if (state.filter === "completed") return todo.completed;
    return true;
  });

  // Añadir una tarea nueva
  const addTodo = (e: React.FormEvent) => {
    e.preventDefault();

    if (!newTodoText.trim()) return;

    todoStore.todos.push({
      id: `todo-${Date.now()}`,
      text: newTodoText,
      completed: false,
      assignee: null,
      createdBy: userId,
      createdAt: Date.now(),
    });

    setNewTodoText("");
  };

  // Alternar si la tarea está completada
  const toggleTodo = (id: string) => {
    const todo = todoStore.todos.find((t) => t.id === id);
    if (todo) {
      todo.completed = !todo.completed;
    }
  };

  // Asignarte la tarea
  const assignToMe = (id: string) => {
    const todo = todoStore.todos.find((t) => t.id === id);
    if (todo) {
      todo.assignee = todo.assignee === userId ? null : userId;
    }
  };

  return (
    <div className="todo-app">
      <header>
        <h1>Lista colaborativa de tareas</h1>
        <div className={`status ${isConnected ? "online" : "offline"}`}>
          {isConnected ? "En línea" : "Sin conexión"}
        </div>
        <div className="active-users">
          {state.users.length} usuario{state.users.length !== 1 ? "s" : ""} en línea
        </div>
      </header>

      <div className="filters">
        <button
          className={state.filter === "all" ? "active" : ""}
          onClick={() => {
            todoStore.filter = "all";
          }}
        >
          Todas
        </button>
        <button
          className={state.filter === "active" ? "active" : ""}
          onClick={() => {
            todoStore.filter = "active";
          }}
        >
          Activas
        </button>
        <button
          className={state.filter === "completed" ? "active" : ""}
          onClick={() => {
            todoStore.filter = "completed";
          }}
        >
          Completadas
        </button>
      </div>

      <form onSubmit={addTodo}>
        <input
          type="text"
          value={newTodoText}
          onChange={(e) => setNewTodoText(e.target.value)}
          placeholder="¿Qué hay que hacer?"
        />
        <button type="submit">Añadir</button>
      </form>

      <ul className="todo-list">
        {filteredTodos.map((todo) => (
          <li key={todo.id} className={todo.completed ? "completed" : ""}>
            <input
              type="checkbox"
              checked={todo.completed}
              onChange={() => toggleTodo(todo.id)}
            />
            <span className="todo-text">{todo.text}</span>
            <button
              className={`assign ${todo.assignee === userId ? "assigned" : ""}`}
              onClick={() => assignToMe(todo.id)}
            >
              {todo.assignee === userId ? "Asignada a mí" : "Asignármela"}
            </button>
            <span className="created-by">
              Creada por: {todo.createdBy === userId ? "tú" : todo.createdBy}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
```

## Ejemplos de Preact

### Sincronización entre pestañas con BroadcastChannel

Este ejemplo muestra cómo sincronizar datos entre distintas pestañas del navegador con Preact y BroadcastChannel:

```tsx
import { h } from "preact";
import { useState, useEffect } from "preact/hooks";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/preact";

// Definir la estructura del store
interface PreferencesStore {
  theme: "light" | "dark" | "system";
  fontSize: number;
  notifications: boolean;
  lastUpdated: number;
  updatedBy: string;
}

// Crear un store con valores iniciales
const preferencesStore = store<PreferencesStore>({
  theme: "system",
  fontSize: 16,
  notifications: true,
  lastUpdated: Date.now(),
  updatedBy: "default",
});

// Generar un ID único para esta pestaña
const tabId = `tab-${Math.random().toString(36).substr(2, 9)}`;

function PreferencesApp() {
  const state = useJods(preferencesStore);
  const [syncActive, setSyncActive] = useState(false);

  // Configurar sync entre pestañas con BroadcastChannel
  useEffect(() => {
    // Crear un canal de difusión
    const channel = new BroadcastChannel("app-preferences");

    // Empezar a sincronizar
    const stopSync = sync(channel, preferencesStore);
    setSyncActive(true);

    // Limpiar al desmontar
    return () => {
      stopSync();
      channel.close();
      setSyncActive(false);
    };
  }, []);

  // Actualizar una preferencia y marcar quién la actualizó
  const updatePreference = (key: keyof PreferencesStore, value: any) => {
    preferencesStore[key] = value;
    preferencesStore.lastUpdated = Date.now();
    preferencesStore.updatedBy = tabId;
  };

  return (
    <div class={`preferences-panel theme-${state.theme}`}>
      <header>
        <h1>Preferencias de usuario</h1>
        <div class="sync-status">
          {syncActive ? "Sincronizado entre pestañas" : "Sin sincronizar"}
        </div>
        {state.updatedBy !== tabId && (
          <div class="updated-notice">
            Actualizado por otra pestaña a las{" "}
            {new Date(state.lastUpdated).toLocaleTimeString()}
          </div>
        )}
      </header>

      <div class="preference-group">
        <h2>Apariencia</h2>

        <div class="preference-item">
          <label for="theme">Tema:</label>
          <select
            id="theme"
            value={state.theme}
            onChange={(e) => updatePreference("theme", e.target.value)}
          >
            <option value="light">Claro</option>
            <option value="dark">Oscuro</option>
            <option value="system">Sistema</option>
          </select>
        </div>

        <div class="preference-item">
          <label for="font-size">Tamaño de fuente: {state.fontSize}px</label>
          <input
            id="font-size"
            type="range"
            min="12"
            max="24"
            value={state.fontSize}
            onChange={(e) =>
              updatePreference("fontSize", parseInt(e.target.value))
            }
          />
        </div>
      </div>

      <div class="preference-group">
        <h2>Notificaciones</h2>

        <div class="preference-item">
          <label for="notifications">Activar notificaciones:</label>
          <input
            id="notifications"
            type="checkbox"
            checked={state.notifications}
            onChange={(e) =>
              updatePreference("notifications", e.target.checked)
            }
          />
        </div>
      </div>

      <div class="preview-panel">
        <h3>Vista previa</h3>
        <p style={{ fontSize: `${state.fontSize}px` }}>
          Este texto se mostrará a {state.fontSize}px con el tema{" "}
          {state.theme}. Las notificaciones están{" "}
          {state.notifications ? "activadas" : "desactivadas"}.
        </p>
      </div>
    </div>
  );
}
```

### Tablero Kanban en tiempo real

Este ejemplo muestra un tablero Kanban en tiempo real con Preact y la API de sync:

```tsx
import { h } from "preact";
import { useState, useEffect } from "preact/hooks";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/preact";

// Definir tipos
interface Task {
  id: string;
  title: string;
  description: string;
  status: "todo" | "doing" | "done";
  assignee?: string;
  createdAt: number;
}

interface KanbanStore {
  tasks: Task[];
  users: string[];
}

// Crear el store
const kanbanStore = store<KanbanStore>({
  tasks: [],
  users: [],
});

// ID del usuario actual (en una app real, de la autenticación)
const userId = `user-${Math.random().toString(36).substr(2, 9)}`;
const userName = `User ${userId.slice(-4)}`;

function KanbanBoard() {
  const state = useJods(kanbanStore);
  const [isConnected, setIsConnected] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");

  // Conectar al WebSocket y configurar sync
  useEffect(() => {
    // Añadir al usuario actual a la lista de usuarios
    if (!kanbanStore.users.includes(userName)) {
      kanbanStore.users.push(userName);
    }

    // Conectar al WebSocket
    const socket = new WebSocket("wss://kanban-api.example.com/board");

    socket.addEventListener("open", () => {
      setIsConnected(true);
    });

    socket.addEventListener("close", () => {
      setIsConnected(false);
    });

    // Configurar sync
    let stopSync: (() => void) | null = null;

    socket.addEventListener("open", () => {
      stopSync = sync(socket, kanbanStore);
    });

    // Limpiar
    return () => {
      // Quitar al usuario de la lista
      kanbanStore.users = kanbanStore.users.filter((u) => u !== userName);

      // Detener la sincronización y cerrar el socket
      if (stopSync) stopSync();
      socket.close();
    };
  }, []);

  // Agrupar tareas por estado
  const todoTasks = state.tasks.filter((task) => task.status === "todo");
  const doingTasks = state.tasks.filter((task) => task.status === "doing");
  const doneTasks = state.tasks.filter((task) => task.status === "done");

  // Añadir una tarea nueva
  const addTask = (e: Event) => {
    e.preventDefault();

    if (!newTaskTitle.trim()) return;

    kanbanStore.tasks.push({
      id: `task-${Date.now()}`,
      title: newTaskTitle,
      description: "",
      status: "todo",
      assignee: userName,
      createdAt: Date.now(),
    });

    setNewTaskTitle("");
  };

  // Mover una tarea a otro estado
  const moveTask = (taskId: string, newStatus: Task["status"]) => {
    const task = kanbanStore.tasks.find((t) => t.id === taskId);
    if (task) {
      task.status = newStatus;
    }
  };

  // Renderizar una tarjeta de tarea
  const TaskCard = ({ task }: { task: Task }) => (
    <div class="task-card">
      <h3>{task.title}</h3>
      {task.description && <p>{task.description}</p>}
      <div class="task-footer">
        <span class="assignee">{task.assignee || "Sin asignar"}</span>
        <div class="actions">
          {task.status !== "todo" && (
            <button onClick={() => moveTask(task.id, "todo")}>← Por hacer</button>
          )}
          {task.status !== "doing" && (
            <button onClick={() => moveTask(task.id, "doing")}>
              En curso
            </button>
          )}
          {task.status !== "done" && (
            <button onClick={() => moveTask(task.id, "done")}>Hecho →</button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div class="kanban-board">
      <header class="board-header">
        <h1>Tablero Kanban</h1>
        <div class={`connection-status ${isConnected ? "online" : "offline"}`}>
          {isConnected ? "En línea" : "Sin conexión"}
        </div>
        <div class="users-online">
          {state.users.length} usuario{state.users.length !== 1 ? "s" : ""} en línea:
          {state.users.map((user) => (
            <span class="user-badge" key={user}>
              {user}
            </span>
          ))}
        </div>
      </header>

      <form class="new-task-form" onSubmit={addTask}>
        <input
          type="text"
          value={newTaskTitle}
          onChange={(e) => setNewTaskTitle(e.target.value)}
          placeholder="Título de la nueva tarea..."
        />
        <button type="submit">Añadir tarea</button>
      </form>

      <div class="board-columns">
        <div class="column todo-column">
          <h2>Por hacer ({todoTasks.length})</h2>
          {todoTasks.map((task) => (
            <TaskCard task={task} key={task.id} />
          ))}
        </div>

        <div class="column doing-column">
          <h2>En curso ({doingTasks.length})</h2>
          {doingTasks.map((task) => (
            <TaskCard task={task} key={task.id} />
          ))}
        </div>

        <div class="column done-column">
          <h2>Hecho ({doneTasks.length})</h2>
          {doneTasks.map((task) => (
            <TaskCard task={task} key={task.id} />
          ))}
        </div>
      </div>
    </div>
  );
}
```

## Ejemplos de Remix

### Editor colaborativo de documentos con persistencia en el servidor

Este ejemplo muestra un editor colaborativo de documentos en Remix que sincroniza los cambios en tiempo real entre clientes y los persiste en el servidor:

```tsx
import { json } from "@remix-run/node";
import { useLoaderData, Form } from "@remix-run/react";
import { useEffect, useState } from "react";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/remix";

// Definir la estructura de nuestro documento
interface Document {
  id: string;
  title: string;
  content: string;
  lastEditedBy: string;
  lastEditedAt: number;
  collaborators: string[];
}

// Función loader del servidor
export async function loader({ params }) {
  const docId = params.docId;

  // En una app real, obtener de la base de datos
  const document = await fetchDocumentFromDatabase(docId);

  return json({ document });
}

// Función action del servidor
export async function action({ request, params }) {
  const formData = await request.formData();
  const intent = formData.get("intent");
  const docId = params.docId;

  if (intent === "save") {
    const title = formData.get("title");
    const content = formData.get("content");

    // En una app real, guardar en la base de datos
    await saveDocumentToDatabase(docId, { title, content });

    return json({ success: true });
  }

  return json({ success: false });
}

// Crear el store del documento (fuera del componente para persistir entre renders)
const documentStore = store<Document>({
  id: "",
  title: "",
  content: "",
  lastEditedBy: "",
  lastEditedAt: 0,
  collaborators: [],
});

// Usuario actual (en una app real, de la autenticación)
const currentUser = `user-${Math.random().toString(36).substr(2, 9)}`;

export default function DocumentEditor() {
  const { document } = useLoaderData<{ document: Document }>();
  const [isHydrated, setIsHydrated] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState("");

  // Usar el store
  const state = useJods(documentStore);

  // Inicializar el store con datos del servidor
  useEffect(() => {
    if (!isHydrated) {
      // Inicializar con datos del servidor
      documentStore.id = document.id;
      documentStore.title = document.title;
      documentStore.content = document.content;
      documentStore.lastEditedBy = document.lastEditedBy;
      documentStore.lastEditedAt = document.lastEditedAt;
      documentStore.collaborators = [...document.collaborators];

      // Añadir al usuario actual a los colaboradores si aún no está
      if (!documentStore.collaborators.includes(currentUser)) {
        documentStore.collaborators.push(currentUser);
      }

      setIsHydrated(true);
    }
  }, [document]);

  // Configurar la conexión WebSocket y sync DESPUÉS de la hidratación
  useEffect(() => {
    if (!isHydrated) return;

    // Conexión WebSocket
    const socket = new WebSocket(
      `wss://docs-api.example.com/documents/${documentStore.id}`
    );

    socket.addEventListener("open", () => {
      setIsConnected(true);
    });

    socket.addEventListener("close", () => {
      setIsConnected(false);
    });

    // Configurar sync
    let stopSync: (() => void) | null = null;

    socket.addEventListener("open", () => {
      stopSync = sync(socket, documentStore, {
        // No sincronizar con demasiada frecuencia (escribir puede generar muchos cambios)
        throttleMs: 500,
      });
    });

    // Autoguardado después de los cambios
    let autoSaveTimeout: number | null = null;

    const setupAutoSave = () => {
      if (autoSaveTimeout) {
        clearTimeout(autoSaveTimeout);
      }

      autoSaveTimeout = window.setTimeout(() => {
        saveDocument();
      }, 3000); // Guardar 3 segundos después de la última edición
    };

    // Suscribirse a los cambios del store
    const unsubscribe = documentStore.subscribe((newState) => {
      // Actualizar la última edición
      documentStore.lastEditedBy = currentUser;
      documentStore.lastEditedAt = Date.now();

      // Programar el autoguardado
      setupAutoSave();
    });

    // Limpiar
    return () => {
      if (stopSync) stopSync();
      if (unsubscribe) unsubscribe();
      if (autoSaveTimeout) clearTimeout(autoSaveTimeout);

      // Quitar de los colaboradores al salir
      documentStore.collaborators = documentStore.collaborators.filter(
        (user) => user !== currentUser
      );

      socket.close();
    };
  }, [isHydrated]);

  // Guardar el documento en el servidor
  const saveDocument = async () => {
    setIsSaving(true);
    setSaveStatus("Guardando...");

    try {
      const formData = new FormData();
      formData.append("intent", "save");
      formData.append("title", documentStore.title);
      formData.append("content", documentStore.content);

      const response = await fetch(`/documents/${documentStore.id}`, {
        method: "POST",
        body: formData,
      });

      const result = await response.json();

      if (result.success) {
        setSaveStatus("Guardado");
      } else {
        setSaveStatus("Error al guardar");
      }
    } catch (error) {
      setSaveStatus("Error al guardar");
      console.error("Error saving document:", error);
    } finally {
      setIsSaving(false);

      // Borrar el estado después de un rato
      setTimeout(() => {
        setSaveStatus("");
      }, 3000);
    }
  };

  return (
    <div className="document-editor">
      <header className="editor-header">
        <input
          type="text"
          className="title-input"
          value={state.title}
          onChange={(e) => {
            documentStore.title = e.target.value;
          }}
          placeholder="Título del documento"
        />

        <div className="status-indicators">
          <div className={`connection ${isConnected ? "online" : "offline"}`}>
            {isConnected ? "Conectado" : "Sin conexión"}
          </div>

          <div className="save-status">{saveStatus}</div>

          <div className="collaborators">
            {state.collaborators.length} editando ahora
          </div>
        </div>

        <button
          onClick={saveDocument}
          disabled={isSaving}
          className="save-button"
        >
          {isSaving ? "Guardando..." : "Guardar"}
        </button>
      </header>

      <div className="editor-main">
        <textarea
          className="content-editor"
          value={state.content}
          onChange={(e) => {
            documentStore.content = e.target.value;
          }}
          placeholder="Empieza a escribir aquí..."
        />
      </div>

      <footer className="editor-footer">
        <div className="last-edited">
          {state.lastEditedBy && (
            <>
              Última edición por{" "}
              {state.lastEditedBy === currentUser ? "ti" : state.lastEditedBy}
              {" a las "}
              {new Date(state.lastEditedAt).toLocaleString()}
            </>
          )}
        </div>

        <div className="word-count">
          {state.content.split(/\s+/).filter(Boolean).length} palabras
        </div>
      </footer>
    </div>
  );
}
```

### Panel en tiempo real con Server-Sent Events y WebSockets

Este ejemplo muestra cómo construir un panel en Remix que recibe actualizaciones en tiempo real tanto por SSE como por WebSockets:

```tsx
import { json } from "@remix-run/node";
import { useLoaderData, useFetcher } from "@remix-run/react";
import { useEffect, useState } from "react";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/remix";

// Definir los tipos de datos del panel
interface DashboardStats {
  activeUsers: number;
  totalSales: number;
  conversionRate: number;
  pageViews: number;
  lastUpdated: string;
}

interface AlertMessage {
  id: string;
  type: "info" | "warning" | "error";
  message: string;
  timestamp: number;
}

interface DashboardStore {
  stats: DashboardStats;
  alerts: AlertMessage[];
  isDataStale: boolean;
}

// Función loader del servidor
export async function loader() {
  // Obtener datos iniciales de la base de datos o de la API
  const dashboardStats = await fetchDashboardStats();
  const recentAlerts = await fetchRecentAlerts();

  return json({
    stats: dashboardStats,
    alerts: recentAlerts,
  });
}

// Store del panel (fuera del componente para persistir entre renders)
const dashboardStore = store<DashboardStore>({
  stats: {
    activeUsers: 0,
    totalSales: 0,
    conversionRate: 0,
    pageViews: 0,
    lastUpdated: "",
  },
  alerts: [],
  isDataStale: false,
});

export default function Dashboard() {
  const initialData = useLoaderData();
  const fetcher = useFetcher();
  const [isHydrated, setIsHydrated] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);

  // Usar el store con el hook de Remix
  const state = useJods(dashboardStore);

  // Inicializar el store con datos del servidor
  useEffect(() => {
    if (!isHydrated) {
      dashboardStore.stats = initialData.stats;
      dashboardStore.alerts = initialData.alerts;
      dashboardStore.isDataStale = false;
      setIsHydrated(true);
    }
  }, [initialData]);

  // Configurar SSE para actualizaciones de estadísticas en tiempo real
  useEffect(() => {
    if (!isHydrated) return;

    const eventSource = new EventSource("/api/dashboard-stats/sse");

    eventSource.onopen = () => {
      setSseConnected(true);
    };

    eventSource.onerror = () => {
      setSseConnected(false);
    };

    // Escuchar actualizaciones de estadísticas
    eventSource.addEventListener("stats-update", (event) => {
      try {
        const data = JSON.parse(event.data);
        dashboardStore.stats = {
          ...dashboardStore.stats,
          ...data,
          lastUpdated: new Date().toISOString(),
        };
        dashboardStore.isDataStale = false;
      } catch (error) {
        console.error("Error parsing SSE data:", error);
      }
    });

    // Limpiar
    return () => {
      eventSource.close();
      setSseConnected(false);
    };
  }, [isHydrated]);

  // Configurar WebSocket para alertas y funciones interactivas
  useEffect(() => {
    if (!isHydrated) return;

    const socket = new WebSocket("wss://dashboard-api.example.com/alerts");

    socket.addEventListener("open", () => {
      setWsConnected(true);
    });

    socket.addEventListener("close", () => {
      setWsConnected(false);
    });

    // Configurar sync para comunicación bidireccional
    let stopSync: (() => void) | null = null;

    socket.addEventListener("open", () => {
      stopSync = sync(socket, dashboardStore, {
        // Sincronizar solo las alertas, no las estadísticas (esas llegan por SSE)
        allowKeys: ["alerts"],
      });
    });

    // Tras 60 segundos sin actualizaciones SSE, marcar los datos como obsoletos
    const staleDataCheck = setInterval(() => {
      const lastUpdateTime = new Date(
        dashboardStore.stats.lastUpdated
      ).getTime();
      const now = Date.now();
      const timeSinceUpdate = now - lastUpdateTime;

      if (timeSinceUpdate > 60000) {
        // 60 segundos
        dashboardStore.isDataStale = true;
      }
    }, 10000); // Comprobar cada 10 segundos

    // Limpiar
    return () => {
      if (stopSync) stopSync();
      socket.close();
      clearInterval(staleDataCheck);
    };
  }, [isHydrated]);

  // Manejador del botón de actualización manual
  const refreshData = () => {
    fetcher.load("/dashboard?fresh=1");

    // Cuando vuelvan los datos, actualizar nuestro store
    if (fetcher.data) {
      dashboardStore.stats = fetcher.data.stats;
      dashboardStore.alerts = fetcher.data.alerts;
      dashboardStore.isDataStale = false;
    }
  };

  // Descartar una alerta
  const dismissAlert = (alertId: string) => {
    dashboardStore.alerts = dashboardStore.alerts.filter(
      (alert) => alert.id !== alertId
    );
  };

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <h1>Panel en tiempo real</h1>

        <div className="connection-status">
          <div
            className={`sse-status ${
              sseConnected ? "connected" : "disconnected"
            }`}
          >
            Estadísticas: {sseConnected ? "En directo" : "Sin conexión"}
          </div>
          <div
            className={`ws-status ${
              wsConnected ? "connected" : "disconnected"
            }`}
          >
            Alertas: {wsConnected ? "En directo" : "Sin conexión"}
          </div>
        </div>

        <button
          className="refresh-button"
          onClick={refreshData}
          disabled={fetcher.state === "loading"}
        >
          {fetcher.state === "loading" ? "Actualizando..." : "Actualizar"}
        </button>
      </header>

      <div className="dashboard-content">
        <div className="stats-panel">
          <h2>
            Estadísticas en directo
            {state.isDataStale && <span className="stale-badge">Obsoletas</span>}
          </h2>

          <div className="stats-grid">
            <div className="stat-card">
              <h3>Usuarios activos</h3>
              <div className="stat-value">{state.stats.activeUsers}</div>
            </div>

            <div className="stat-card">
              <h3>Ventas totales</h3>
              <div className="stat-value">
                ${state.stats.totalSales.toLocaleString()}
              </div>
            </div>

            <div className="stat-card">
              <h3>Tasa de conversión</h3>
              <div className="stat-value">{state.stats.conversionRate}%</div>
            </div>

            <div className="stat-card">
              <h3>Vistas de página</h3>
              <div className="stat-value">
                {state.stats.pageViews.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="last-updated">
            Última actualización: {new Date(state.stats.lastUpdated).toLocaleString()}
          </div>
        </div>

        <div className="alerts-panel">
          <h2>Alertas ({state.alerts.length})</h2>

          {state.alerts.length === 0 ? (
            <div className="no-alerts">No hay alertas en este momento</div>
          ) : (
            <ul className="alerts-list">
              {state.alerts.map((alert) => (
                <li key={alert.id} className={`alert alert-${alert.type}`}>
                  <span className="alert-message">{alert.message}</span>
                  <span className="alert-time">
                    {new Date(alert.timestamp).toLocaleTimeString()}
                  </span>
                  <button
                    className="dismiss-alert"
                    onClick={() => dismissAlert(alert.id)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
```

## Personalizar el comportamiento de sync

Estos ejemplos muestran la integración básica, pero la API de sync ofrece muchas opciones de personalización:

### Seguridad y sincronización selectiva

```tsx
// Sincronizar solo propiedades concretas
const stopSync = sync(socket, store, {
  // Sincronizar solo estas claves de primer nivel
  allowKeys: ["publicData", "sharedSettings"],

  // Bloquear estas rutas concretas
  sensitiveKeys: ["user.password", "user.email", "paymentInfo"],

  // Validar frente al esquema
  validateSchema: (changes) => {
    try {
      mySchema.parse(changes);
      return true;
    } catch (error) {
      console.error("Schema validation failed:", error);
      return false;
    }
  },
});
```

### Optimización del rendimiento

```tsx
// Limitar las actualizaciones para un mejor rendimiento
const stopSync = sync(socket, store, {
  // Enviar actualizaciones como máximo cada 500 ms
  throttleMs: 500,

  // Limitar el tamaño del mensaje
  maxMessageSize: 100 * 1024, // 100 kB

  // Filtro personalizado para evitar actualizaciones innecesarias
  filter: (changes) => {
    // Sincronizar solo si los cambios cumplen ciertos criterios
    if (Object.keys(changes).length === 0) return false;
    if (changes.debugData) return false;
    return true;
  },
});
```

### Transformaciones personalizadas

```tsx
// Transformar los datos antes de enviarlos o recibirlos
const stopSync = sync(socket, store, {
  // Transformar los patches salientes
  mapToPatch: (changes) => {
    // Añadir metadatos
    return {
      ...changes,
      _meta: {
        clientVersion: "1.2.3",
        timestamp: Date.now(),
      },
    };
  },

  // Transformar los patches entrantes
  mapFromPatch: (changes) => {
    // Extraer y usar los metadatos
    const { _meta, ...actualChanges } = changes;
    console.log("Received update from version:", _meta?.clientVersion);
    return actualChanges;
  },
});
```

### Depuración y supervisión

```tsx
// Añadir callbacks para depuración
const stopSync = sync(socket, store, {
  onDiffSend: (message) => {
    console.log("Sending update:", message);
  },

  onPatchReceive: (message) => {
    console.log("Received update:", message);
  },

  onError: (error) => {
    console.error("Sync error:", error);
  },
});
```

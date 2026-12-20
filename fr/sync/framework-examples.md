# Exemples d'intégration frameworks

> Cette page propose des exemples pratiques et prêts à l'emploi de l'API `sync` avec différents frameworks. Chaque exemple illustre un cas d'usage courant que vous pouvez adapter à vos propres applications.

## Exemples React

### Application de chat en temps réel

Cet exemple montre comment construire une application de chat simple en temps réel avec React et l'API `sync` :

```tsx
import React, { useState, useEffect, useRef } from "react";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/react";

// Définir la structure du store de chat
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

// Créer le store
const chatStore = store<ChatStore>({
  messages: [],
  users: [],
  currentUser: {
    id: `user-${Math.random().toString(36).substr(2, 9)}`,
    name: "Guest",
    status: "online",
  },
});

// Composant de chat
function ChatApp() {
  const state = useJods(chatStore);
  const [connected, setConnected] = useState(false);
  const [inputText, setInputText] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Faire défiler automatiquement vers le bas des messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [state.messages.length]);

  // Configurer WebSocket et sync
  useEffect(() => {
    // Une vraie application utiliserait ici l'URL du serveur
    const socket = new WebSocket("wss://chat-server.example.com/ws");

    // Gestionnaires de l'état de connexion
    socket.addEventListener("open", () => {
      setConnected(true);

      // Annoncer que notre utilisateur a rejoint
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

    // Configurer sync lorsque le socket est prêt
    let stopSync: (() => void) | null = null;

    socket.addEventListener("open", () => {
      stopSync = sync(socket, chatStore, {
        // Synchroniser uniquement ces propriétés pour la sécurité
        allowKeys: ["messages", "users"],
        // Ne pas synchroniser trop souvent
        throttleMs: 300,
      });
    });

    // Nettoyer
    return () => {
      if (stopSync) stopSync();

      // Informer le serveur que nous partons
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

  // Envoyer un nouveau message
  const sendMessage = (e: React.FormEvent) => {
    e.preventDefault();

    if (!inputText.trim()) return;

    // Ajouter au store local
    chatStore.messages.push({
      id: `msg-${Date.now()}`,
      user: chatStore.currentUser.name,
      text: inputText,
      timestamp: Date.now(),
    });

    setInputText("");
  };

  // Définir le statut de saisie
  const handleTyping = () => {
    chatStore.currentUser.status = "typing";

    // Réinitialiser le statut après un délai
    setTimeout(() => {
      if (chatStore.currentUser.status === "typing") {
        chatStore.currentUser.status = "online";
      }
    }, 2000);
  };

  return (
    <div className="chat-container">
      <div className="chat-header">
        <h2>Salon de chat</h2>
        <div className={`status ${connected ? "connected" : "disconnected"}`}>
          {connected ? "Connecté" : "Déconnecté"}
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
          <h3>Utilisateurs en ligne ({state.users.length})</h3>
          <ul>
            {state.users.map((user) => (
              <li key={user.id}>
                {user.name}
                {user.status === "typing" && <span> (en train d'écrire...)</span>}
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
          placeholder="Saisissez un message..."
          disabled={!connected}
        />
        <button type="submit" disabled={!connected}>
          Envoyer
        </button>
      </form>
    </div>
  );
}
```

### Application collaborative de tâches avec mises à jour en temps réel

Cet exemple présente une application collaborative de tâches où plusieurs utilisateurs peuvent travailler sur la même liste :

```tsx
import React, { useEffect, useState } from "react";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/react";

// Définir les types de tâches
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

// Créer le store
const todoStore = store<TodoStore>({
  todos: [],
  filter: "all",
  users: [],
});

// Générer un ID utilisateur (dans une vraie application, il viendrait de l'authentification)
const userId = `user-${Math.random().toString(36).substr(2, 9)}`;

function TodoApp() {
  const state = useJods(todoStore);
  const [isConnected, setIsConnected] = useState(false);
  const [newTodoText, setNewTodoText] = useState("");

  // Configurer WebSocket et sync
  useEffect(() => {
    // Ajouter l'utilisateur actuel
    if (!todoStore.users.includes(userId)) {
      todoStore.users.push(userId);
    }

    // Se connecter au WebSocket
    const socket = new WebSocket("wss://todos-api.example.com/collab");

    socket.addEventListener("open", () => {
      setIsConnected(true);
    });

    socket.addEventListener("close", () => {
      setIsConnected(false);
    });

    // Commencer à synchroniser
    let stopSync: (() => void) | null = null;

    socket.addEventListener("open", () => {
      stopSync = sync(socket, todoStore);
    });

    // Nettoyer
    return () => {
      // Retirer cet utilisateur
      todoStore.users = todoStore.users.filter((id) => id !== userId);

      if (stopSync) stopSync();
      socket.close();
    };
  }, []);

  // Obtenir les tâches filtrées
  const filteredTodos = state.todos.filter((todo) => {
    if (state.filter === "active") return !todo.completed;
    if (state.filter === "completed") return todo.completed;
    return true;
  });

  // Ajouter une nouvelle tâche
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

  // Basculer l'état d'achèvement d'une tâche
  const toggleTodo = (id: string) => {
    const todo = todoStore.todos.find((t) => t.id === id);
    if (todo) {
      todo.completed = !todo.completed;
    }
  };

  // Vous assigner la tâche
  const assignToMe = (id: string) => {
    const todo = todoStore.todos.find((t) => t.id === id);
    if (todo) {
      todo.assignee = todo.assignee === userId ? null : userId;
    }
  };

  return (
    <div className="todo-app">
      <header>
        <h1>Liste collaborative de tâches</h1>
        <div className={`status ${isConnected ? "online" : "offline"}`}>
          {isConnected ? "En ligne" : "Hors ligne"}
        </div>
        <div className="active-users">
          {state.users.length} utilisateur{state.users.length !== 1 ? "s" : ""} en ligne
        </div>
      </header>

      <div className="filters">
        <button
          className={state.filter === "all" ? "active" : ""}
          onClick={() => {
            todoStore.filter = "all";
          }}
        >
          Toutes
        </button>
        <button
          className={state.filter === "active" ? "active" : ""}
          onClick={() => {
            todoStore.filter = "active";
          }}
        >
          Actives
        </button>
        <button
          className={state.filter === "completed" ? "active" : ""}
          onClick={() => {
            todoStore.filter = "completed";
          }}
        >
          Terminées
        </button>
      </div>

      <form onSubmit={addTodo}>
        <input
          type="text"
          value={newTodoText}
          onChange={(e) => setNewTodoText(e.target.value)}
          placeholder="Que faut-il faire ?"
        />
        <button type="submit">Ajouter</button>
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
              {todo.assignee === userId ? "Assignée à moi" : "M'assigner"}
            </button>
            <span className="created-by">
              Créée par : {todo.createdBy === userId ? "vous" : todo.createdBy}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
```

## Exemples Preact

### Synchronisation entre onglets avec BroadcastChannel

Cet exemple montre comment synchroniser des données entre différents onglets du navigateur avec Preact et BroadcastChannel :

```tsx
import { h } from "preact";
import { useState, useEffect } from "preact/hooks";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/preact";

// Définir la structure du store
interface PreferencesStore {
  theme: "light" | "dark" | "system";
  fontSize: number;
  notifications: boolean;
  lastUpdated: number;
  updatedBy: string;
}

// Créer un store avec des valeurs initiales
const preferencesStore = store<PreferencesStore>({
  theme: "system",
  fontSize: 16,
  notifications: true,
  lastUpdated: Date.now(),
  updatedBy: "default",
});

// Générer un ID unique pour cet onglet
const tabId = `tab-${Math.random().toString(36).substr(2, 9)}`;

function PreferencesApp() {
  const state = useJods(preferencesStore);
  const [syncActive, setSyncActive] = useState(false);

  // Configurer la sync entre onglets avec BroadcastChannel
  useEffect(() => {
    // Créer un canal de diffusion
    const channel = new BroadcastChannel("app-preferences");

    // Commencer à synchroniser
    const stopSync = sync(channel, preferencesStore);
    setSyncActive(true);

    // Nettoyer au démontage
    return () => {
      stopSync();
      channel.close();
      setSyncActive(false);
    };
  }, []);

  // Mettre à jour une préférence et indiquer qui l'a mise à jour
  const updatePreference = (key: keyof PreferencesStore, value: any) => {
    preferencesStore[key] = value;
    preferencesStore.lastUpdated = Date.now();
    preferencesStore.updatedBy = tabId;
  };

  return (
    <div class={`preferences-panel theme-${state.theme}`}>
      <header>
        <h1>Préférences utilisateur</h1>
        <div class="sync-status">
          {syncActive ? "Synchronisé entre les onglets" : "Non synchronisé"}
        </div>
        {state.updatedBy !== tabId && (
          <div class="updated-notice">
            Mis à jour par un autre onglet à{" "}
            {new Date(state.lastUpdated).toLocaleTimeString()}
          </div>
        )}
      </header>

      <div class="preference-group">
        <h2>Apparence</h2>

        <div class="preference-item">
          <label for="theme">Thème :</label>
          <select
            id="theme"
            value={state.theme}
            onChange={(e) => updatePreference("theme", e.target.value)}
          >
            <option value="light">Clair</option>
            <option value="dark">Sombre</option>
            <option value="system">Système</option>
          </select>
        </div>

        <div class="preference-item">
          <label for="font-size">Taille de police : {state.fontSize}px</label>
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
        <h2>Notifications</h2>

        <div class="preference-item">
          <label for="notifications">Activer les notifications :</label>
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
        <h3>Aperçu</h3>
        <p style={{ fontSize: `${state.fontSize}px` }}>
          Ce texte s'affichera en {state.fontSize}px avec le thème{" "}
          {state.theme}. Les notifications sont{" "}
          {state.notifications ? "activées" : "désactivées"}.
        </p>
      </div>
    </div>
  );
}
```

### Tableau Kanban en temps réel

Cet exemple montre un tableau Kanban en temps réel avec Preact et l'API sync :

```tsx
import { h } from "preact";
import { useState, useEffect } from "preact/hooks";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/preact";

// Définir les types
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

// Créer le store
const kanbanStore = store<KanbanStore>({
  tasks: [],
  users: [],
});

// ID de l'utilisateur actuel (dans une vraie application, depuis l'authentification)
const userId = `user-${Math.random().toString(36).substr(2, 9)}`;
const userName = `User ${userId.slice(-4)}`;

function KanbanBoard() {
  const state = useJods(kanbanStore);
  const [isConnected, setIsConnected] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");

  // Se connecter au WebSocket et configurer sync
  useEffect(() => {
    // Ajouter l'utilisateur actuel à la liste des utilisateurs
    if (!kanbanStore.users.includes(userName)) {
      kanbanStore.users.push(userName);
    }

    // Se connecter au WebSocket
    const socket = new WebSocket("wss://kanban-api.example.com/board");

    socket.addEventListener("open", () => {
      setIsConnected(true);
    });

    socket.addEventListener("close", () => {
      setIsConnected(false);
    });

    // Configurer sync
    let stopSync: (() => void) | null = null;

    socket.addEventListener("open", () => {
      stopSync = sync(socket, kanbanStore);
    });

    // Nettoyer
    return () => {
      // Retirer l'utilisateur de la liste
      kanbanStore.users = kanbanStore.users.filter((u) => u !== userName);

      // Arrêter la synchronisation et fermer le socket
      if (stopSync) stopSync();
      socket.close();
    };
  }, []);

  // Grouper les tâches par statut
  const todoTasks = state.tasks.filter((task) => task.status === "todo");
  const doingTasks = state.tasks.filter((task) => task.status === "doing");
  const doneTasks = state.tasks.filter((task) => task.status === "done");

  // Ajouter une nouvelle tâche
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

  // Déplacer une tâche vers un autre statut
  const moveTask = (taskId: string, newStatus: Task["status"]) => {
    const task = kanbanStore.tasks.find((t) => t.id === taskId);
    if (task) {
      task.status = newStatus;
    }
  };

  // Afficher une carte de tâche
  const TaskCard = ({ task }: { task: Task }) => (
    <div class="task-card">
      <h3>{task.title}</h3>
      {task.description && <p>{task.description}</p>}
      <div class="task-footer">
        <span class="assignee">{task.assignee || "Non assignée"}</span>
        <div class="actions">
          {task.status !== "todo" && (
            <button onClick={() => moveTask(task.id, "todo")}>← À faire</button>
          )}
          {task.status !== "doing" && (
            <button onClick={() => moveTask(task.id, "doing")}>
              En cours
            </button>
          )}
          {task.status !== "done" && (
            <button onClick={() => moveTask(task.id, "done")}>Terminé →</button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div class="kanban-board">
      <header class="board-header">
        <h1>Tableau Kanban</h1>
        <div class={`connection-status ${isConnected ? "online" : "offline"}`}>
          {isConnected ? "En ligne" : "Hors ligne"}
        </div>
        <div class="users-online">
          {state.users.length} utilisateur{state.users.length !== 1 ? "s" : ""} en ligne :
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
          placeholder="Titre de la nouvelle tâche..."
        />
        <button type="submit">Ajouter une tâche</button>
      </form>

      <div class="board-columns">
        <div class="column todo-column">
          <h2>À faire ({todoTasks.length})</h2>
          {todoTasks.map((task) => (
            <TaskCard task={task} key={task.id} />
          ))}
        </div>

        <div class="column doing-column">
          <h2>En cours ({doingTasks.length})</h2>
          {doingTasks.map((task) => (
            <TaskCard task={task} key={task.id} />
          ))}
        </div>

        <div class="column done-column">
          <h2>Terminé ({doneTasks.length})</h2>
          {doneTasks.map((task) => (
            <TaskCard task={task} key={task.id} />
          ))}
        </div>
      </div>
    </div>
  );
}
```

## Exemples Remix

### Éditeur collaboratif de documents avec persistance serveur

Cet exemple présente un éditeur collaboratif de documents dans Remix qui synchronise les changements en temps réel entre les clients et les persiste sur le serveur :

```tsx
import { json } from "@remix-run/node";
import { useLoaderData, Form } from "@remix-run/react";
import { useEffect, useState } from "react";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/remix";

// Définir la structure de notre document
interface Document {
  id: string;
  title: string;
  content: string;
  lastEditedBy: string;
  lastEditedAt: number;
  collaborators: string[];
}

// Fonction loader côté serveur
export async function loader({ params }) {
  const docId = params.docId;

  // Dans une vraie application, récupérer depuis la base de données
  const document = await fetchDocumentFromDatabase(docId);

  return json({ document });
}

// Fonction action côté serveur
export async function action({ request, params }) {
  const formData = await request.formData();
  const intent = formData.get("intent");
  const docId = params.docId;

  if (intent === "save") {
    const title = formData.get("title");
    const content = formData.get("content");

    // Dans une vraie application, enregistrer dans la base de données
    await saveDocumentToDatabase(docId, { title, content });

    return json({ success: true });
  }

  return json({ success: false });
}

// Créer le store du document (en dehors du composant pour persister entre les rendus)
const documentStore = store<Document>({
  id: "",
  title: "",
  content: "",
  lastEditedBy: "",
  lastEditedAt: 0,
  collaborators: [],
});

// Utilisateur actuel (dans une vraie application, depuis l'authentification)
const currentUser = `user-${Math.random().toString(36).substr(2, 9)}`;

export default function DocumentEditor() {
  const { document } = useLoaderData<{ document: Document }>();
  const [isHydrated, setIsHydrated] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState("");

  // Utiliser le store
  const state = useJods(documentStore);

  // Initialiser le store avec les données du serveur
  useEffect(() => {
    if (!isHydrated) {
      // Initialiser avec les données serveur
      documentStore.id = document.id;
      documentStore.title = document.title;
      documentStore.content = document.content;
      documentStore.lastEditedBy = document.lastEditedBy;
      documentStore.lastEditedAt = document.lastEditedAt;
      documentStore.collaborators = [...document.collaborators];

      // Ajouter l'utilisateur actuel aux collaborateurs s'il n'y est pas déjà
      if (!documentStore.collaborators.includes(currentUser)) {
        documentStore.collaborators.push(currentUser);
      }

      setIsHydrated(true);
    }
  }, [document]);

  // Configurer la connexion WebSocket et sync APRÈS l'hydratation
  useEffect(() => {
    if (!isHydrated) return;

    // Connexion WebSocket
    const socket = new WebSocket(
      `wss://docs-api.example.com/documents/${documentStore.id}`
    );

    socket.addEventListener("open", () => {
      setIsConnected(true);
    });

    socket.addEventListener("close", () => {
      setIsConnected(false);
    });

    // Configurer sync
    let stopSync: (() => void) | null = null;

    socket.addEventListener("open", () => {
      stopSync = sync(socket, documentStore, {
        // Ne pas synchroniser trop souvent (la saisie peut générer beaucoup de changements)
        throttleMs: 500,
      });
    });

    // Enregistrement automatique après les modifications
    let autoSaveTimeout: number | null = null;

    const setupAutoSave = () => {
      if (autoSaveTimeout) {
        clearTimeout(autoSaveTimeout);
      }

      autoSaveTimeout = window.setTimeout(() => {
        saveDocument();
      }, 3000); // Enregistrer 3 secondes après la dernière édition
    };

    // S'abonner aux changements du store
    const unsubscribe = documentStore.subscribe((newState) => {
      // Mettre à jour la dernière édition
      documentStore.lastEditedBy = currentUser;
      documentStore.lastEditedAt = Date.now();

      // Planifier l'enregistrement automatique
      setupAutoSave();
    });

    // Nettoyer
    return () => {
      if (stopSync) stopSync();
      if (unsubscribe) unsubscribe();
      if (autoSaveTimeout) clearTimeout(autoSaveTimeout);

      // Retirer des collaborateurs en partant
      documentStore.collaborators = documentStore.collaborators.filter(
        (user) => user !== currentUser
      );

      socket.close();
    };
  }, [isHydrated]);

  // Enregistrer le document sur le serveur
  const saveDocument = async () => {
    setIsSaving(true);
    setSaveStatus("Enregistrement...");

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
        setSaveStatus("Enregistré");
      } else {
        setSaveStatus("Erreur d'enregistrement");
      }
    } catch (error) {
      setSaveStatus("Erreur d'enregistrement");
      console.error("Error saving document:", error);
    } finally {
      setIsSaving(false);

      // Effacer le statut après un moment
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
          placeholder="Titre du document"
        />

        <div className="status-indicators">
          <div className={`connection ${isConnected ? "online" : "offline"}`}>
            {isConnected ? "Connecté" : "Hors ligne"}
          </div>

          <div className="save-status">{saveStatus}</div>

          <div className="collaborators">
            {state.collaborators.length} en train d'éditer
          </div>
        </div>

        <button
          onClick={saveDocument}
          disabled={isSaving}
          className="save-button"
        >
          {isSaving ? "Enregistrement..." : "Enregistrer"}
        </button>
      </header>

      <div className="editor-main">
        <textarea
          className="content-editor"
          value={state.content}
          onChange={(e) => {
            documentStore.content = e.target.value;
          }}
          placeholder="Commencez à écrire ici..."
        />
      </div>

      <footer className="editor-footer">
        <div className="last-edited">
          {state.lastEditedBy && (
            <>
              Dernière édition par{" "}
              {state.lastEditedBy === currentUser ? "vous" : state.lastEditedBy}
              {" à "}
              {new Date(state.lastEditedAt).toLocaleString()}
            </>
          )}
        </div>

        <div className="word-count">
          {state.content.split(/\s+/).filter(Boolean).length} mots
        </div>
      </footer>
    </div>
  );
}
```

### Tableau de bord en temps réel avec Server-Sent Events et WebSockets

Cet exemple montre comment construire un tableau de bord dans Remix qui reçoit des mises à jour en temps réel à la fois via SSE et WebSockets :

```tsx
import { json } from "@remix-run/node";
import { useLoaderData, useFetcher } from "@remix-run/react";
import { useEffect, useState } from "react";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/remix";

// Définir les types de données du tableau de bord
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

// Fonction loader côté serveur
export async function loader() {
  // Récupérer les données initiales depuis la base de données ou l'API
  const dashboardStats = await fetchDashboardStats();
  const recentAlerts = await fetchRecentAlerts();

  return json({
    stats: dashboardStats,
    alerts: recentAlerts,
  });
}

// Store du tableau de bord (en dehors du composant pour persister entre les rendus)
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

  // Utiliser le store avec le hook Remix
  const state = useJods(dashboardStore);

  // Initialiser le store avec les données serveur
  useEffect(() => {
    if (!isHydrated) {
      dashboardStore.stats = initialData.stats;
      dashboardStore.alerts = initialData.alerts;
      dashboardStore.isDataStale = false;
      setIsHydrated(true);
    }
  }, [initialData]);

  // Configurer SSE pour les mises à jour de statistiques en temps réel
  useEffect(() => {
    if (!isHydrated) return;

    const eventSource = new EventSource("/api/dashboard-stats/sse");

    eventSource.onopen = () => {
      setSseConnected(true);
    };

    eventSource.onerror = () => {
      setSseConnected(false);
    };

    // Écouter les mises à jour de statistiques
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

    // Nettoyer
    return () => {
      eventSource.close();
      setSseConnected(false);
    };
  }, [isHydrated]);

  // Configurer WebSocket pour les alertes et les fonctionnalités interactives
  useEffect(() => {
    if (!isHydrated) return;

    const socket = new WebSocket("wss://dashboard-api.example.com/alerts");

    socket.addEventListener("open", () => {
      setWsConnected(true);
    });

    socket.addEventListener("close", () => {
      setWsConnected(false);
    });

    // Configurer sync pour la communication bidirectionnelle
    let stopSync: (() => void) | null = null;

    socket.addEventListener("open", () => {
      stopSync = sync(socket, dashboardStore, {
        // Synchroniser uniquement les alertes, pas les statistiques (celles-ci viennent de SSE)
        allowKeys: ["alerts"],
      });
    });

    // Après 60 secondes sans mise à jour SSE, marquer les données comme obsolètes
    const staleDataCheck = setInterval(() => {
      const lastUpdateTime = new Date(
        dashboardStore.stats.lastUpdated
      ).getTime();
      const now = Date.now();
      const timeSinceUpdate = now - lastUpdateTime;

      if (timeSinceUpdate > 60000) {
        // 60 secondes
        dashboardStore.isDataStale = true;
      }
    }, 10000); // Vérifier toutes les 10 secondes

    // Nettoyer
    return () => {
      if (stopSync) stopSync();
      socket.close();
      clearInterval(staleDataCheck);
    };
  }, [isHydrated]);

  // Gestionnaire du bouton d'actualisation manuelle
  const refreshData = () => {
    fetcher.load("/dashboard?fresh=1");

    // Lorsque les données reviennent, mettre à jour notre store
    if (fetcher.data) {
      dashboardStore.stats = fetcher.data.stats;
      dashboardStore.alerts = fetcher.data.alerts;
      dashboardStore.isDataStale = false;
    }
  };

  // Ignorer une alerte
  const dismissAlert = (alertId: string) => {
    dashboardStore.alerts = dashboardStore.alerts.filter(
      (alert) => alert.id !== alertId
    );
  };

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <h1>Tableau de bord en temps réel</h1>

        <div className="connection-status">
          <div
            className={`sse-status ${
              sseConnected ? "connected" : "disconnected"
            }`}
          >
            Statistiques : {sseConnected ? "En direct" : "Hors ligne"}
          </div>
          <div
            className={`ws-status ${
              wsConnected ? "connected" : "disconnected"
            }`}
          >
            Alertes : {wsConnected ? "En direct" : "Hors ligne"}
          </div>
        </div>

        <button
          className="refresh-button"
          onClick={refreshData}
          disabled={fetcher.state === "loading"}
        >
          {fetcher.state === "loading" ? "Actualisation..." : "Actualiser"}
        </button>
      </header>

      <div className="dashboard-content">
        <div className="stats-panel">
          <h2>
            Statistiques en direct
            {state.isDataStale && <span className="stale-badge">Obsolètes</span>}
          </h2>

          <div className="stats-grid">
            <div className="stat-card">
              <h3>Utilisateurs actifs</h3>
              <div className="stat-value">{state.stats.activeUsers}</div>
            </div>

            <div className="stat-card">
              <h3>Ventes totales</h3>
              <div className="stat-value">
                ${state.stats.totalSales.toLocaleString()}
              </div>
            </div>

            <div className="stat-card">
              <h3>Taux de conversion</h3>
              <div className="stat-value">{state.stats.conversionRate}%</div>
            </div>

            <div className="stat-card">
              <h3>Pages vues</h3>
              <div className="stat-value">
                {state.stats.pageViews.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="last-updated">
            Dernière mise à jour : {new Date(state.stats.lastUpdated).toLocaleString()}
          </div>
        </div>

        <div className="alerts-panel">
          <h2>Alertes ({state.alerts.length})</h2>

          {state.alerts.length === 0 ? (
            <div className="no-alerts">Aucune alerte pour le moment</div>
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

## Personnaliser le comportement de sync

Ces exemples illustrent l'intégration de base, mais l'API sync offre de nombreuses options de personnalisation :

### Sécurité et synchronisation sélective

```tsx
// Synchroniser uniquement des propriétés précises
const stopSync = sync(socket, store, {
  // Synchroniser uniquement ces clés de premier niveau
  allowKeys: ["publicData", "sharedSettings"],

  // Bloquer ces chemins précis
  sensitiveKeys: ["user.password", "user.email", "paymentInfo"],

  // Valider par rapport au schéma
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

### Optimisation des performances

```tsx
// Limiter les mises à jour pour de meilleures performances
const stopSync = sync(socket, store, {
  // N'envoyer des mises à jour qu'au plus toutes les 500 ms
  throttleMs: 500,

  // Limiter la taille du message
  maxMessageSize: 100 * 1024, // 100 kB

  // Filtre personnalisé pour éviter les mises à jour inutiles
  filter: (changes) => {
    // Synchroniser uniquement si les changements répondent à certains critères
    if (Object.keys(changes).length === 0) return false;
    if (changes.debugData) return false;
    return true;
  },
});
```

### Transformations personnalisées

```tsx
// Transformer les données avant l'envoi ou la réception
const stopSync = sync(socket, store, {
  // Transformer les patches sortants
  mapToPatch: (changes) => {
    // Ajouter des métadonnées
    return {
      ...changes,
      _meta: {
        clientVersion: "1.2.3",
        timestamp: Date.now(),
      },
    };
  },

  // Transformer les patches entrants
  mapFromPatch: (changes) => {
    // Extraire et utiliser les métadonnées
    const { _meta, ...actualChanges } = changes;
    console.log("Received update from version:", _meta?.clientVersion);
    return actualChanges;
  },
});
```

### Débogage et supervision

```tsx
// Ajouter des callbacks pour le débogage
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

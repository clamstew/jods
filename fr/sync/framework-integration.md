# Intégration frameworks

> L'API `sync` est conçue pour fonctionner de façon fluide avec toutes les intégrations de frameworks de jods. Cette page montre comment intégrer l'API sync avec React, Preact et Remix.

## Intégration React

### Intégration de base au niveau du composant

Dans une application React, on configure en général la connexion sync au montage du composant et on la nettoie au démontage :

```tsx
import React, { useEffect, useState } from "react";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/react";

// Créer votre store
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

  // Configurer WebSocket et sync au montage
  useEffect(() => {
    // Créer la connexion WebSocket
    const ws = new WebSocket("wss://yourapidomain.com/counters");

    // Attendre l'ouverture de la connexion
    ws.addEventListener("open", () => {
      // Configurer sync et récupérer la fonction de nettoyage
      const stopSync = sync(ws, counterStore, {
        // Synchroniser uniquement count, pas les informations utilisateur
        allowKeys: ["count"],
        // Limiter les mises à jour pour réduire le trafic réseau
        throttleMs: 300,
      });

      // Conserver le socket pour plus tard et marquer sync comme actif
      setSocket(ws);
      setSyncActive(true);

      // Retourner la fonction de nettoyage pour useEffect
      return () => {
        stopSync();
        ws.close();
        setSyncActive(false);
      };
    });

    // Gérer la fermeture du socket
    ws.addEventListener("close", () => {
      setSyncActive(false);
    });

    // Nettoyer au démontage
    return () => {
      if (ws) ws.close();
    };
  }, []);

  return (
    <div>
      <div>{syncActive ? "Connecté" : "Déconnecté"}</div>
      <h1>Count : {state.count}</h1>
      <button onClick={() => counterStore.count++}>Incrémenter</button>
      <p>
        Utilisateur : {state.user.name} ({state.user.status})
      </p>
    </div>
  );
}
```

### Modèle de hook personnalisé

Pour réutiliser la fonctionnalité sync entre composants, créez un hook personnalisé :

```tsx
import { useEffect, useState } from "react";
import { Store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/react";

// Hook personnalisé pour synchroniser un store avec un WebSocket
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

// Utilisation dans un composant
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
        {isConnected ? "Connecté" : "Déconnecté"}
      </div>

      <ul>
        {value.messages.map((msg, i) => (
          <li key={i}>{msg.text}</li>
        ))}
      </ul>

      <div>
        <h3>Utilisateurs actifs ({value.activeUsers.length})</h3>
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

### Synchronisation entre onglets

Synchronisez l'état entre plusieurs onglets du même navigateur avec BroadcastChannel :

```tsx
import { useEffect } from "react";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/react";

// Créer un store avec des données initiales
const appStore = store({
  theme: "light",
  sidebarOpen: true,
  notifications: [],
});

function AppSettings() {
  const state = useJods(appStore);

  // Configurer la sync entre onglets au montage
  useEffect(() => {
    // Créer un canal avec un nom unique pour votre application
    const channel = new BroadcastChannel("app-state-sync");

    // Commencer à synchroniser
    const stopSync = sync(channel, appStore);

    // Nettoyer au démontage
    return () => {
      stopSync();
      channel.close();
    };
  }, []);

  return (
    <div>
      <h1>Paramètres</h1>
      <div>
        <label>
          Thème :
          <select
            value={state.theme}
            onChange={(e) => {
              appStore.theme = e.target.value;
            }}
          >
            <option value="light">Clair</option>
            <option value="dark">Sombre</option>
            <option value="system">Système</option>
          </select>
        </label>
      </div>

      <button onClick={() => (appStore.sidebarOpen = !state.sidebarOpen)}>
        {state.sidebarOpen ? "Masquer" : "Afficher"} la barre latérale
      </button>

      <div>
        <h3>Notifications ({state.notifications.length})</h3>
        <button
          onClick={() => {
            appStore.notifications.push({
              id: Date.now(),
              text: "Nouvelle notification à " + new Date().toLocaleTimeString(),
            });
          }}
        >
          Ajouter une notification
        </button>
      </div>
    </div>
  );
}
```

## Intégration Preact

L'intégration Preact suit les mêmes schémas que React, mais utilise les hooks et composants de Preact.

### Exemple de composant de base

```tsx
import { h } from "preact";
import { useEffect, useState } from "preact/hooks";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/preact";

// Créer le store
const taskStore = store({
  tasks: [],
  filter: "all",
});

function TaskList() {
  const state = useJods(taskStore);
  const [isConnected, setIsConnected] = useState(false);

  // Configurer sync au montage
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

  // Filtrer les tâches selon le filtre actuel
  const filteredTasks = state.tasks.filter((task) => {
    if (state.filter === "all") return true;
    if (state.filter === "active") return !task.completed;
    if (state.filter === "completed") return task.completed;
    return true;
  });

  return (
    <div>
      <div class={isConnected ? "connected" : "disconnected"}>
        {isConnected ? "Connecté" : "Déconnecté"}
      </div>

      <h1>Tâches</h1>

      <div class="filters">
        <button
          class={state.filter === "all" ? "active" : ""}
          onClick={() => (taskStore.filter = "all")}
        >
          Toutes
        </button>
        <button
          class={state.filter === "active" ? "active" : ""}
          onClick={() => (taskStore.filter = "active")}
        >
          Actives
        </button>
        <button
          class={state.filter === "completed" ? "active" : ""}
          onClick={() => (taskStore.filter = "completed")}
        >
          Terminées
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
        <input name="task" placeholder="Ajouter une tâche" />
        <button type="submit">Ajouter</button>
      </form>
    </div>
  );
}
```

### Hook personnalisé pour Preact

Similaire au hook personnalisé React, mais avec les hooks Preact :

```tsx
import { useEffect, useState } from "preact/hooks";
import { Store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/preact";

// Hook personnalisé pour synchroniser un store avec un WebSocket dans Preact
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

## Intégration Remix

Remix demande un traitement particulier en raison du rendu côté serveur (SSR) et du processus d'hydratation. L'essentiel est de n'activer sync qu'une fois l'hydratation terminée.

### Intégration Remix de base

```tsx
import { useEffect, useState } from "react";
import { json } from "@remix-run/node";
import { useLoaderData } from "@remix-run/react";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/remix";

// Loader côté serveur
export async function loader() {
  // Récupérer les données initiales depuis l'API/la base de données
  const todos = await fetchTodosFromDatabase();

  return json({ todos });
}

// Store client - le créer en dehors du composant
const todoStore = store({
  todos: [],
  filter: "all",
});

export default function TodoApp() {
  // Récupérer les données initiales du loader
  const initialData = useLoaderData();

  // Suivre l'état d'hydratation
  const [isHydrated, setIsHydrated] = useState(false);

  // Suivre l'état de sync
  const [isConnected, setIsConnected] = useState(false);

  // Utiliser le store avec le hook useJods de Remix
  const state = useJods(todoStore);

  // Initialiser le store avec les données serveur au montage
  useEffect(() => {
    // Ne le faire qu'une fois au chargement initial
    if (!isHydrated) {
      // Remplir le store avec les données serveur
      todoStore.todos = initialData.todos;
      todoStore.filter = "all";

      // Marquer comme hydraté
      setIsHydrated(true);
    }
  }, [initialData]);

  // Configurer sync UNIQUEMENT APRÈS la fin de l'hydratation
  useEffect(() => {
    // Ignorer si ce n'est pas encore hydraté
    if (!isHydrated) return;

    // Il est maintenant sûr de configurer WebSocket et sync
    const socket = new WebSocket("wss://remix-todos-api.example.com");

    socket.addEventListener("open", () => {
      const stopSync = sync(socket, todoStore, {
        // Options de sync ici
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
  }, [isHydrated]); // S'exécuter seulement quand l'état d'hydratation change

  return (
    <div>
      <div className="status">
        {!isHydrated
          ? "Hydratation..."
          : isConnected
          ? "Connecté"
          : "Déconnecté"}
      </div>

      <h1>Liste de tâches</h1>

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

      {/* Formulaire pour ajouter des tâches */}
      <form
        method="post"
        onSubmit={(e) => {
          e.preventDefault();
          const formData = new FormData(e.currentTarget);
          const text = formData.get("text") as string;

          // Mettre à jour le store local
          todoStore.todos.push({
            id: Date.now().toString(),
            text,
            completed: false,
          });

          // Réinitialiser le formulaire
          e.currentTarget.reset();
        }}
      >
        <input name="text" placeholder="Que faut-il faire ?" />
        <button type="submit">Ajouter une tâche</button>
      </form>
    </div>
  );
}
```

### Intégration avec les actions de formulaire Remix

Pour une intégration Remix plus complète avec les actions de formulaire :

```tsx
import { useEffect, useState } from "react";
import { json, redirect } from "@remix-run/node";
import { useLoaderData, useActionData, Form } from "@remix-run/react";
import { store } from "jods";
import { sync } from "jods/sync";
import { useJods } from "jods/remix";

// Loader côté serveur
export async function loader() {
  // Récupérer les tâches depuis la base de données
  const todos = await fetchTodosFromDatabase();

  return json({ todos });
}

// Gestionnaire d'actions côté serveur
export async function action({ request }) {
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "add-todo") {
    const text = formData.get("text");

    // Créer dans la base de données
    const newTodo = await createTodoInDatabase({
      text,
      completed: false,
    });

    return json({ success: true, todo: newTodo });
  }

  if (intent === "toggle-todo") {
    const id = formData.get("id");
    const completed = formData.get("completed") === "true";

    // Mettre à jour dans la base de données
    await updateTodoInDatabase(id, { completed: !completed });

    return json({ success: true });
  }

  return json({ success: false, error: "Unknown intent" });
}

// Store client
const todoStore = store({
  todos: [],
  filter: "all",
});

export default function TodoApp() {
  const loaderData = useLoaderData();
  const actionData = useActionData();

  const [isHydrated, setIsHydrated] = useState(false);
  const [isConnected, setIsConnected] = useState(false);

  // Utiliser le store avec le hook useJods de Remix
  const state = useJods(todoStore);

  // Initialiser le store avec les données serveur au montage
  useEffect(() => {
    if (!isHydrated) {
      todoStore.todos = loaderData.todos;
      setIsHydrated(true);
    }
  }, [loaderData]);

  // Gérer les mises à jour des données d'action
  useEffect(() => {
    if (actionData?.success && actionData?.todo) {
      // Vérifier si la tâche existe déjà (pour éviter les doublons de sync)
      const exists = todoStore.todos.some((t) => t.id === actionData.todo.id);

      if (!exists) {
        todoStore.todos.push(actionData.todo);
      }
    }
  }, [actionData]);

  // Configurer sync APRÈS l'hydratation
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
          ? "Hydratation..."
          : isConnected
          ? "Connecté"
          : "Déconnecté"}
      </div>

      <h1>Liste de tâches</h1>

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
                  // Mise à jour optimiste de l'interface
                  e.preventDefault();

                  // Mettre à jour l'état local immédiatement
                  const t = todoStore.todos.find((t) => t.id === todo.id);
                  if (t) t.completed = !t.completed;

                  // Puis soumettre le formulaire par programmation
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
        <input name="text" placeholder="Que faut-il faire ?" required />
        <button type="submit">Ajouter une tâche</button>
      </Form>
    </div>
  );
}
```

## Bonnes pratiques

### Gestion de la connexion

1. **Nettoyez toujours les connexions** lorsque les composants se démontent :

   ```jsx
   useEffect(() => {
     const socket = new WebSocket(url);
     const stopSync = sync(socket, store);

     return () => {
       stopSync(); // D'abord arrêter la synchronisation
       socket.close(); // Puis fermer le socket
     };
   }, []);
   ```

2. **Gérez les erreurs de connexion et la reconnexion** :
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
         // Tenter une reconnexion après 3 secondes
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

### Bonnes pratiques de sécurité

1. **Synchronisez uniquement les données nécessaires** avec l'option `allowKeys` :

   ```jsx
   const stopSync = sync(socket, userStore, {
     // Synchroniser uniquement ces propriétés
     allowKeys: ["preferences", "publicProfile"],
     // Ne jamais synchroniser les propriétés sensibles
     sensitiveKeys: ["password", "authTokens", "personalData.ssn"],
   });
   ```

2. **Utilisez le mode `receiveOnly`** pour les sources non fiables :

   ```jsx
   // Pour des affichages publics qui ne doivent jamais renvoyer de données
   const stopSync = sync(publicSocket, displayStore, {
     receiveOnly: true,
   });
   ```

3. **Validez les données entrantes** :
   ```jsx
   const stopSync = sync(socket, store, {
     validateSchema: (changes) => {
       // Utiliser Zod, Yup ou une validation personnalisée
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

### Optimisation des performances

1. **Ajustez le throttling** selon les besoins de votre application :

   ```jsx
   // Pour l'édition collaborative en temps réel, utilisez un throttle bas
   const stopSync = sync(socket, documentStore, {
     throttleMs: 50, // Envoyer les mises à jour rapidement
   });

   // Pour des mises à jour moins critiques, utilisez un throttle plus élevé
   const stopSync = sync(socket, analyticsStore, {
     throttleMs: 1000, // Envoyer seulement toutes les secondes
   });
   ```

2. **Filtrez les changements inutiles** :
   ```jsx
   const stopSync = sync(socket, store, {
     filter: (changes) => {
       // Synchroniser uniquement si les changements sont significatifs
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

### Recommandations spécifiques par framework

1. **Pour React/Preact** : créez des hooks personnalisés réutilisables pour la fonctionnalité sync.

2. **Pour Remix** :

   - Attendez toujours la fin de l'hydratation avant d'activer sync
   - Coordonnez avec les soumissions de formulaires pour éviter les mises à jour en double
   - Envisagez des mises à jour optimistes de l'interface pour une meilleure expérience

3. **Pour tous les frameworks** :
   - Conservez la logique du socket et de sync dans des composants de haut niveau
   - Utilisez l'état de connexion pour un retour visuel aux utilisateurs
   - Implémentez une gestion d'erreurs et une logique de reconnexion adaptées

## Conseils de débogage

Pour aider à déboguer les problèmes de sync, utilisez les callbacks `onDiffSend` et `onPatchReceive` :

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

Pour un débogage plus avancé, activez la journalisation de débogage de jods :

```jsx
import { debug } from "jods";

// Activer la journalisation de débogage pour les opérations sync
debug.configure({
  enabled: true,
  categories: ["sync"],
});
```

## Étapes suivantes

- Consultez la [référence de l'API sync](https://jods.run/fr/sync/api-reference.md) pour toutes les options disponibles
- Consultez la [référence de l'API sync](https://jods.run/fr/sync/api-reference.md) pour les options de transport et la configuration
- Préférez des canaux authentifiés et des jetons au moindre privilège lors de la synchronisation avec des serveurs distants

---
sidebar_position: 2
title: "useJods - El hook unificado"
description: "Combina el acceso a los datos del store y los handlers de formularios en un solo hook elegante"
---

# useJods

La forma unificada de acceder a los datos y actions de jods en aplicaciones Remix.

## 🤯 Magia de mutación directa: ¡el estilo jods!

Al trabajar con jods en aplicaciones Remix, normalmente necesitas dos cosas:

1. Acceso a los datos reactivos de tu store
2. Handlers de formularios para actualizar tus datos

El hook `useJods` ofrece una API limpia y unificada para ambas, con un potente modelo de mutación directa que cambiará cómo piensas sobre la gestión de estado:

```tsx
// Varios stores con mutación directa
import { useJods } from "jods/remix";

const { stores, actions } = useJods([userStore, todoStore], {
  user: ["updateProfile"],
  todos: ["addTodo"],
});

// Acceder al estado de distintos stores
console.log(stores.user.name);
console.log(stores.todos.items);

// Mutar propiedades directamente (¡el estilo jods!)
stores.user.name = "New Name"; // No es setState()
stores.todos.items.push(newTodo); // Mutación directa de array
stores.todos.completed = !stores.todos.completed; // Alternar booleano
```

Este enfoque unificado sustituye varios hooks separados por una API elegante:

```tsx
// Enfoque unificado
import { useJods } from "jods/remix";
import todoStore from "todos.jods";

function TodoPage() {
  // Obtener datos del store y actions en una sola llamada al hook
  const { stores, actions, loaderData } = useJods(todoStore, [
    "addTodo",
    "deleteTodo",
  ]);

  return (
    <>
      <h1>{loaderData.title}</h1>
      <ul>
        {stores.items.map((item) => (
          <li key={item.id}>
            {item.text}
            <actions.deleteTodo.Form>
              <input type="hidden" name="id" value={item.id} />
              <button type="submit">Delete</button>
            </actions.deleteTodo.Form>
          </li>
        ))}
      </ul>

      <actions.addTodo.Form>
        <input name="text" />
        <button type="submit">Add Todo</button>
      </actions.addTodo.Form>
    </>
  );
}
```

## 👴 La forma antigua: varios hooks y más código

Esto sustituye el enfoque anterior que requería varios hooks separados:

```tsx
// Enfoque anterior
import { useJodsStore, useJodsForm } from "jods/remix";

function TodoPage() {
  // Acceder a los datos del store
  const todoData = useJodsStore(todoStore);
  // Obtener los datos del loader por separado
  const loaderData = useLoaderData();

  // Acceder a los handlers de formulario por separado
  const addTodoForm = useJodsForm(todoStore, "addTodo");
  const deleteTodoForm = useJodsForm(todoStore, "deleteTodo");

  return (
    <>
      <h1>{loaderData.title}</h1>
      <ul>
        {todoData.items.map((item) => (
          <li key={item.id}>
            {item.text}
            <deleteTodoForm.Form>
              <input type="hidden" name="id" value={item.id} />
              <button type="submit">Delete</button>
            </deleteTodoForm.Form>
          </li>
        ))}
      </ul>

      <addTodoForm.Form>
        <input name="text" />
        <button type="submit">Add Todo</button>
      </addTodoForm.Form>
    </>
  );
}
```

## 📚 Referencia de la API

### 🔄 Uso básico

```tsx
const { stores, actions, loaderData } = useJods(store, handlers?);
```

- `store`: Un store de jods o un array de stores
- `handlers`: Opcional. Un nombre de handler, un array de nombres de handler, o un mapa de nombres de store a nombres de handler
- Devuelve:
  - `stores`: Objeto(s) store mejorado(s) con estado reactivo y métodos originales
  - `actions`: Handlers de formularios y otras actions
  - `loaderData`: Datos del loader de la ruta

### 🔍 Ejemplos con un solo store

**Con un solo handler:**

```tsx
const { stores, actions } = useJods(todoStore, "addTodo");

// Usa stores.items para acceder a los datos del store
// Usa stores.setState para llamar a los métodos originales del store
// Usa actions.addTodo.Form para el formulario
```

**Con varios handlers:**

```tsx
const { stores, actions } = useJods(todoStore, [
  "addTodo",
  "deleteTodo",
  "toggleTodo",
]);

// Acceder a todos los formularios mediante actions.addTodo, actions.deleteTodo, etc.
```

### 🔀 Varios stores

Al trabajar con varios stores, puedes especificar handlers para cada store:

```tsx
const { stores, actions } = useJods([userStore, todoStore], {
  user: ["updateProfile", "changePassword"],
  todos: ["addTodo", "deleteTodo"],
});

// Acceder a datos y métodos mediante stores.user y stores.todos
// Ejemplo: stores.user.name, stores.todos.items
// Ejemplo: stores.user.setState({ name: "New Name" })
// Acceder a formularios mediante actions.user.updateProfile.Form, actions.todos.addTodo.Form, etc.
```

## 🔌 Integración con loaders

El hook `useJods` te da acceso automáticamente a los datos del loader:

```tsx
// En tu loader
export const loader = withJods([todoStore], async () => {
  return { title: "Todo List" };
});

// En tu componente
function TodoPage() {
  const { stores, actions, loaderData } = useJods(todoStore, "addTodo");

  return (
    <>
      <h1>{loaderData.title}</h1>
      {/* Resto del componente */}
    </>
  );
}
```

## ⚡ Funcionalidad mejorada del store

El objeto `stores` que devuelve `useJods` combina el estado reactivo con todos los métodos del store original:

```tsx
const { stores } = useJods(todoStore);

// Acceder al estado reactivo
console.log(stores.items);

// Llamar a los métodos originales del store
stores.setState({ items: [...stores.items, newItem] });

// O usar mutaciones directas
stores.items.push(newItem); // Mutación directa de array
stores.theme = "dark"; // Asignación directa de propiedad
```

Esto significa que no necesitas mantener una referencia tanto al store original como a su estado: todo está disponible en un solo lugar.

### 🪄 Mutaciones directas

Una de las funciones más potentes de jods es la capacidad de mutar directamente las propiedades de tu store:

```tsx
const { stores } = useJods([userStore, todoStore]);

// Asignar directamente valores primitivos
stores.user.name = "New Name";
stores.user.isAdmin = true;

// Mutar arrays directamente
stores.todos.items.push({ id: "new", text: "New todo", completed: false });
stores.todos.items.splice(2, 1); // Eliminar un ítem

// Mutar objetos anidados directamente
stores.user.preferences.theme = "dark";
stores.user.preferences.notifications = false;

// Alternar valores booleanos
stores.ui.sidebarOpen = !stores.ui.sidebarOpen;
```

A diferencia de las soluciones tradicionales de gestión de estado en React que requieren actualizaciones inmutables con `setState`, jods rastrea automáticamente estas mutaciones y dispara rerenders según sea necesario. Esto te da un modelo de programación más natural y conserva todas las ventajas de la reactividad.

## 🎯 ¿Por qué usar este enfoque?

1. 📉 **Menos boilerplate**: Combina varias llamadas a hooks en una sola
2. 💪 **Objetos store mejorados**: Obtén estado reactivo y métodos del store en un solo lugar
3. 🛡️ **Seguridad de tipos**: Totalmente tipado con TypeScript
4. 📈 **Mejor escalabilidad**: Añade más handlers fácilmente sin saturar tu componente
5. 🔄 **Acceso unificado**: Obtén los datos del loader junto a los datos del store en un solo lugar
6. ✏️ **Mutaciones directas**: Actualiza tu estado de forma natural con asignaciones directas de propiedades

## 🚀 Ejemplo completo

Aquí tienes un ejemplo completo con varios stores y handlers:

```tsx
import { useJods } from "jods/remix";
import { todoStore, uiStore } from "~/stores";

function TodoApp() {
  const { stores, actions, loaderData } = useJods([todoStore, uiStore], {
    todos: ["add", "delete", "toggle"],
    ui: ["setTheme", "toggleSidebar"],
  });

  // Ejemplo de manipulación directa de propiedades del store
  const toggleDarkMode = () => {
    // Mutación directa de propiedades del store
    stores.ui.theme = stores.ui.theme === "dark" ? "light" : "dark";

    // También puedes mutar directamente propiedades anidadas o arrays
    if (stores.ui.recentThemes) {
      stores.ui.recentThemes.push(stores.ui.theme);
    }
  };

  // Usar el acceso directo al store para lógica condicional
  const isNewUser = stores.todos.items.length === 0;
  const showWelcome = isNewUser && !stores.ui.welcomeDismissed;

  return (
    <div className={stores.ui.theme}>
      <header>
        <h1>{loaderData.title}</h1>
        {showWelcome && (
          <div className="welcome-banner">
            <h2>Welcome to your Todo List!</h2>
            <button onClick={() => (stores.ui.welcomeDismissed = true)}>
              Got it
            </button>
          </div>
        )}
        <button onClick={toggleDarkMode}>
          Switch to {stores.ui.theme === "dark" ? "Light" : "Dark"} Mode
        </button>
        <actions.ui.toggleSidebar.Form>
          <button type="submit">
            {stores.ui.sidebarOpen ? "Close" : "Open"} Sidebar
          </button>
        </actions.ui.toggleSidebar.Form>
      </header>

      <main>
        <ul>
          {stores.todos.items.map((todo) => (
            <li key={todo.id} className={todo.completed ? "completed" : ""}>
              {todo.text}
              <div className="actions">
                <actions.todos.toggle.Form>
                  <input type="hidden" name="id" value={todo.id} />
                  <button type="submit">
                    {todo.completed ? "Mark Incomplete" : "Mark Complete"}
                  </button>
                </actions.todos.toggle.Form>

                <actions.todos.delete.Form>
                  <input type="hidden" name="id" value={todo.id} />
                  <button type="submit">Delete</button>
                </actions.todos.delete.Form>
              </div>
            </li>
          ))}
        </ul>

        <actions.todos.add.Form>
          <input name="text" placeholder="Add a new todo..." />
          <button type="submit">Add</button>
        </actions.todos.add.Form>
      </main>

      <footer>
        <actions.ui.setTheme.Form>
          <select name="theme" defaultValue={stores.ui.theme}>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
            <option value="system">System</option>
          </select>
          <button type="submit">Change Theme</button>
        </actions.ui.setTheme.Form>
      </footer>
    </div>
  );
}
```

## 🤔 Espera, ¿acabamos de...?

_"¿Acabo de dejar obsoletos los formularios para las actualizaciones del lado del cliente? 🤦 Los datos se sincronizan de vuelta al store principal de todos modos... Formularios o mutaciones directas, ¡jods lo gestiona todo!"_

Con jods obtienes lo mejor de ambos mundos 🙌: envíos de formularios del lado del servidor para cambios de datos permanentes y mutaciones directas del lado del cliente para actualizaciones de UI receptivas. Las mutaciones directas te dan esa sensación reactiva inmediata 🤷, mientras que los formularios se encargan del trabajo pesado de la persistencia en el servidor. ¡Usa lo que encaje con tus necesidades en cada momento! 🙇

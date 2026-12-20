---
sidebar_position: 2
title: "useJods - Le hook unifié"
description: "Combinez l'accès aux données du store et les handlers de formulaires dans un seul hook élégant"
---

# useJods

Le moyen unifié d'accéder aux données et actions jods dans les applications Remix.

## 🤯 Magie des mutations directes : la façon jods !

Lorsque vous travaillez avec jods dans des applications Remix, vous avez généralement besoin de deux choses :

1. Accès aux données réactives de votre store
2. Handlers de formulaires pour mettre à jour vos données

Le hook `useJods` fournit une API propre et unifiée pour les deux, avec un puissant modèle de mutation directe qui changera votre façon de penser la gestion d'état :

```tsx
// Plusieurs stores avec mutation directe
import { useJods } from "jods/remix";

const { stores, actions } = useJods([userStore, todoStore], {
  user: ["updateProfile"],
  todos: ["addTodo"],
});

// Accéder à l'état de différents stores
console.log(stores.user.name);
console.log(stores.todos.items);

// Muter directement les propriétés (la façon jods !)
stores.user.name = "New Name"; // Pas setState()
stores.todos.items.push(newTodo); // Mutation directe de tableau
stores.todos.completed = !stores.todos.completed; // Basculer un booléen
```

Cette approche unifiée remplace plusieurs hooks séparés par une API élégante :

```tsx
// Approche unifiée
import { useJods } from "jods/remix";
import todoStore from "todos.jods";

function TodoPage() {
  // Obtenir à la fois les données du store et les actions en un seul appel de hook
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

## 👴 L'ancienne façon : plusieurs hooks et plus de code

Ceci remplace l'approche précédente qui nécessitait plusieurs hooks séparés :

```tsx
// Approche précédente
import { useJodsStore, useJodsForm } from "jods/remix";

function TodoPage() {
  // Accéder aux données du store
  const todoData = useJodsStore(todoStore);
  // Obtenir les données du loader séparément
  const loaderData = useLoaderData();

  // Accéder aux handlers de formulaire séparément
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

## 📚 Référence de l'API

### 🔄 Utilisation de base

```tsx
const { stores, actions, loaderData } = useJods(store, handlers?);
```

- `store` : Un store jods ou un tableau de stores
- `handlers` : Facultatif. Un nom de handler, un tableau de noms de handlers, ou un mapping des noms de stores vers les noms de handlers
- Retourne :
  - `stores` : Objet(s) store enrichi(s) avec l'état réactif et les méthodes d'origine
  - `actions` : Handlers de formulaires et autres actions
  - `loaderData` : Données du loader de la route

### 🔍 Exemples avec un seul store

**Avec un seul handler :**

```tsx
const { stores, actions } = useJods(todoStore, "addTodo");

// Utilisez stores.items pour accéder aux données du store
// Utilisez stores.setState pour appeler les méthodes d'origine du store
// Utilisez actions.addTodo.Form pour le formulaire
```

**Avec plusieurs handlers :**

```tsx
const { stores, actions } = useJods(todoStore, [
  "addTodo",
  "deleteTodo",
  "toggleTodo",
]);

// Accéder à tous les formulaires via actions.addTodo, actions.deleteTodo, etc.
```

### 🔀 Plusieurs stores

Lorsque vous travaillez avec plusieurs stores, vous pouvez préciser les handlers pour chaque store :

```tsx
const { stores, actions } = useJods([userStore, todoStore], {
  user: ["updateProfile", "changePassword"],
  todos: ["addTodo", "deleteTodo"],
});

// Accéder aux données et méthodes via stores.user et stores.todos
// Exemple : stores.user.name, stores.todos.items
// Exemple : stores.user.setState({ name: "New Name" })
// Accéder aux formulaires via actions.user.updateProfile.Form, actions.todos.addTodo.Form, etc.
```

## 🔌 Intégration avec les loaders

Le hook `useJods` vous donne automatiquement accès aux données du loader :

```tsx
// Dans votre loader
export const loader = withJods([todoStore], async () => {
  return { title: "Todo List" };
});

// Dans votre composant
function TodoPage() {
  const { stores, actions, loaderData } = useJods(todoStore, "addTodo");

  return (
    <>
      <h1>{loaderData.title}</h1>
      {/* Reste du composant */}
    </>
  );
}
```

## ⚡ Fonctionnalité enrichie du store

L'objet `stores` retourné par `useJods` combine l'état réactif avec toutes les méthodes du store d'origine :

```tsx
const { stores } = useJods(todoStore);

// Accéder à l'état réactif
console.log(stores.items);

// Appeler les méthodes d'origine du store
stores.setState({ items: [...stores.items, newItem] });

// Ou utiliser des mutations directes
stores.items.push(newItem); // Mutation directe de tableau
stores.theme = "dark"; // Affectation directe de propriété
```

Cela signifie que vous n'avez pas besoin de conserver une référence à la fois au store d'origine et à son état : tout est disponible au même endroit.

### 🪄 Mutations directes

L'une des fonctionnalités les plus puissantes de jods est la capacité de muter directement les propriétés de votre store :

```tsx
const { stores } = useJods([userStore, todoStore]);

// Assigner directement des valeurs primitives
stores.user.name = "New Name";
stores.user.isAdmin = true;

// Muter directement des tableaux
stores.todos.items.push({ id: "new", text: "New todo", completed: false });
stores.todos.items.splice(2, 1); // Retirer un élément

// Muter directement des objets imbriqués
stores.user.preferences.theme = "dark";
stores.user.preferences.notifications = false;

// Basculer des valeurs booléennes
stores.ui.sidebarOpen = !stores.ui.sidebarOpen;
```

Contrairement aux solutions traditionnelles de gestion d'état React qui exigent des mises à jour immuables avec `setState`, jods suit automatiquement ces mutations et déclenche des rerenders selon les besoins. Cela vous donne un modèle de programmation plus naturel tout en conservant tous les avantages de la réactivité.

## 🎯 Pourquoi utiliser cette approche ?

1. 📉 **Moins de boilerplate** : Combinez plusieurs appels de hooks en un seul
2. 💪 **Objets store enrichis** : Obtenez l'état réactif et les méthodes du store au même endroit
3. 🛡️ **Sécurité de types** : Entièrement typé avec TypeScript
4. 📈 **Meilleure scalabilité** : Ajoutez facilement plus de handlers sans encombrer votre composant
5. 🔄 **Accès unifié** : Obtenez les données du loader à côté des données du store au même endroit
6. ✏️ **Mutations directes** : Mettez à jour votre état naturellement avec des affectations directes de propriétés

## 🚀 Exemple complet

Voici un exemple complet avec plusieurs stores et handlers :

```tsx
import { useJods } from "jods/remix";
import { todoStore, uiStore } from "~/stores";

function TodoApp() {
  const { stores, actions, loaderData } = useJods([todoStore, uiStore], {
    todos: ["add", "delete", "toggle"],
    ui: ["setTheme", "toggleSidebar"],
  });

  // Exemple de manipulation directe des propriétés du store
  const toggleDarkMode = () => {
    // Mutation directe des propriétés du store
    stores.ui.theme = stores.ui.theme === "dark" ? "light" : "dark";

    // Vous pouvez aussi muter directement des propriétés imbriquées ou des tableaux
    if (stores.ui.recentThemes) {
      stores.ui.recentThemes.push(stores.ui.theme);
    }
  };

  // Utiliser l'accès direct au store pour la logique conditionnelle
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

## 🤔 Attendez, venons-nous de... ?

_"Ai-je simplement rendu les formulaires obsolètes pour les mises à jour côté client ? 🤦 Les données se synchronisent de toute façon vers le store principal... Formulaires ou mutations directes, jods gère tout !"_

Avec jods, vous avez le meilleur des deux mondes 🙌 : soumissions de formulaires côté serveur pour les changements de données permanents et mutations directes côté client pour des mises à jour d'UI réactives. Les mutations directes vous donnent cette sensation réactive immédiate 🤷, tandis que les formulaires prennent en charge le travail lourd de la persistance serveur. Utilisez ce qui correspond à vos besoins du moment ! 🙇

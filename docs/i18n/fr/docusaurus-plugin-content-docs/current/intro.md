---
sidebar_position: 1
---

# 🐿️ 🦆 Introduction à jods

**jods est une abstraction de Web Components avec un vrai store.** Votre état est un objet JavaScript ordinaire. Modifiez-le, et chaque composant qui l'affiche se met à jour.

Une liste de tâches partagée. Elle est enregistrée sur l'appareil, marche hors ligne, est en direct pour tout le monde, et l'annulation ne reprend que ce qui a été fait sur cette page.

`page.js`

```js
import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { history } from "jods/history";
import { html } from "jods/html";
import { persist, sync } from "jods/live";

const list = store({
  todos: [],
  left: computed(() => list.todos.filter(todo => !todo.done).length),
});
const mine = history(list);
persist(list, "list"); // on this device: after a reload, in other tabs, offline
const server = sync(list, "/live"); // everybody else

class TodoApp extends JodsElement {
  add(event) {
    list.todos.push({ id: crypto.randomUUID(), text: event.target.text.value, done: false });
    event.target.reset();
  }
  render() {
    return html`
      <form @submit=${this.add}>
        <label>New todo <input name="text" autocomplete="off" required /></label>
      </form>
      <ul>
        ${list.todos.map(
          todo => html`<li key=${todo.id}>
            <input type="checkbox" .checked=${todo.done} @change=${() => todo.done = !todo.done} />
            <input .value=${todo.text} @input=${event => todo.text = event.target.value} />
            <button @click=${() => list.todos.splice(list.todos.indexOf(todo), 1)}>Remove</button>
          </li>`
        )}
      </ul>
      <p>${list.left} left</p>
      <button ?disabled=${!mine.canUndo} @click=${mine.undo}>Undo</button>
      <button ?disabled=${!mine.canRedo} @click=${mine.redo}>Redo</button>
      <p>${server.open ? "Online" : "Offline"}${server.waiting ? `, ${server.waiting} not sent yet` : ""}</p>
    `;
  }
}
TodoApp.define("todo-app"); // <todo-app></todo-app>
```

```html
<todo-app></todo-app>
```

`server.js`, dans Node, avec `express` et `ws` depuis npm

```js
import express from "express";
import { WebSocketServer } from "ws";
import { store } from "jods";
import { persist, serve } from "jods/live/server";

const list = store({ todos: [] });
persist(list, "list.jsonl"); // before the first page connects

const server = express().use(express.static("public")).listen(3000);
new WebSocketServer({ server, path: "/live" }).on("connection", socket => serve(list, socket));
```

Si la page vient d'ailleurs, par exemple de Vite : `sync(list, "ws://localhost:3000/live")`.

C'est une application complète. Ajoutez une tâche, et seule la liste change. Il n'y a ni actions, ni reducers, ni setters à apprendre, et vous n'avez ni abonnement à gérer, ni nettoyage à faire. Le balisage est `jods/html`. Pour un paquet plus petit, `jods/h` écrit la même page avec `h()`. `jods/element` est la classe sous les deux.

## Installation

```bash
npm install jods
```

Pour l'essayer dans un vrai projet, suivez le [démarrage rapide](./tutorials/quickstart). Il prend 5 à 10 minutes.

**Navigateurs :** Chrome et Edge 93, Firefox 92, Safari 15.4, ou plus récents. Le CSS dans `static styles` demande Firefox 101 ou Safari 16.4. **Node :** 18 ou plus récent.

## Des valeurs qui dépendent d'autres valeurs

`left` est un `computed()` dans le store. Lisez `list.left` comme n'importe quelle autre clé.

```js
list.todos.push({ id: crypto.randomUUID(), text: "milk", done: false });
list.left; // 1
list.todos[0].done = true;
list.left; // 0
```

Utilisez-le dans `render()` comme n'importe quelle valeur. Un `computed()` se met à jour seul, et ne s'exécute de nouveau que si quelque chose qu'il lit a changé.

En TypeScript, mettez-le dans le store dès le départ, avec un type de retour : `left: computed((): number => ...)`. Donnez aussi son type à une liste vide : `todos: [] as Todo[]`. Un getter (`get left()`) marche aussi, mais s'exécute à nouveau à chaque lecture. `computed()` garde son résultat.

## Vous utilisez déjà React ou Preact ?

Utilisez seulement le store. Vous pourrez ensuite passer les composants un par un, ou pas du tout :

```jsx
// or from "jods/preact"
import { useJods } from "jods/react";

function TodoLeft() {
  const { left } = useJods(list);
  return <p>{left} left</p>;
}
```

Le composant se redessine quand quelque chose qu'il a lu change.

## Faire plus avec le même objet

```js
import { json, onUpdate } from "jods";

// Runs now, and after every change
onUpdate(list, () => {
  console.log(list.left);
});

// { todos: [...], left: 0 }
json(list);
```

`persist()`, `sync()` et `history()` sont déjà dans l'application ci-dessus. Chaque extra s'importe séparément, vous n'envoyez donc que ce que vous utilisez :

| Vous voulez | Utilisez |
| --- | --- |
| Créer des composants sans framework | [`jods/html`](./guides/web-components), puis [`jods/h`](./guides/web-components#when-to-use-which), puis [`jods/element`](./guides/web-components) |
| Utiliser React, Preact, Remix ou React Router | [Intégrations frameworks](./guides/framework-integrations) |
| Annuler et rétablir | [`jods/history`](./time-travel-debugging) |
| Garder l'état après un rechargement, dans chaque onglet | [`jods/live`](./guides/save-and-share) |
| Le partager entre personnes | [`jods/live`](./guides/save-and-share#with-everybody-else) |
| Afficher les données dès qu'elles arrivent | [`jods/stream`](./streaming) |
| Traduire votre application | [`jods/i18n`](./i18n) |

Le cœur n'a aucune dépendance. Voir les [tailles exactes](./bundle-size).

## Ensuite

- [⚡ Démarrage rapide : un compteur de glands](./tutorials/quickstart) (5-10 minutes)
- [🌀 L'idée derrière jods](./dynamics-system), en un exemple
- [🧩 Organiser votre état](./guides/complex-state-patterns) quand l'application grandit
- [⚡ Quel outil choisir](./guides/performance-best-practices), sur une page
- [🧠 Créer un portail de chat LLM](./tutorials/llm-portal) (30 minutes)

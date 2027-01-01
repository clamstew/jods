---
sidebar_position: 1
---

# 🐿️ 🦆 Introduction à jods

**jods est une abstraction de Web Components avec un vrai store.** Votre état est un objet JavaScript ordinaire. Modifiez-le, et chaque composant qui l'affiche se met à jour.

Une liste de tâches. Elle est enregistrée sur l'appareil, et l'annulation ne reprend que ce qui a été fait sur cette page.

`page.js`

```js
import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { h } from "jods/h";
import { reconcileList } from "jods/list";
import { history } from "jods/history";
import { persist } from "jods/live";

const todos = store({
  items: [],
  left: computed(() => todos.items.filter(todo => !todo.done).length),
});
persist(todos, "todos");
const todosHistory = history(todos);

// What someone is typing: its own store, so it is not saved and makes no undo steps.
const form = store({ text: "" });

function add() {
  const text = form.text.trim();
  if (!text) return;
  todos.items.push({ id: crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2), text, done: false });
  form.text = "";
}

class TodoApp extends JodsElement {
  field = h("input", { oninput: event => form.text = event.target.value, onkeydown: event => event.key === "Enter" && add() });
  list = h("ul");
  left = h("p");
  undo = h("button", { type: "button", onclick: () => todosHistory.undo() }, "Undo");
  redo = h("button", { type: "button", onclick: () => todosHistory.redo() }, "Redo");
  build(root) {
    root.append(this.field, h("button", { type: "button", onclick: add }, "Add"), this.list, this.left, this.undo, this.redo);
  }
  render() {
    this.field.value = form.text;
    reconcileList(this.list, todos.items, todo => todo.id, (todo, _i, li = h("li")) => {
      li.replaceChildren(
        h("label", null, h("input", { type: "checkbox", ".checked": todo.done, onchange: () => todo.done = !todo.done }), " ", todo.text),
        h("button", { type: "button", onclick: () => todos.items = todos.items.filter(item => item.id !== todo.id) }, "Remove"),
      );
      return li;
    });
    this.left.textContent = todos.left + " left";
    this.undo.disabled = !todosHistory.canUndo;
    this.redo.disabled = !todosHistory.canRedo;
  }
}
TodoApp.define("todo-app");
```

```html
<todo-app></todo-app>
```

C'est une application complète. Ajoutez une tâche, et seule la liste change. Il n'y a ni actions, ni reducers, ni setters à apprendre, et vous n'avez ni abonnement à gérer, ni nettoyage à faire. Le balisage est `jods/h`. `jods/html` écrit la même page avec des modèles. `jods/element` est la classe sous les deux. Pour partager la liste avec d'autres personnes, ajoutez `sync()` de `jods/live`.

`crypto.randomUUID()` demande HTTPS ou localhost, et un environnement récent. Sinon : `Math.random().toString(36).slice(2)`.

## Installation

```bash
npm install jods
```

Pour l'essayer dans un vrai projet, suivez le [démarrage rapide](./tutorials/quickstart). Il prend 5 à 10 minutes.

**Navigateurs :** Chrome et Edge 93, Firefox 92, Safari 15.4, ou plus récents. Le CSS dans `static styles` demande Firefox 101 ou Safari 16.4. **Node :** 18 ou plus récent. `crypto.randomUUID()` demande HTTPS ou localhost.

## Des valeurs qui dépendent d'autres valeurs

`left` est un `computed()` dans le store. Lisez `todos.left` comme n'importe quelle autre clé.

```js
todos.items.push({ id: crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2), text: "milk", done: false });
todos.left; // 1
todos.items[0].done = true;
todos.left; // 0
```

Utilisez-le dans `render()` comme n'importe quelle valeur. Un `computed()` se met à jour seul, et ne s'exécute de nouveau que si quelque chose qu'il lit a changé.

En TypeScript, mettez-le dans le store dès le départ, avec un type de retour : `left: computed((): number => ...)`. Donnez aussi son type à une liste vide : `items: [] as Todo[]`. Un getter (`get left()`) marche aussi, mais s'exécute à nouveau à chaque lecture. `computed()` garde son résultat.

## Vous utilisez déjà React ou Preact ?

Utilisez seulement le store. Vous pourrez ensuite passer les composants un par un, ou pas du tout :

```jsx
// or from "jods/preact"
import { useJods } from "jods/react";

function TodoLeft() {
  const { left } = useJods(todos);
  return <p>{left} left</p>;
}
```

Le composant se redessine quand quelque chose qu'il a lu change.

## Faire plus avec le même objet

```js
import { json, onUpdate } from "jods";

// Runs now, and after every change
onUpdate(todos, () => {
  console.log(todos.left);
});

// { items: [...], left: 0 }
json(todos);
```

`persist()` et `history()` sont déjà dans l'application ci-dessus. Chaque extra s'importe séparément, vous n'envoyez donc que ce que vous utilisez :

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

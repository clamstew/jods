# 🐿️ 🦆 Introduction à jods

> **jods est une abstraction de Web Components avec un vrai store.** Votre état est un objet JavaScript ordinaire. Modifiez-le, et chaque composant qui l'affiche se met à jour.

Une liste de tâches. Elle est enregistrée sur l'appareil, et l'annulation ne reprend que ce qui a été fait sur cette page.

`page.js`

```js
import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { history } from "jods/history";
import { persist } from "jods/live";

const todos = store({
  items: [],
  left: computed(
    () =>
      todos.items.filter(
        (todo) => !todo.done,
      ).length,
  ),
});
persist(todos, "todos");
const todosHistory = history(todos);

// What someone is typing: its own
// store, so it is not saved and
// makes no undo steps.
const form = store({ text: "" });

function add() {
  const text = form.text.trim();
  if (!text) return;
  const id = crypto.randomUUID
    ? crypto.randomUUID()
    : Math.random()
        .toString(36)
        .slice(2);
  todos.items.push({
    id,
    text,
    done: false,
  });
  form.text = "";
}

class TodoApp extends JodsElement {
  render() {
    return html`
      <input
        .value=${form.text}
        @input=${(event) =>
          (form.text =
            event.target.value)}
        @keydown=${(event) =>
          event.key === "Enter" &&
          add()}
      />
      <button
        type="button"
        @click=${add}
      >Add</button>
      <ul>
        ${todos.items.map(
          (todo) => html`
            <li key=${todo.id}>
              <label>
                <input
                  type="checkbox"
                  .checked=${todo.done}
                  @change=${() =>
                    (todo.done =
                      !todo.done)}
                />
                ${todo.text}
              </label>
              <button
                type="button"
                @click=${() =>
                  (todos.items =
                    todos.items.filter(
                      (item) =>
                        item.id !==
                        todo.id,
                    ))}
              >Remove</button>
            </li>
          `,
        )}
      </ul>
      <p>${todos.left} left</p>
      <button
        type="button"
        ?disabled=${
          !todosHistory.canUndo
        }
        @click=${todosHistory.undo}
      >Undo</button>
      <button
        type="button"
        ?disabled=${
          !todosHistory.canRedo
        }
        @click=${todosHistory.redo}
      >Redo</button>
    `;
  }
}
TodoApp.define("todo-app");
```

```html
<todo-app></todo-app>
```

C'est une application complète. Ajoutez une tâche, et la liste, le compte et Annuler changent. Il n'y a ni actions, ni reducers, ni setters à apprendre, et vous n'avez ni abonnement à gérer, ni nettoyage à faire. Le balisage est `jods/html`. Pour un paquet plus petit, [`jods/h`](https://jods.run/fr/guides/web-components.md#when-to-use-which) écrit la même page avec `h()`. `jods/element` est la classe sous les deux. Pour partager la liste avec d'autres personnes, ajoutez `sync()` de `jods/live`.

`crypto.randomUUID()` demande HTTPS ou localhost, et un environnement récent. Sinon : `Math.random().toString(36).slice(2)`.

## Installation

```bash
npm install jods
```

Pour l'essayer dans un vrai projet, suivez le [démarrage rapide](https://jods.run/fr/tutorials/quickstart.md). Il prend 5 à 10 minutes.

**Navigateurs :** Chrome et Edge 93, Firefox 92, Safari 15.4, ou plus récents. Le CSS dans `static styles` demande Firefox 101 ou Safari 16.4. **Node :** 18 ou plus récent. `crypto.randomUUID()` demande HTTPS ou localhost.

## Des valeurs qui dépendent d'autres valeurs

`left` est un `computed()` dans le store. Lisez `todos.left` comme n'importe quelle autre clé.

```js
const id = crypto.randomUUID
  ? crypto.randomUUID()
  : Math.random().toString(36).slice(2);
todos.items.push({
  id,
  text: "milk",
  done: false,
});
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
| Créer des composants sans framework | [`jods/html`](https://jods.run/fr/guides/web-components.md), puis [`jods/h`](https://jods.run/fr/guides/web-components.md#when-to-use-which), puis [`jods/element`](https://jods.run/fr/guides/web-components.md) |
| Utiliser React, Preact, Remix ou React Router | [Intégrations frameworks](https://jods.run/fr/guides/framework-integrations.md) |
| Annuler et rétablir | [`jods/history`](https://jods.run/fr/time-travel-debugging.md) |
| Garder l'état après un rechargement, dans chaque onglet | [`jods/live`](https://jods.run/fr/guides/save-and-share.md) |
| Le partager entre personnes | [`jods/live`](https://jods.run/fr/guides/save-and-share.md#with-everybody-else) |
| Afficher les données dès qu'elles arrivent | [`jods/stream`](https://jods.run/fr/streaming.md) |
| Traduire votre application | [`jods/i18n`](https://jods.run/fr/i18n.md) |

Le cœur n'a aucune dépendance. Voir les [tailles exactes](https://jods.run/fr/bundle-size.md).

## Ensuite

- [⚡ Démarrage rapide : un compteur de glands](https://jods.run/fr/tutorials/quickstart.md) (5-10 minutes)
- [🌀 L'idée derrière jods](https://jods.run/fr/dynamics-system.md), en un exemple
- [🧩 Organiser votre état](https://jods.run/fr/guides/complex-state-patterns.md) quand l'application grandit
- [⚡ Quel outil choisir](https://jods.run/fr/guides/performance-best-practices.md), sur une page
- [🧠 Créer un portail de chat LLM](https://jods.run/fr/tutorials/llm-portal.md) (30 minutes)

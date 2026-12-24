---
sidebar_position: 2
title: "useJods - Le hook unifié"
description: "Lire un store et obtenir ses formulaires avec un seul hook"
---

# useJods

Un seul hook vous donne l'état, les formulaires et les données du loader d'une route :

```tsx
import { useJods } from "jods/remix";
import { todoStore } from "~/jods/todos.jods";

export default function Todos() {
  const { stores, actions, loaderData } = useJods(todoStore, ["add", "remove"]);

  return (
    <>
      <h1>{loaderData.title}</h1>
      <ul>
        {stores.items.map((item: { id: string; text: string }) => (
          <li key={item.id}>
            {item.text}
            <actions.remove.Form>
              <input type="hidden" name="id" value={item.id} />
              <button type="submit">Remove</button>
            </actions.remove.Form>
          </li>
        ))}
      </ul>
      <actions.add.Form>
        <input name="text" />
        <button type="submit">Add</button>
      </actions.add.Form>
    </>
  );
}
```

- **`stores`** est l'état, pour la lecture.
- **`actions.add.Form`** envoie ses champs au gestionnaire `add`. Remix le fait sans recharger la page. À partir de la 4.6, un champ garde son texte après l'envoi du formulaire. Pour le vider à chaque nouvel élément, écrivez `<actions.add.Form key={stores.items.length}>`.
- **`actions.add.fetcher`** vous dit où cela en est : `fetcher.state` vaut `"idle"` quand rien n'est envoyé, et `fetcher.data` est ce que le dernier formulaire a retourné.
- **`loaderData`** est ce que le loader de cette route a retourné.

## Plusieurs stores {#-multiple-stores}

```tsx
const { stores, actions } = useJods([userStore, todoStore], {
  user: ["rename"],
  todos: ["add", "remove"],
});

stores.user.name;
<actions.todos.add.Form>…</actions.todos.add.Form>;
```

Les noms sont le `name` de chaque `defineStore()`, pas ceux de vos variables.

## Modifier l'état {#-direct-mutations}

**Pour garder un changement,** envoyez un formulaire. Le gestionnaire l'enregistre sur le serveur.

**Pour ce qui ne concerne que cette page,** comme un menu ouvert, écrivez dans le store du navigateur :

```tsx
<button onClick={() => uiStore.store.menuOpen = true}>Menu</button>
```

N'écrivez pas dans le `stores` du hook. `stores.name = "Pip"` ne change qu'une copie, et la page ne suit pas.

## Seulement l'état, ou seulement un formulaire

`useJodsStore(store)` retourne l'état, et `useJodsForm(store, "add")` retourne `{ Form, fetcher }`. C'est ce que `useJods` utilise en interne.

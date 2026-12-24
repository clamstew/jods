# Utiliser jods dans un framework

> Votre état est un store. Chaque framework a un hook qui le lit, et vous modifiez le store lui-même.

| Framework | Import |
| --- | --- |
| [React](#react-integration) | `useJods` de `jods/react` |
| [Preact](#preact-integration) | `useJods` de `jods/preact` |
| [React Router](#react-router-integration) avec loaders et actions | `jods/react-router` |
| [Remix](#remix-integration) | `jods/remix` |
| Vue, Svelte et les autres | [un composant](#other-frameworks), ou `onUpdate()` |

## React {#react-integration}

```tsx
import { computed, store } from "jods";
import { useJods } from "jods/react";

const user = store({
  first: "Pip",
  last: "Hazel",
  full: computed((): string => `${user.first} ${user.last}`),
});

export function Profile() {
  const { first, full } = useJods(user);
  return (
    <label>
      {full}
      <input
        value={first}
        onChange={event => user.first = event.target.value}
      />
    </label>
  );
}
```

- **Lisez dans le hook, écrivez dans le store.** `user.first = "Ash"` met la page à jour. Écrire dans ce que `useJods()` a retourné ne le fait pas.
- **Créez le store en dehors du composant.** À l'intérieur, chaque rendu en créerait un nouveau. Pour l'état d'un seul composant, `useState` suffit.
- **Le composant se rend à chaque changement de ce store,** même s'il n'affiche pas la valeur changée. Avec plusieurs petits stores, cela coûte peu.
- **`React.memo` et les listes :** `user.tags.push("new")` garde le même tableau, donc un enfant `memo` qui reçoit `tags` ne se rend pas. Passez-lui les valeurs qu'il affiche, ou donnez-lui son propre `useJods()`.

Pour enregistrer le store, voir [Persistance de l'état](https://jods.run/fr/state-persistence.md#framework-integration). React 16.8 ou plus récent.

## Preact {#preact-integration}

La même chose, depuis un autre import. Preact 10 ou plus récent.

```jsx
import { store } from "jods";
import { useJods } from "jods/preact";

const counter = store({ count: 0 });

export function Counter() {
  const { count } = useJods(counter);
  return <button onClick={() => counter.count++}>{count}</button>;
}
```

## React Router {#react-router-integration}

Vous utilisez React Router seulement pour les pages, sans loaders ? Alors `jods/react` suffit.

Avec des loaders et des actions, `jods/react-router` donne à un store un `loader`, des gestionnaires de formulaires et une vérification des données. Voir [React Router](https://jods.run/fr/react-router.md).

## Remix {#remix-integration}

La même chose pour Remix 2, depuis `jods/remix`. Voir [Remix](https://jods.run/fr/remix.md).

## Vue, Svelte et les autres {#other-frameworks}

Un [composant fait avec jods](https://jods.run/fr/guides/web-components.md) marche dans chacun d'eux comme une balise HTML normale. Pour lire un store dans les composants de votre framework, copiez les valeurs voulues quand elles changent :

```js
import { onUpdate, store } from "jods";

const counter = store({ count: 0 });

// À appeler quand votre composant démarre, et stop() quand il disparaît
const stop = onUpdate(counter, () => {
  show(counter.count);
});
```

## Sur un serveur {#on-a-server}

jods est fait pour le navigateur. Un store placé dans un module du serveur est partagé par tous les visiteurs : n'y mettez pas les données d'une personne. `defineStore` de `jods/react-router` et `jods/remix` en crée un nouveau pour chaque requête.

## Rien ne se met à jour ? {#troubleshooting}

1. Le composant lit le store directement, sans `useJods()`.
2. Le code écrit dans la valeur de `useJods()`, pas dans le store.
3. Le store est créé dans le composant.
4. Un enfant dans `React.memo` reçoit une liste modifiée sur place.

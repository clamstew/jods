# Utiliser jods dans un framework

> Votre état est un store. Chaque framework a un hook qui le lit, et vous modifiez le store lui-même.

| Framework | Import |
| --- | --- |
| [React](#react-integration) | `useJods` de `jods/react` |
| [Preact](#preact-integration) | `useJods` de `jods/preact` |
| [React Router et Remix](#react-router-integration) | `useJods` de `jods/react` |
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
- **Sélecteur optionnel :** `useJods(user, (s) => s.first)` ne se rend à nouveau que lorsque cette valeur change. Passez un troisième `isEqual` si vous renvoyez un nouvel objet ou tableau à chaque fois. Si un store contient un `user` imbriqué et que le sélecteur est `(s) => s.user`, une écriture sur place comme `user.age = 2` rend à nouveau le composant. Une écriture sur une clé sans rapport ne le fait pas.
- **Sans sélecteur, le composant ne se rend à nouveau que lorsqu'une valeur qu'il a lue a changé.** Les clés imbriquées suivent la même règle que `computed()` et `onUpdate()`. Lire `name` dans un objet imbriqué ne rend pas à nouveau quand une autre clé de cet objet change. Remplacer l'objet imbriqué le fait. Prendre l'objet imbriqué sans lire une clé à l'intérieur ne suit pas un changement à l'intérieur. Une écriture sur une autre clé de premier niveau ne le rend pas.
- **Listes de clés.** `Object.keys()`, `in` et un spread suivent les clés ajoutées ou supprimées. L'ajout ou la suppression d'une clé Symbol compte aussi. Une nouvelle valeur sous une clé Symbol existante ne compte pas, car jods ne suit pas [les valeurs sous des clés Symbol](https://jods.run/fr/api-reference.md#store).
- **Chaque changement.** Avec `const state = useJods(user)`, appeler `state.getState()` pendant le rendu rend à nouveau après toute écriture, y compris imbriquée. Ne l'utilisez que si vous voulez un nouveau rendu à chaque changement. `JSON.stringify(state)` rend à nouveau pour les mêmes changements, mais il est plus lent sur les gros stores. `state.getState()` passe le contrôle TypeScript, donc utilisez `getState()` aussi en TypeScript.
- **Seulement pendant le rendu.** Une lecture dans un effet ou un gestionnaire de clic n'ajoute pas de clé suivie.
- **`React.memo` et les listes :** `user.tags.push("new")` garde le même tableau, donc un enfant `memo` qui reçoit `tags` ne se rend pas. Passez-lui les valeurs qu'il affiche, ou donnez-lui son propre `useJods()` avec un sélecteur.

Pour enregistrer le store, voir [Persistance de l'état](https://jods.run/fr/state-persistence.md#framework-integration). React 18 ou plus récent (`useSyncExternalStore` depuis `"react"`).

## Preact {#preact-integration}

`useJods` de `jods/preact` lit le store comme `useJods` de React sans sélecteur. Le composant se rend à nouveau lorsqu'une valeur qu'il a lue a changé. Les clés imbriquées, les listes de clés, `getState()` et `JSON.stringify()` suivent les mêmes règles. Seules les lectures pendant le rendu comptent. Il n'y a pas de sélecteur. Preact 10 ou plus récent.

```jsx
import { store } from "jods";
import { useJods } from "jods/preact";

const counter = store({ count: 0 });

export function Counter() {
  const { count } = useJods(counter);
  return <button onClick={() => counter.count++}>{count}</button>;
}
```

## React Router et Remix {#react-router-integration}

`useJods()` de `jods/react` y marche comme dans toute application React. Les données de votre serveur passent par les loaders et les actions, sans jods. Voir [React Router et Remix](https://jods.run/fr/guides/remix-react-router.md) pour un formulaire avec brouillon et un store pour plusieurs pages.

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

jods est fait pour le navigateur. Un store placé dans un module du serveur est partagé par tous les visiteurs : n'y mettez pas les données d'une personne. [Dans React Router et Remix](https://jods.run/fr/guides/remix-react-router.md#server)

## Rien ne se met à jour ? {#troubleshooting}

1. Le composant lit le store directement, sans `useJods()`.
2. Le code écrit dans la valeur de `useJods()`, pas dans le store.
3. Le store est créé dans le composant.
4. Un enfant dans `React.memo` reçoit une liste modifiée sur place.

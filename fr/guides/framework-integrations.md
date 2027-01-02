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

- **Lisez dans le hook, écrivez dans le store.** `user.first = "Ash"` met la page à jour. Écrire dans ce que `useJods()` a retourné fait la même chose, mais on ne voit plus que c'est le store qui change.
- **Créez le store en dehors du composant.** À l'intérieur, chaque rendu en créerait un nouveau. Pour l'état d'un seul composant, `useState` suffit.
- **Sélecteur optionnel :** `useJods(user, (s) => s.first)` ne se rend à nouveau que lorsque cette valeur change. Il peut renvoyer un nouvel objet ou tableau à chaque fois : c'est le contenu qui est comparé. Un troisième argument, `isEqual`, peut en tenir davantage pour égaux. Si un store contient un `user` imbriqué et que le sélecteur est `(s) => s.user`, une écriture sur place comme `user.age = 2` rend à nouveau le composant. Une écriture sur une clé sans rapport ne le fait pas.
- **Sans sélecteur, le composant ne se rend à nouveau que lorsqu'une valeur qu'il a lue a changé.** Les clés imbriquées suivent la même règle que `computed()` et `onUpdate()`. Lire `name` dans un objet imbriqué ne rend pas à nouveau quand une autre clé de cet objet change. Remplacer l'objet imbriqué le fait. Prendre l'objet imbriqué sans lire une clé à l'intérieur ne suit pas un changement à l'intérieur. Une écriture sur une autre clé de premier niveau ne le rend pas.
- **Listes de clés.** `Object.keys()`, `in` et un spread suivent les clés string ajoutées ou supprimées. Les clés Symbol ne comptent pas. Voir [Clés Symbol](https://jods.run/fr/api-reference.md#store).
- **Chaque changement.** Avec `const state = useJods(user)`, `json(state)` lit tout, donc le composant se rend à nouveau après tout changement, même imbriqué. Ne l'utilisez que si c'est ce que vous voulez.
- **Seulement pendant le rendu.** Une lecture dans un effet ou un gestionnaire de clic n'ajoute pas de clé suivie.
- **`React.memo` et les effets :** `useJods(user)` donne les mêmes objets et les mêmes listes jusqu'à ce que change quelque chose que le composant lit. Un effet avec `[tags]` peut donc changer l'état, et un enfant `memo` qui reçoit `tags` ne se dessine qu'après un changement. Alors tous sont nouveaux, même ceux où rien n'a changé. Utilisez un sélecteur pour ce que seul l'effet lit, ou si l'effet change ce que lit son composant : `useJods(user, u => u.tags)` donne la même liste jusqu'à ce que quelque chose y change.

Pour enregistrer le store, appelez [`persist()`](https://jods.run/fr/guides/save-and-share.md) à côté de lui. React 18 ou plus récent (`useSyncExternalStore` depuis `"react"`).

## Preact {#preact-integration}

`useJods` de `jods/preact` lit le store comme `useJods` de React sans sélecteur. Le composant se rend à nouveau lorsqu'une valeur qu'il a lue a changé. Les clés imbriquées, les listes de clés, `json()` et `JSON.stringify()` suivent les mêmes règles. Seules les lectures pendant le rendu comptent. Il n'y a pas de sélecteur. Preact 10 ou plus récent.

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
2. Le store est créé dans le composant.
3. Un enfant se rend plus tard de lui-même, et lit alors quelque chose de nouveau dans une ligne reçue en prop : il ouvre des détails avec un `useState`, il arrive avec `lazy()`, ou une liste ne rend que les lignes visibles. Donnez à cet enfant son propre `useJods()`.
4. Une ligne est gardée dans `useState`. C'est celle d'un rendu précédent. Gardez son id, et cherchez la ligne dans ce que renvoie `useJods()`.

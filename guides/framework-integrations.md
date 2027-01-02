# Use jods in a framework

> Your state is one store. Each framework gets a hook that reads it, and you change the store itself.

| Framework | Import |
| --- | --- |
| [React](#react-integration) | `useJods` from `jods/react` |
| [Preact](#preact-integration) | `useJods` from `jods/preact` |
| [React Router and Remix](#react-router-integration) | `useJods` from `jods/react` |
| Vue, Svelte and others | [a component](#other-frameworks), or `onUpdate()` |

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

- **Read from the hook, write to the store.** `user.first = "Ash"` updates the page. Writing to what `useJods()` returned does the same, but then nobody sees that the store changes.
- **Make the store outside the component.** Inside, each render would make a new one. For state of one component, `useState` is enough.
- **Optional selector:** `useJods(user, (s) => s.first)` re-renders only when that value changes. It may return a new object or array each time: what is inside is compared. A third argument, `isEqual`, can call more things equal. If a store holds a nested `user` and the selector is `(s) => s.user`, an in-place write such as `user.age = 2` re-renders the component. A write to an unrelated key does not.
- **Without a selector, the component re-renders when a value it read has changed.** Nested keys follow the same rule as `computed()` and `onUpdate()`. Reading `name` inside a nested object does not re-render when another key of that object changes. Replacing the nested object does. Taking the nested object without reading a key inside it does not follow an in-place write. A write to another top-level key does not re-render.
- **Key lists.** `Object.keys()`, `in`, and a spread follow string keys that are added or deleted. Symbol keys do not count. See [Symbol keys](https://jods.run/api-reference.md#store).
- **Every change.** With `const state = useJods(user)`, `json(state)` reads everything, so the component re-renders after any change, nested ones too. Use it only when you want that.
- **Only during render.** A read in an effect or a click handler does not add a tracked key.
- **`React.memo` and effects:** `useJods(user)` gives the same objects and lists until something changes that the component reads. So an effect with `[tags]` can set state, and a `memo` child that gets `tags` draws only after a change. Then all of them are new, also those in which nothing changed. Use a selector for what only the effect reads, or if the effect changes what its component reads: `useJods(user, u => u.tags)` gives the same list until something in it changes.

To save the store, call [`persist()`](https://jods.run/guides/save-and-share.md) next to it. React 18 or later (`useSyncExternalStore` from `"react"`).

## Preact {#preact-integration}

`useJods` from `jods/preact` reads the store the same way as React `useJods` without a selector. The component re-renders when a value it read has changed. Nested keys, key lists, `json()`, and `JSON.stringify()` follow the same rules. Only reads during render count. There is no selector. Preact 10 or later.

```jsx
import { store } from "jods";
import { useJods } from "jods/preact";

const counter = store({ count: 0 });

export function Counter() {
  const { count } = useJods(counter);
  return <button onClick={() => counter.count++}>{count}</button>;
}
```

## React Router and Remix {#react-router-integration}

`useJods()` from `jods/react` works there as in any React app. Data from your server goes through loaders and actions, without jods. See [React Router and Remix](https://jods.run/guides/remix-react-router.md) for a form with a draft, and one store for several pages.

## Vue, Svelte and others {#other-frameworks}

A [component made with jods](https://jods.run/guides/web-components.md) works in any of them as a normal HTML tag. To read a store in your framework's own components, copy the values you need when they change:

```js
import { onUpdate, store } from "jods";

const counter = store({ count: 0 });

// Call this when your component starts, and stop() when it goes away
const stop = onUpdate(counter, () => {
  show(counter.count);
});
```

## On a server {#on-a-server}

jods is made for the browser. A store in a module on a server is shared by everyone who visits, so do not put one person's data into it. [In React Router and Remix](https://jods.run/guides/remix-react-router.md#server)

## It does not update? {#troubleshooting}

1. The component reads the store directly, without `useJods()`.
2. The store is made inside the component.
3. A child draws later on its own, and then reads something new of a row that it got as a prop: it opens details with a `useState`, it comes with `lazy()`, or a list draws only the rows in view. Give that child its own `useJods()`.
4. A row is kept in `useState`. It is the one of an earlier render. Keep its id, and look for the row in what `useJods()` returns.

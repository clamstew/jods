# Use jods in a framework

> Your state is one store. Each framework gets a hook that reads it, and you change the store itself.

| Framework | Import |
| --- | --- |
| [React](#react-integration) | `useJods` from `jods/react` |
| [Preact](#preact-integration) | `useJods` from `jods/preact` |
| [React Router](#react-router-integration) with loaders and actions | `jods/react-router` |
| [Remix](#remix-integration) | `jods/remix` |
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

- **Read from the hook, write to the store.** `user.first = "Ash"` updates the page. Writing to what `useJods()` returned does not.
- **Make the store outside the component.** Inside, each render would make a new one. For state of one component, `useState` is enough.
- **The component renders on every change to that store,** also when it does not show the changed value. Several small stores keep that cheap.
- **`React.memo` and lists:** `user.tags.push("new")` keeps the same array, so a `memo` child that gets `tags` does not render. Pass it the values it shows, or give it its own `useJods()`.

To save the store, see [State Persistence](https://jods.run/state-persistence.md#framework-integration). React 16.8 or later.

## Preact {#preact-integration}

The same, from another import. Preact 10 or later.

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

Do you use React Router only for the pages, without loaders? Then `jods/react` is all you need.

With loaders and actions, `jods/react-router` gives a store a `loader`, form handlers and a check of the data. See [React Router](https://jods.run/react-router.md).

## Remix {#remix-integration}

The same for Remix 2, from `jods/remix`. See [Remix](https://jods.run/remix.md).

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

jods is made for the browser. A store in a module on a server is shared by everyone who visits, so do not put one person's data into it. `defineStore` from `jods/react-router` and `jods/remix` makes a new one for each request.

## It does not update? {#troubleshooting}

1. The component reads the store directly, without `useJods()`.
2. The code writes to the value from `useJods()`, not to the store.
3. The store is made inside the component.
4. A child in `React.memo` gets a list that was changed in place.

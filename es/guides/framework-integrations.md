# Usa jods en un framework

> Tu estado es un store. Cada framework tiene un hook que lo lee, y tú cambias el propio store.

| Framework | Import |
| --- | --- |
| [React](#react-integration) | `useJods` de `jods/react` |
| [Preact](#preact-integration) | `useJods` de `jods/preact` |
| [React Router](#react-router-integration) con loaders y actions | `jods/react-router` |
| [Remix](#remix-integration) | `jods/remix` |
| Vue, Svelte y otros | [un componente](#other-frameworks), u `onUpdate()` |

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

- **Lee del hook, escribe en el store.** `user.first = "Ash"` actualiza la página. Escribir en lo que devolvió `useJods()` no lo hace.
- **Crea el store fuera del componente.** Dentro, cada render crearía uno nuevo. Para el estado de un solo componente basta `useState`.
- **El componente se renderiza con cada cambio de ese store,** aunque no muestre el valor que cambió. Con varios stores pequeños cuesta poco.
- **`React.memo` y las listas:** `user.tags.push("new")` mantiene el mismo array, así que un hijo con `memo` que recibe `tags` no se renderiza. Pásale los valores que muestra, o dale su propio `useJods()`.

Para guardar el store, mira [Persistencia del estado](https://jods.run/es/state-persistence.md#framework-integration). React 16.8 o posterior.

## Preact {#preact-integration}

Lo mismo, desde otro import. Preact 10 o posterior.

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

¿Usas React Router solo para las páginas, sin loaders? Entonces te basta con `jods/react`.

Con loaders y actions, `jods/react-router` da a un store un `loader`, manejadores de formularios y una comprobación de los datos. Mira [React Router](https://jods.run/es/react-router.md).

## Remix {#remix-integration}

Lo mismo para Remix 2, desde `jods/remix`. Mira [Remix](https://jods.run/es/remix.md).

## Vue, Svelte y otros {#other-frameworks}

Un [componente hecho con jods](https://jods.run/es/guides/web-components.md) funciona en todos ellos como una etiqueta HTML normal. Para leer un store en los componentes de tu framework, copia los valores que necesites cuando cambien:

```js
import { onUpdate, store } from "jods";

const counter = store({ count: 0 });

// Llama a esto cuando empiece tu componente, y a stop() cuando desaparezca
const stop = onUpdate(counter, () => {
  show(counter.count);
});
```

## En un servidor {#on-a-server}

jods está hecho para el navegador. Un store que vive en un módulo del servidor lo comparten todas las visitas, así que no pongas en él los datos de una persona. `defineStore` de `jods/react-router` y `jods/remix` crea uno nuevo para cada petición.

## ¿No se actualiza? {#troubleshooting}

1. El componente lee el store directamente, sin `useJods()`.
2. El código escribe en el valor de `useJods()`, no en el store.
3. El store se crea dentro del componente.
4. Un hijo con `React.memo` recibe una lista que se cambió en su sitio.

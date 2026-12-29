# Usa jods en un framework

> Tu estado es un store. Cada framework tiene un hook que lo lee, y tú cambias el propio store.

| Framework | Import |
| --- | --- |
| [React](#react-integration) | `useJods` de `jods/react` |
| [Preact](#preact-integration) | `useJods` de `jods/preact` |
| [React Router y Remix](#react-router-integration) | `useJods` de `jods/react` |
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
- **Selector opcional:** `useJods(user, (s) => s.first)` solo se renderiza de nuevo cuando ese valor cambia. Pasa un tercer `isEqual` si devuelves un objeto o array nuevo cada vez. Si un store tiene un `user` anidado y el selector es `(s) => s.user`, una escritura en su sitio como `user.age = 2` vuelve a renderizar el componente. Una escritura en una clave no relacionada no lo hace.
- **Sin selector, el componente solo se vuelve a renderizar cuando cambia un valor que leyó.** Las claves anidadas siguen la misma regla que `computed()` y `onUpdate()`. Leer `name` dentro de un objeto anidado no vuelve a renderizar cuando cambia otra clave de ese objeto. Reemplazar el objeto anidado sí. Tomar el objeto anidado sin leer una clave de dentro no sigue un cambio dentro de él. Un cambio en otra clave de primer nivel no lo renderiza.
- **Listas de claves.** `Object.keys()`, `in` y un spread siguen las claves que se añaden o se borran. Añadir o borrar una clave Symbol también cuenta. Un valor nuevo bajo una clave Symbol que ya existe no cuenta, porque jods no sigue [los valores bajo claves Symbol](https://jods.run/es/api-reference.md#store).
- **Cada cambio.** Con `const state = useJods(user)`, llamar a `state.getState()` durante el render vuelve a renderizar tras cualquier escritura, también las anidadas. Úsalo solo cuando quieras volver a renderizar con cada cambio. `JSON.stringify(state)` vuelve a renderizar con los mismos cambios, pero es más lento en stores grandes. `state.getState()` pasa la comprobación de TypeScript, así que usa `getState()` también en TypeScript.
- **Solo durante el render.** Una lectura en un efecto o en un manejador de clic no añade una clave seguida.
- **`React.memo` y las listas:** `user.tags.push("new")` mantiene el mismo array, así que un hijo con `memo` que recibe `tags` no se renderiza. Pásale los valores que muestra, o dale su propio `useJods()` con un selector.

Para guardar el store, mira [Persistencia del estado](https://jods.run/es/state-persistence.md#framework-integration). React 18 o posterior (`useSyncExternalStore` desde `"react"`).

## Preact {#preact-integration}

`useJods` de `jods/preact` lee el store igual que `useJods` de React sin selector. El componente se vuelve a renderizar cuando cambia un valor que leyó. Las claves anidadas, las listas de claves, `getState()` y `JSON.stringify()` siguen las mismas reglas. Solo cuentan las lecturas durante el render. No hay selector. Preact 10 o posterior.

```jsx
import { store } from "jods";
import { useJods } from "jods/preact";

const counter = store({ count: 0 });

export function Counter() {
  const { count } = useJods(counter);
  return <button onClick={() => counter.count++}>{count}</button>;
}
```

## React Router y Remix {#react-router-integration}

`useJods()` de `jods/react` funciona ahí como en cualquier aplicación de React. Los datos de tu servidor pasan por loaders y actions, sin jods. Mira [React Router y Remix](https://jods.run/es/guides/remix-react-router.md) para un formulario con borrador y un store para varias páginas.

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

jods está hecho para el navegador. Un store que vive en un módulo del servidor lo comparten todas las visitas, así que no pongas en él los datos de una persona. [En React Router y Remix](https://jods.run/es/guides/remix-react-router.md#server)

## ¿No se actualiza? {#troubleshooting}

1. El componente lee el store directamente, sin `useJods()`.
2. El código escribe en el valor de `useJods()`, no en el store.
3. El store se crea dentro del componente.
4. Un hijo con `React.memo` recibe una lista que se cambió en su sitio.

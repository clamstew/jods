# Integración con React Router

> `jods/react-router` conecta stores de jods a apps de [React Router](https://reactrouter.com) en modo framework: loaders, actions, hidratación del cliente y formularios fetcher.

Refleja la API existente de [`jods/remix`](https://jods.run/es/remix.md) contra el paquete `react-router` en lugar de `@remix-run/*`. **El soporte de Remix se mantiene** (`jods/remix` no se elimina ni queda obsoleto).

Discusión relacionada: [#27](https://github.com/clamstew/jods/issues/27) (SPA / React Router frente a Remix). Un auxiliar de configuración simplificado de una sola llamada se sigue por separado para Remix como [#28](https://github.com/clamstew/jods/issues/28) y aún no forma parte de esta entrada.

## Versiones soportadas

Peer opcional: **`react-router >= 7.0.0`**.

| Línea | Estado |
| --- | --- |
| React Router **7** (p. ej. 7.18.x) | Soportado - linaje del “framework mode” de Remix |
| React Router **8** (p. ej. 8.5.x) | Soportado - última versión actual; peer React ≥ 19.2.7 |

Este paquete se desarrolla y prueba contra React Router 8. El uso de React Router solo SPA, sin loaders/actions, puede seguir usando `jods/react`; esta entrada apunta a flujos de loader/action + hidratación.

## Instalación

```bash
npm install jods react-router
# React Router 8 también necesita un React 19 reciente:
npm install react react-dom
```

## Inicio rápido

```tsx
// app/stores/todo.ts
import { defineStore } from "jods/react-router";
import { j } from "jods/zod";

export const todoStore = defineStore({
  name: "todos",
  schema: j.object({
    items: j.array(j.object({ id: j.string(), text: j.string() })),
  }),
  defaults: { items: [] },
  handlers: {
    addTodo({ current, form }) {
      return {
        items: [
          ...current.items,
          { id: crypto.randomUUID(), text: String(form.get("text") || "") },
        ],
      };
    },
  },
  async loader() {
    // cargar desde DB / cookies / etc.
    return { items: [] };
  },
});
```

```tsx
// app/routes/todos.tsx
import { withJods, useJods } from "jods/react-router";
import { todoStore } from "../stores/todo";

export const loader = withJods([todoStore]);
export const action = todoStore.action;

export default function TodosRoute() {
  const { stores, actions } = useJods(todoStore, "addTodo");

  return (
    <>
      <ul>
        {stores.items.map((item: { id: string; text: string }) => (
          <li key={item.id}>{item.text}</li>
        ))}
      </ul>
      <actions.addTodo.Form>
        <input name="text" />
        <button type="submit">Add</button>
      </actions.addTodo.Form>
    </>
  );
}
```

### Hidratación

1. El loader raíz envuelve los stores con `withJods` para que los datos del loader incluyan `__jods`.
2. El documento raíz serializa esa instantánea (por ejemplo `window.__JODS_DATA__ = …`).
3. La entrada del cliente llama a `rehydrateClient(window.__JODS_DATA__, [todoStore])` antes de hidratar.

```tsx
// app/entry.client.tsx
import { rehydrateClient } from "jods/react-router";
import { todoStore } from "./stores/todo";

rehydrateClient((window as any).__JODS_DATA__, [todoStore]);
```

## Estado en el servidor {#state-on-the-server}

Un servidor atiende a muchos usuarios en un solo proceso, así que un store guardado en un módulo mezclaría sus datos. Por eso, en el servidor `defineStore()` nunca usa su store compartido:

- `loader` y `action` trabajan sobre una copia nueva de `defaults` en cada llamada. `action` ejecuta primero el `loader` del store, así que `current` en un handler es el estado del usuario que envió el formulario.
- `useJods()`, `useJodsStore()` y `useOptimisticUpdate()` renderizan los datos del loader de la petición actual, o `defaults` si ningún loader devolvió ese store. Exporta el loader del store, o `withJods([...])`, desde una ruta de la página.
- `store.store`, `getState()`, `setState()`, `getJodsSnapshot()` y `rehydrateClient()` lanzan un error. En loaders y actions, usa el valor que devuelve `loader` o `action`.
- `createPersistedStore().getState(request)` devuelve un store nuevo en cada llamada. Pasa ese a `persistState()`, porque el `store` exportado también lanza un error.

Una ruta puede añadir otros datos al resultado del loader de un store: `{ ...(await user.loader(args)), posts }`. Conserva el resultado completo. Su clave `"__jods:user"` marca los datos `user` como el estado de ese store, así que la página nunca lo confunde con otros datos de loader llamados `user`. Los datos de `withJods()` no necesitan esta clave.

El servidor renderiza estas claves tal cual. Nunca devuelvas como datos de loader un objeto cuyas claves de primer nivel vengan de otra persona, como un documento guardado. Ponlo bajo un nombre propio: `{ document }`. Si escribes `__jods` tú mismo, incluye todos los campos del store, porque los que falten no se completan con `defaults`.

El estado que solo ha fijado una action desaparece al terminar la petición. Guárdalo en el handler, por ejemplo en una base de datos, sesión o cookie, y vuelve a leerlo en `loader`.

"En el servidor" significa que no existe un `document` global. Si tu servidor define uno, por ejemplo con jsdom, se usa el store compartido y esta protección no actúa. Las pruebas unitarias que usan `store.store` o `getState()` necesitan un entorno de pruebas con DOM. Las instancias de clases en `defaults` no se copian, y un `store()` normal creado en un módulo sigue siendo compartido por todas las peticiones.

## Resumen de la API

| Exportación | Rol |
| --- | --- |
| `defineStore` | Store con nombre + esquema tipo Zod + handlers + `loader` / `action` |
| `withJods` | HOF de loader que fusiona `{ __jods: … }` en los datos del loader |
| `getJodsSnapshot` | Mapa de instantáneas a partir de un array de envoltorios defineStore (solo navegador) |
| `rehydrateClient` | Aplicar la instantánea del servidor a los stores del cliente |
| `useJods` | Estado reactivo + formularios de action + datos del loader |
| `useJodsStore` / `useJodsForm` | Hooks de nivel más bajo |
| `useJodsFetchers` / `useJodsTransition` / `useOptimisticUpdate` | UI pendiente |
| `createCookieStorage` / `createPersistedStore` / `useClientPersist` | Auxiliares de persistencia |
| `j` / `jod`, `store`, `computed`, `json`, `diff` | Reexportaciones de conveniencia |

Los envíos de formularios establecen `_jods_handler` (para `defineStore.action`) y `__jods_action` (para los auxiliares de fetcher/transición).

Consulta la [referencia de la API](https://jods.run/es/react-router/api-reference.md) para firmas y detalles de hidratación.

## Remix frente a React Router

| Aspecto | `jods/remix` | `jods/react-router` |
| --- | --- | --- |
| Peer del paquete | `@remix-run/react` | `react-router` |
| Tipos de cookie | `@remix-run/node` | `react-router` (`createCookie`) |
| Forma de la API | Misma superficie conceptual | Misma superficie conceptual |
| Estado | Se conserva y se mantiene | Nueva entrada opcional |

Elige **una** integración por app. Las apps Remix que ya usan `jods/remix` deben conservarlo; las apps nuevas de React Router en modo framework deben usar `jods/react-router`.

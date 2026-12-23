---
sidebar_position: 5
title: Referencia de la API
description: Documentación completa de la API de jods/remix
---

# 📚 Referencia de la API: jods/remix

Este documento proporciona documentación detallada de la API para todas las exportaciones del paquete `jods/remix`.

## 🧩 Funciones principales

### 🏗️ `defineStore(options)` {#definestoreoptions}

Crea un store reactivo con handlers y loaders del lado del servidor.

**Parámetros:**

| Nombre             | Tipo        | Descripción                                                     |
| ------------------ | ----------- | --------------------------------------------------------------- |
| `options`          | `Object`    | Opciones de configuración del store                             |
| `options.name`     | `string`    | Nombre único del store (obligatorio)                            |
| `options.schema`   | `ZodSchema` | Esquema Zod para validación de tipos                            |
| `options.defaults` | `Object`    | Valores por defecto de las propiedades del store                |
| `options.handlers` | `Object`    | Funciones handler de formularios que procesan envíos            |
| `options.loader`   | `Function`  | Función asíncrona que carga datos del servidor, similar a los loaders de Remix |

**Devuelve:** Un objeto store con las siguientes propiedades:

- 📦 `name`: El nombre del store
- 🔍 `getState()`: Función para obtener el estado actual (solo navegador)
- 🔄 `setState(newState)`: Función para actualizar el estado (solo navegador)
- ⚡ `actions`: Objeto que contiene todas las funciones handler
- 🗄️ `store`: El store reactivo subyacente (solo navegador, consulta [Estado en el servidor](#state-on-the-server))

**Ejemplo:**

```typescript
import { defineStore } from "jods/remix";
import { z } from "zod";

export const user = defineStore({
  name: "user",
  schema: z.object({
    name: z.string(),
    email: z.string().email(),
  }),
  defaults: {
    name: "Guest",
    email: "",
  },
  handlers: {
    async updateProfile({ current, form }) {
      return {
        ...current,
        name: form.get("name"),
        email: form.get("email"),
      };
    },
  },
  loader: async ({ request }) => {
    // Cargar datos de usuario
    return { name: "Pip Hazel", email: "pip.hazel@acorn.cache" };
  },
});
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

## 🪝 Hooks de React

### 🔌 `useJodsStore(store)` {#usejodsstorestore}

Hook de React para suscribirse a un store de jods. Es la forma principal de acceder a los datos de jods de forma reactiva en tus componentes.

**Parámetros:**

| Nombre  | Tipo     | Descripción                                |
| ------- | -------- | ------------------------------------------ |
| `store` | `Object` | Un store de jods creado con defineStore    |

**Devuelve:** El estado actual del store, actualizado de forma reactiva cuando:

- 📝 Hay envíos de formularios mediante `useJodsForm()`
- 🖱️ Ocurren mutaciones del store en el cliente
- 🌐 Las peticiones del servidor actualizan el store

**Ejemplo:**

```tsx
import { useJodsStore } from "jods/remix";
import { user } from "~/jods/user.jods";

function ProfilePage() {
  const userData = useJodsStore(user);

  return (
    <div>
      <h1>Hello, {userData.name}</h1>
      <p>Email: {userData.email}</p>
    </div>
  );
}
```

### 📋 `useJodsForm(store, handlerName)` {#usejodsformstore-handlername}

Crea un envoltorio de `fetcher.Form` de Remix conectado a un handler de un store de jods.

**Parámetros:**

| Nombre        | Tipo     | Descripción                                           |
| ------------- | -------- | ----------------------------------------------------- |
| `store`       | `Store`  | Un store de jods creado con `defineStore`             |
| `handlerName` | `string` | El nombre del handler a invocar al enviar el formulario |

**Devuelve:** Un objeto con las siguientes propiedades:

- 🔧 `Form`: Un componente de formulario que envía mediante `useFetcher` de Remix e incluye el campo oculto `_jods_handler`
- 📡 `fetcher`: El fetcher de Remix subyacente (para estado de carga, `submit` programático, etc.)

**Ejemplo:**

```tsx
import { useJodsForm } from "jods/remix";
import { user } from "~/jods/user.jods";

function ProfileForm() {
  const { Form } = useJodsForm(user, "updateProfile");

  return (
    <Form>
      <input name="name" />
      <input name="email" type="email" />
      <button type="submit">Update Profile</button>
    </Form>
  );
}
```

### 📡 `useJodsFetchers(actionId)` {#usejodsfetchersactionid}

Hook para seguir el estado de todos los fetchers de una action concreta de un store de jods.

**Parámetros:**

| Nombre     | Tipo     | Descripción                                       |
| ---------- | -------- | ------------------------------------------------- |
| `actionId` | `string` | El identificador de la action (storeName.actionName) |

**Devuelve:** Un objeto con las siguientes propiedades:

- 🔄 `isSubmitting`: Booleano que indica si algún fetcher está enviando
- ✅ `isComplete`: Booleano que indica si todos los fetchers han terminado
- 🔢 `count`: Número de fetchers para esta action
- 📦 `fetchers`: Array de objetos fetcher

**Ejemplo:**

```tsx
import { useJodsFetchers } from "jods/remix";

function SubmitButton() {
  const { isSubmitting } = useJodsFetchers("cart.addItem");

  return (
    <button type="submit" disabled={isSubmitting}>
      {isSubmitting ? "Adding..." : "Add to Cart"}
    </button>
  );
}
```

### 🔄 `useJodsTransition(actionId?)` {#usejodstransitionactionid}

Hook para seguir el estado de transición de los envíos de actions de jods.

**Parámetros:**

| Nombre     | Tipo     | Descripción                                              |
| ---------- | -------- | -------------------------------------------------------- |
| `actionId` | `string` | Identificador de action opcional para filtrar transiciones |

**Devuelve:** Un objeto con las siguientes propiedades:

- 📤 `isSubmitting`: Booleano que indica si la transición está enviando
- ⏳ `isPending`: Booleano que indica si la transición está pendiente
- 📝 `formData`: Los datos del formulario que se están enviando

**Ejemplo:**

```tsx
import { useJodsTransition } from "jods/remix";

function FormStatus() {
  const { isPending } = useJodsTransition("user.updateProfile");

  return isPending ? <LoadingIndicator /> : null;
}
```

### ⚡ `useOptimisticUpdate(store, actionName, optimisticDataFn)` {#useoptimisticupdatestore-actionname-optimisticdatafn}

Hook para implementar actualizaciones de UI optimistas con stores de jods.

**Parámetros:**

| Nombre             | Tipo       | Descripción                                            |
| ------------------ | ---------- | ------------------------------------------------------ |
| `store`            | `Object`   | Un store de jods creado con defineStore                |
| `actionName`       | `string`   | El nombre de la action que se está realizando          |
| `optimisticDataFn` | `Function` | Función que devuelve la actualización de estado optimista |

**Devuelve:** El estado optimista o el estado actual si no hay envío en curso

**Ejemplo:**

```tsx
import { useOptimisticUpdate } from "jods/remix";
import { todo } from "~/jods/todo.jods";

function TodoList() {
  const optimisticTodos = useOptimisticUpdate(
    todo,
    "toggleComplete",
    (currentState) => ({
      items: currentState.items.map((item) =>
        item.id === toggledId ? { ...item, completed: !item.completed } : item
      ),
    })
  );

  return (
    <ul>
      {optimisticTodos.items.map((item) => (
        <li key={item.id}>{item.text}</li>
      ))}
    </ul>
  );
}
```

## 🔋 Lotes con Remix

Al usar jods con Remix, conviene organizar las operaciones por lotes de forma que separe los componentes de UI de la lógica del store. Este patrón encaja especialmente bien con la arquitectura basada en formularios de Remix.

### 📦 Patrón de actions del store

El patrón recomendado es crear un módulo con actions del store que usen lotes, y luego importarlas en tus componentes de ruta de Remix.

```tsx
// app/jods/todo.jods.js
import { defineStore } from "jods/remix";
import { batch } from "jods/batch";
import { z } from "zod";

export const todo = defineStore({
  name: "todo",
  schema: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        text: z.string(),
        completed: z.boolean(),
      })
    ),
    filter: z.enum(["all", "active", "completed"]).default("all"),
    loading: z.boolean().default(false),
  }),
  defaults: {
    items: [],
    filter: "all",
    loading: false,
  },
  // Handler para envíos de formularios
  handlers: {
    async addTodo({ current, form }) {
      const text = form.get("text")?.toString() || "";

      // Usar lotes para actualizaciones de estado consistentes
      batch(current.store, () => {
        current.loading = true;
        current.items = [
          ...current.items,
          { id: crypto.randomUUID(), text, completed: false },
        ];
        current.loading = false;
      });

      return current;
    },
  },
});

// Actions del lado del cliente que usan lotes
export function toggleTodo(id) {
  batch(todo.store, () => {
    const items = [...todo.store.items];
    const index = items.findIndex((item) => item.id === id);
    if (index !== -1) {
      items[index] = { ...items[index], completed: !items[index].completed };
      todo.store.items = items;
    }
  });
}

export function clearCompleted() {
  batch(todo.store, () => {
    todo.store.items = todo.store.items.filter((item) => !item.completed);
  });
}
```

Este enfoque mantiene los componentes limpios y centrados en la UI:

```tsx
// app/routes/todos.tsx
import { useJodsStore, useJodsForm } from "jods/remix";
import { todo, toggleTodo, clearCompleted } from "~/jods/todo.jods";

export default function TodosRoute() {
  // Obtener el estado actual
  const todoState = useJodsStore(todo);
  // Crear enlaces de formulario para el handler addTodo
  const { Form } = useJodsForm(todo, "addTodo");

  return (
    <div>
      <Form>
        <input name="text" />
        <button type="submit" disabled={todoState.loading}>
          Add Todo
        </button>
      </Form>

      <ul>
        {todoState.items.map((item) => (
          <li key={item.id}>
            <input
              type="checkbox"
              checked={item.completed}
              onChange={() => toggleTodo(item.id)}
            />
            {item.text}
          </li>
        ))}
      </ul>

      <button onClick={clearCompleted}>Clear Completed</button>
    </div>
  );
}
```

## 🔄 Integración con Remix

### 🔗 `withJods(stores, loaderFn?)` {#withjodsstores-loaderfn}

Crea un loader de Remix que integra stores de jods con el sistema de carga de datos de Remix. Esto permite que los datos cargados en el servidor estén disponibles de forma reactiva en el cliente a través de `useJodsStore`.

**Parámetros:**

| Nombre     | Tipo       | Descripción                                        |
| ---------- | ---------- | -------------------------------------------------- |
| `stores`   | `Array`    | Array de stores de jods creados con defineStore    |
| `loaderFn` | `Function` | Función opcional para proporcionar datos adicionales |

**Devuelve:** Una función loader compatible con Remix

**Patrón de uso simplificado:**

El patrón más habitual es definir un store en un archivo jods dedicado y exportar funciones loader y action listas para usar:

```typescript
// app/jods/cart.jods.ts
import { defineStore, withJods } from "jods/remix";

export const cart = defineStore({
  name: "cart",
  defaults: { items: [] },
  handlers: {
    async addItem({ current, form }) {
      // Implementación
    },
  },
  loader: async ({ request }) => {
    // Cargar ítems del carrito
    return { items: await fetchCartItems(request) };
  },
});

// Exportar loader y action listos para las rutas
// Puedes exportar el loader de dos formas equivalentes:
export const loader = withJods([cart]); // Método 1: Usar withJods
// export const loader = cart.loader;    // Método 2: Exportación directa (más simple para un solo store)
export const action = cart.action;
```

Luego, en tu archivo de ruta:

```typescript
// app/routes/cart.tsx
export { loader, action } from "~/jods/cart.jods";

import { useJodsStore, useJodsForm } from "jods/remix";
import { cart } from "~/jods/cart.jods";

export default function CartRoute() {
  const cartData = useJodsStore(cart);
  const { Form: AddItemForm } = useJodsForm(cart, "addItem");

  return (
    // Implementación de la UI
  );
}
```

Este patrón elimina la necesidad de escribir funciones loader y action en tus archivos de ruta, lo que los hace mucho más limpios.

**Ejemplo con datos adicionales:**

```typescript
import { withJods } from "jods/remix";
import { user } from "~/jods/user.jods";
import { cart } from "~/jods/cart.jods";

export const loader = withJods([user, cart], async ({ request }) => {
  // Devolver datos adicionales
  return {
    flash: getFlashMessage(request),
  };
});

// En tu componente
import { useJodsStore } from "jods/remix";

export default function MyComponent() {
  const userData = useJodsStore(user);
  const cartData = useJodsStore(cart);

  // Usar userData y cartData de forma reactiva
  return (
    // Implementación de la UI
  );
}
```

## 🖥️ Componentes del servidor

### 🔁 `rehydrateClient(jodsSnapshot, stores)` {#rehydrateclientjodssnapshot-stores}

Función crucial del lado del cliente para rehidratar stores de jods a partir de instantáneas generadas en el servidor. Esta función debe llamarse en el archivo de entrada del cliente de tu app para garantizar que el estado renderizado en el servidor se sincronice correctamente con los stores de jods del cliente.

**¿Por qué es necesario?**
**Debes usar esta función en toda app de Remix que use stores de jods.** Durante el ciclo de vida SSR de Remix, los datos se cargan en el servidor mediante loaders y luego se envían al cliente como parte del HTML inicial. Sin hidratación explícita, tus stores de jods del cliente empezarían vacíos, independientemente de lo que se cargara en el servidor. La función `rehydrateClient` establece este puente crítico de datos del servidor al cliente.

**¿Cuándo lo necesitas?**

- ✅ **Siempre obligatorio** al usar cualquier store de jods con Remix, incluso con un solo store
- ✅ Añádelo a tu archivo `entry.client.tsx` como se muestra en el ejemplo de abajo
- ✅ Incluye todos tus stores de jods en el parámetro array de stores
- ❌ No hay una versión "baterías incluidas" que lo haga automáticamente

**Enfoques alternativos:**

- Para proyectos más simples, podrías crear una función envoltorio personalizada en tu app que importe todos los stores y llame a `rehydrateClient` automáticamente
- Una versión futura de jods puede ofrecer una API simplificada como `setupJodsRemix()` que lo gestione automáticamente. (ver [issue jods#28](https://github.com/clamstew/jods/issues/28))

**Parámetros:**

| Nombre         | Tipo                  | Descripción                                                    |
| -------------- | --------------------- | -------------------------------------------------------------- |
| `jodsSnapshot` | `Record<string, any>` | Un objeto que mapea nombres de stores a sus datos de estado inicial |
| `stores`       | `Array<Store>`        | Array de instancias de stores de jods a hidratar               |

**Cuándo usarlo:**

- En el archivo de entrada del cliente de tu app (`entry.client.tsx`)
- Después del renderizado inicial, para hidratar los stores de jods con datos del servidor
- Antes de interacciones de usuario que puedan depender de datos reactivos del store

**Ejemplo de implementación:**

```tsx
// app/entry.client.tsx
import { hydrateRoot } from "react-dom/client";
import { RemixBrowser } from "@remix-run/react";
import { rehydrateClient } from "jods/remix";
import { user } from "./jods/user.jods";
import { cart } from "./jods/cart.jods";

// Obtener la instantánea del servidor desde window.__JODS_DATA__
// Esto suele inyectarlo el renderizador del servidor
const jodsSnapshot = window.__JODS_DATA__ || {};

// Rehidratar todos los stores de jods con sus datos iniciales del servidor
rehydrateClient(jodsSnapshot, [user, cart]);

// Luego continuar con la hidratación estándar de Remix
hydrateRoot(document, <RemixBrowser />);
```

**Ejemplo de componente de layout raíz:**

Para hacer disponible la instantánea del servidor en el cliente, inclúyela en tu layout raíz:

```tsx
// app/root.tsx
import { json } from "@remix-run/node";
import { Links, Meta, Outlet, Scripts, useLoaderData } from "@remix-run/react";
import { withJods } from "jods/remix";
import { user } from "./jods/user.jods";
import { cart } from "./jods/cart.jods";

// Integrar jods con tu loader raíz
export const loader = withJods([user, cart]);

export default function App() {
  const data = useLoaderData();

  return (
    <html lang="en">
      <head>
        <Meta />
        <Links />
      </head>
      <body>
        <Outlet />

        {/* Esto pone los datos de jods a disposición del cliente */}
        <script
          dangerouslySetInnerHTML={{
            __html: `window.__JODS_DATA__ = ${JSON.stringify(
              data.__jods || {}
            )};`,
          }}
        />
        <Scripts />
      </body>
    </html>
  );
}
```

**Detalles técnicos:**

- La función `rehydrateClient` usa `Object.assign` para actualizar las propiedades del store, lo que dispara correctamente las señales del sistema reactivo
- Gestiona con elegancia instantáneas ausentes o parciales, actualizando solo los stores que tienen datos coincidentes
- Esto es esencial para la fase de "hidratación" de una aplicación Remix, donde el HTML renderizado en el servidor se vuelve interactivo

## 🛠️ Funciones de utilidad

### 📸 `getJodsSnapshot()`

Crea una instantánea de los stores indicados. Solo para el navegador: lanza un error en el servidor, donde [`withJods`](#state-on-the-server) pone el estado de la petición en los datos del loader.

**Devuelve:** Un objeto que contiene todos los estados de los stores por nombre

**Ejemplo:**

```typescript
import { getJodsSnapshot } from "jods/remix";

// En el navegador
const snapshot = getJodsSnapshot([user, cart]);
// => { user: {...}, cart: {...} }
```

### 🔌 `connectActionToJods(store, actionHandler)`

Conecta una action de Remix existente a un store de jods.

**Parámetros:**

| Nombre          | Tipo       | Descripción                                |
| --------------- | ---------- | ------------------------------------------ |
| `store`         | `Object`   | Un store de jods creado con defineStore    |
| `actionHandler` | `Function` | El handler de action de Remix existente    |

**Devuelve:** Un nuevo handler de action que actualiza el store de jods

**Ejemplo:**

```typescript
import { connectActionToJods } from "jods/remix";
import { user } from "~/jods/user.jods";

// Action existente
const existingAction = async ({ request }) => {
  const form = await request.formData();
  const updatedUser = await updateUser(form);
  return updatedUser;
};

// Conectar a jods
export const action = connectActionToJods(user, existingAction);
```

### 🔒 `setJodsCacheControl(headers, options)`

Utilidad para establecer cabeceras de control de caché en los loaders de stores de jods.

**Parámetros:**

| Nombre                         | Tipo      | Descripción                                              |
| ------------------------------ | --------- | -------------------------------------------------------- |
| `headers`                      | `Headers` | El objeto headers del loader                             |
| `options`                      | `Object`  | Opciones de configuración de caché                       |
| `options.maxAge`               | `number`  | Edad máxima en segundos (por defecto: 0)                 |
| `options.staleWhileRevalidate` | `number`  | Tiempo stale-while-revalidate en segundos (por defecto: 0) |
| `options.private`              | `boolean` | Si la respuesta es privada (por defecto: true)           |

**Ejemplo:**

```typescript
import { setJodsCacheControl } from "jods/remix";

export const products = defineStore({
  name: "products",
  // ...
  loader: async ({ request }) => {
    const headers = new Headers();

    // Establecer caché de 5 minutos
    setJodsCacheControl(headers, {
      maxAge: 300,
      staleWhileRevalidate: 600,
      private: false,
    });

    return getProducts();
  },
});
```

## 🧠 Técnicas avanzadas

### 🔍 Acceder a los datos iniciales del servidor mediante `useLoaderData()`

Aunque `useJodsStore` es la forma recomendada de acceder a los datos de jods, también puedes acceder a los datos iniciales cargados en el servidor mediante `useLoaderData().__jods`. Esto es principalmente útil para depuración y casos especializados.

**Cuándo usar `useLoaderData().__jods`:**

- 🐞 Para depurar diferencias de estado entre servidor y cliente
- 🔄 Al implementar la funcionalidad de "restablecer a valores iniciales"
- 🔎 Cuando necesitas saber específicamente qué datos renderizó inicialmente el servidor

```tsx
import { useLoaderData } from "@remix-run/react";
import { useJodsStore } from "jods/remix";
import { user } from "~/jods/user.jods";

export default function DebugComponent() {
  // Datos reactivos del store que se actualizan con envíos o mutaciones
  const userData = useJodsStore(user);

  // Instantánea estática de los datos iniciales del servidor (nunca cambia)
  const data = useLoaderData();
  const initialUserData = data.__jods?.user;

  // Comparar el estado actual con el estado inicial del servidor
  const hasChanged =
    JSON.stringify(userData) !== JSON.stringify(initialUserData);

  return (
    <div>
      <div>Estado actual: {JSON.stringify(userData)}</div>
      <div>Estado inicial: {JSON.stringify(initialUserData)}</div>
      {hasChanged && (
        <button onClick={() => user.setState(initialUserData)}>
          Restablecer al estado inicial
        </button>
      )}
    </div>
  );
}
```

## 🧰 Utilidades internas

### 🔄 `parseFormData(formData)`

Convierte un objeto FormData en un objeto JavaScript estructurado.

**Parámetros:**

| Nombre     | Tipo       | Descripción                         |
| ---------- | ---------- | ----------------------------------- |
| `formData` | `FormData` | El objeto FormData a analizar       |

**Devuelve:** Objeto JavaScript analizado

**Ejemplo:**

```typescript
import { parseFormData } from "jods/remix";

const form = new FormData();
form.append("user.name", "Pip Hazel");
form.append("user.email", "pip.hazel@acorn.cache");

const parsed = parseFormData(form);
// Resultado: { user: { name: "Pip Hazel", email: "pip.hazel@acorn.cache" } }
```

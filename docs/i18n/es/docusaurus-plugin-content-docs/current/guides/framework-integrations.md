---
sidebar_position: 2
---

# Guía de integraciones con frameworks

Esta guía documenta cómo jods se integra con frameworks frontend populares y ofrece mejores prácticas para usar esas integraciones.

## Arquitectura de la integración con frameworks

jods ofrece soporte de primera clase para varios frameworks frontend mediante módulos de integración dedicados:

```
src/
  ├── frameworks/        # Integraciones con frameworks
  │   ├── react/         # Integración con React
  │   ├── preact/        # Integración con Preact
  │   ├── remix/         # Integración con Remix
  │   └── react-router/  # Integración con React Router
  │
  └── utils/ # Funciones de utilidad
```

Cada integración con un framework sigue un patrón coherente:

1. **Punto de entrada**: `frameworks/{framework}/index.ts` exporta todas las funciones de la integración
2. **Hooks**: los hooks específicos de cada framework están en sus directorios `src/frameworks/{framework}/` respectivos (por ejemplo, `useJods.ts`, `useJodsPreact.ts`).
3. **Utilidades adicionales**: utilidades específicas de cada framework en sus directorios respectivos

## Integración con React {#react-integration}

La integración con React ofrece una forma fluida de usar stores de jods en componentes React.

### Funciones principales

- **Hook useJods**: se suscribe automáticamente a los cambios del store y actualiza los componentes
- **Resolución de valores calculados**: resuelve automáticamente las propiedades calculadas al acceder a ellas
- **Integración con el ciclo de vida de React**: gestiona las suscripciones con los métodos de ciclo de vida adecuados

### Ejemplo de uso

```tsx
import { store } from "jods";
import { useJods } from "jods/react";

// Crear un store
const userStore = store({
  firstName: "John",
  lastName: "Doe",
  fullName: computed(() => `${userStore.firstName} ${userStore.lastName}`),
});

// Usarlo en un componente
function UserProfile() {
  const user = useJods(userStore);

  return (
    <div>
      <h1>{user.fullName}</h1> {/* Propiedad calculada resuelta automáticamente */}
      <input
        value={user.firstName}
        onChange={(e) => (userStore.firstName = e.target.value)}
      />
    </div>
  );
}
```

### Seguridad de tipos

Al usar el hook `useJods` con TypeScript, asegúrate de anotar los tipos correctamente:

```tsx
interface UserStore {
  firstName: string;
  lastName: string;
  fullName: string; // Tipo que representa el resultado del valor calculado
}

// Tipar correctamente el hook useJods
const user = useJods<UserStore>(userStore);
```

Al renderizar valores calculados, se recomienda asegurarse de que tengan el tipo esperado:

```tsx
// Conversión explícita a string para valores calculados
return <div>{String(user.fullName)}</div>;
```

#### Patrones de seguridad de tipos mejorados

Para una seguridad de tipos aún mejor con el hook `useJods`, sigue estos patrones:

1. **Importaciones de tipos explícitas**

   Importa los tipos de React de forma explícita para máxima claridad:

   ```tsx
   import type { Dispatch, SetStateAction } from "react";
   ```

2. **Aserciones de tipo explícitas para la gestión de estado**

   Al definir estado con `useState`, usa aserciones de tipo explícitas:

   ```tsx
   // Tipado correcto con aserción de tipo explícita
   const [state, setState] = useState(() => store.getState()) as [
     T,
     Dispatch<SetStateAction<T>>
   ];
   ```

3. **Comprobación de tipos exhaustiva para valores calculados**

   Al tratar valores calculados en proxies, usa una comprobación de tipos completa:

   ```tsx
   get(obj, prop) {
     const value = Reflect.get(obj, prop);

     // Comprobación de tipos exhaustiva antes de resolver el valor calculado
     if (value && typeof value === "function" && isComputed(value)) {
       return (value as any)();
     }

     return value;
   }
   ```

4. **Guardas de tipo para valores calculados**

   Crea guardas de tipo para comprobar valores calculados de forma segura:

   ```tsx
   function isComputedFunction<T>(
     value: unknown
   ): value is (() => T) & { __computed: true } {
     return (
       !!value &&
       typeof value === "function" &&
       (value as any).__computed === true
     );
   }

   // Luego usa la guarda
   if (isComputedFunction<string>(value)) {
     return value();
   }
   ```

## Integración con Preact {#preact-integration}

La integración con Preact sigue un patrón similar al de React, pero está optimizada para la API de hooks específica de Preact.

### Funciones principales

- **Hook useJods**: similar a React, pero usa los hooks de Preact
- **Tamaño de bundle menor**: optimizado para el footprint más pequeño de Preact
- **API equivalente**: la misma API que la integración con React, para mantener la coherencia

### Ejemplo de uso

```jsx
import { store } from "jods";
import { useJods } from "jods/preact";

// Crear un store
const counterStore = store({ count: 0 });

// Usarlo en un componente Preact
function Counter() {
  const state = useJods(counterStore);

  return (
    <div>
      <p>Count: {state.count}</p>
      <button onClick={() => counterStore.count++}>Increment</button>
    </div>
  );
}
```

## Integración con Remix

La integración con Remix ofrece funciones más complejas para el soporte de renderizado en el servidor.

### Funciones principales

- **defineStore**: crea un store con nombre que se puede registrar en el sistema de Remix
- **useJods**: hook unificado que combina el estado del store con los manejadores de formularios
- **useJodsStore**: proporciona actualizaciones reactivas de estado con seguimiento de propiedades
- **useJodsForm**: crea componentes de formulario que se conectan a los manejadores del store
- **Renderizado en el servidor**: admite hidratación y deshidratación del estado

### Ejemplo de uso

```tsx
// Definir un store
import { defineStore } from "jods/remix";
import { j } from "jods/zod";

const todoStore = defineStore({
  name: "todos",
  schema: j.object({
    items: j.array(
      j.object({
        id: j.string(),
        text: j.string(),
        completed: j.boolean(),
      })
    ),
  }),
  initialState: {
    items: [],
  },
  handlers: {
    // Manejadores de acciones
    addTodo: (store, { text }) => {
      store.items.push({
        id: Math.random().toString(36).substr(2, 9),
        text,
        completed: false,
      });
    },
    toggleTodo: (store, { id }) => {
      const todo = store.items.find((item) => item.id === id);
      if (todo) todo.completed = !todo.completed;
    },
  },
});

// Usarlo en un componente Remix
import { useJods } from "jods/remix";

export default function TodoApp() {
  const { stores, actions } = useJods(todoStore, ["addTodo", "toggleTodo"]);

  return (
    <div>
      <h1>Todo List ({stores.items.length})</h1>

      <actions.addTodo.Form>
        <input name="text" placeholder="Add todo" />
        <button type="submit">Add</button>
      </actions.addTodo.Form>

      <ul>
        {stores.items.map((todo) => (
          <li key={todo.id}>
            <actions.toggleTodo.Form>
              <input type="hidden" name="id" value={todo.id} />
              <button type="submit">
                {todo.completed ? "✓" : "○"} {todo.text}
              </button>
            </actions.toggleTodo.Form>
          </li>
        ))}
      </ul>
    </div>
  );
}
```

## Integración con React Router

`jods/react-router` replica la integración con Remix sobre el paquete `react-router` (peer `>=7`, probado en 8). Úsalo para loaders/actions del modo framework de React Router y para la rehidratación en el cliente. Las apps Remix deben seguir usando `jods/remix`.

Consulta [Integración con React Router](../react-router/index.md) para la instalación, la hidratación y los detalles de la API. Relacionado: [#27](https://github.com/clamstew/jods/issues/27).

```tsx
import { defineStore, withJods, useJods } from "jods/react-router";
import { j } from "jods/zod";

const todoStore = defineStore({
  name: "todos",
  schema: j.object({ items: j.array(j.object({ id: j.string(), text: j.string() })) }),
  defaults: { items: [] },
  // Lee y guarda la lista de cada usuario: el servidor no guarda nada en memoria
  loader: async ({ request }) => ({ items: await getTodos(request) }),
  handlers: {
    async addTodo({ current, form, request }) {
      const items = [
        ...current.items,
        { id: crypto.randomUUID(), text: String(form.get("text") || "") },
      ];
      await saveTodos(request, items);
      return { items };
    },
  },
});

export const loader = withJods([todoStore]);
export const action = todoStore.action;

export default function Todos() {
  const { stores, actions } = useJods(todoStore, "addTodo");
  return (
    <actions.addTodo.Form>
      <input name="text" />
      <button type="submit">Add</button>
    </actions.addTodo.Form>
  );
}
```

## Hooks de frameworks optimizados para IA

jods ofrece versiones de los hooks de frameworks optimizadas para IA, para mejorar la eficiencia de la ventana de contexto cuando se usan asistentes de IA al trabajar con el código.

### Archivos optimizados para IA disponibles

- `src/ai/react-useJods.ai.ts`: versión simplificada del hook de React
- `src/ai/preact-useJods.ai.ts`: versión simplificada del hook de Preact
- `src/ai/remix-useJods.ai.tsx`: versión simplificada del hook de Remix
- `src/ai/remix-useJodsStore.ai.tsx`: versión simplificada del hook de store de Remix
- `src/ai/remix-useJodsForm.ai.tsx`: versión simplificada del hook de formulario de Remix

### Diferencias clave en los archivos optimizados para IA

1. **Implementaciones simplificadas**: menos código con la misma funcionalidad
2. **Eliminación de código específico de pruebas**: código limpio orientado a producción
3. **Utilidades de depuración coherentes**: usan la utilidad `debug` en lugar de console.log
4. **Comentarios más concisos**: se centran en el "por qué", no en el "qué"

### Cuándo consultar los archivos optimizados para IA

- **Para entender los conceptos clave**: los archivos optimizados para IA son más fáciles de entender
- **Al trabajar con asistentes de IA**: reduce el uso de tokens para obtener mejores respuestas
- **Para aprender el código**: ofrece una imagen más clara de cómo funcionan las integraciones

Los archivos de implementación estándar deben consultarse para:

- Detalles de implementación que pueden haberse simplificado en las versiones optimizadas para IA
- Comportamiento específico de pruebas y casos límite
- Superficie completa de la API

## Patrones habituales de integración

Al trabajar con integraciones de frameworks, observarás estos patrones habituales:

### 1. Detección del framework

```typescript
// Detectar si se ejecuta en el contexto de un framework concreto
function isReactContext() {
  return (
    (typeof window !== "undefined" && !!(window as any).React) ||
    (typeof globalThis !== "undefined" && !!(globalThis as any).React)
  );
}

// Usar la detección del framework
if (isReactContext()) {
  // Gestionar el comportamiento específico de React
}
```

### 2. Patrones de hooks

Todos los hooks de frameworks siguen un patrón coherente:

```typescript
function useFrameworkHook(store) {
  // 1. Inicializar el estado con el estado actual del store
  const [state, setState] = useState(() => store.getState());

  // 2. Suscribirse a los cambios del store al montar
  useEffect(() => {
    const unsubscribe = store.subscribe((newState) => {
      setState(newState);
    });

    // 3. Cancelar la suscripción al desmontar
    return unsubscribe;
  }, [store]);

  // 4. Devolver el estado o un estado enriquecido
  return state;
}
```

### 3. Resolución de valores calculados

Resolución automática de valores calculados mediante proxies:

```typescript
// Crear un proxy para resolver automáticamente los valores calculados
const proxiedState = new Proxy(state, {
  get(obj, prop) {
    const value = Reflect.get(obj, prop);

    // Si la propiedad es un valor calculado, invocarlo
    if (isComputed(value)) {
      return value();
    }

    return value;
  },
});
```

### 4. Utilidades de depuración

El código de integración con frameworks usa la utilidad debug con categorías específicas de cada framework:

```typescript
import { debug } from "../utils/debug";

// Registro específico de React
debug.log("react", "Setting up store subscription");

// Registro específico de Preact
debug.log("preact", "Store changed, updating component");

// Registro específico de Remix
debug.log("remix", "Creating form for handler: " + handler);
```

## Mejores prácticas

Al trabajar con integraciones de frameworks:

1. **Usa el hook adecuado para tu framework**:

   - React: `import { useJods } from 'jods/react'`
   - Preact: `import { useJods } from 'jods/preact'`
   - Remix: `import { useJods } from 'jods/remix'`

2. **Gestiona la seguridad de tipos de forma explícita**:

   - Proporciona parámetros de tipo genéricos a `useJods<T>`
   - Convierte los valores calculados a los tipos adecuados antes de renderizarlos
   - Usa interfaces de TypeScript para documentar la estructura esperada del store

3. **Mantén los patrones específicos de cada framework**:

   - Sigue las reglas de hooks de React al trabajar con la integración con React
   - Usa las importaciones específicas de Preact (`preact/hooks`) para la integración con Preact
   - Sigue las convenciones de Remix para la integración con Remix

4. **Depura de forma eficiente con la utilidad debug**:
   - Activa debug para las categorías de framework concretas que necesites
   - Usa formatos de mensajes de debug coherentes
   - Incluye contexto significativo en los mensajes de debug

## Solución de problemas

Problemas habituales al trabajar con integraciones de frameworks:

1. **El componente no se actualiza cuando cambia el store**:

   - Comprueba que usas el hook `useJods` y que no accedes al store directamente
   - Verifica que el componente realmente se vuelve a renderizar cuando se espera
   - Confirma que no estás creando un store nuevo en cada renderizado

2. **Errores de tipos con valores calculados**:

   - Asegúrate de que los valores calculados estén tipados correctamente
   - Usa conversiones de tipo explícitas al renderizar (`String()`, etc.)
   - Define interfaces de TypeScript adecuadas para tus stores

3. **React DevTools muestra valores incorrectos**:

   - Es el comportamiento esperado para valores proxied
   - El store en sí contiene el estado canónico
   - Usa el depurador de jods para una depuración más precisa

4. **Problemas de hidratación servidor/cliente en Remix**:
   - Asegura una hidratación correcta usando `withJods` en los loaders
   - Comprueba que la definición del store sea coherente entre servidor y cliente
   - Usa las utilidades de rehidratación que proporciona jods/remix

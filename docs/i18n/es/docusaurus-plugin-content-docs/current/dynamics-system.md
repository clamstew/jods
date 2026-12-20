---
sidebar_position: 2
title: ¿Qué es un sistema de dinámicas?
description: Comprender jods como un JavaScript Object Dynamics System
---

# 🧠 ¿Qué es un sistema de dinámicas?

## 🔄 Más allá de la gestión de estado tradicional

Un **sistema de dinámicas** representa una evolución importante en cómo pensamos la gestión de estado en aplicaciones JavaScript. A diferencia de las soluciones tradicionales, que se centran solo en guardar y actualizar valores, un sistema de dinámicas crea un _ecosistema vivo y receptivo_ donde los objetos reaccionan de forma intuitiva a los cambios, calculan valores derivados y mantienen la consistencia en toda tu aplicación.

## 💡 La filosofía de jods

jods (**J**avaScript **O**bject **D**ynamics **S**ystem) adopta un enfoque fundamentalmente distinto al de otras bibliotecas de estado. En lugar de pedirte que aprendas patrones complejos, middlewares o acciones/reductores, jods abraza la forma natural en que quienes desarrollan ya trabajan con objetos JavaScript.

En esencia, un sistema de dinámicas:

1. **📱 Se siente natural**: usa mutaciones directas (`user.name = "Burt"`) en lugar de despachadores de acciones verbosos
2. **🔄 Reacciona con inteligencia**: sigue las dependencias de forma automática y dispara las actualizaciones
3. **🧮 Calcula sin esfuerzo**: maneja los valores derivados con declaraciones de funciones simples
4. **📷 Toma instantáneas sin fricción**: crea instantáneas consistentes y serializables del estado de la aplicación
5. **🧬 Une entornos**: funciona igual en el cliente, en el servidor o en cualquier entorno JavaScript

## 🔍 ¿En qué se diferencia un sistema de dinámicas?

Comparemos jods con algunos enfoques populares:

<div className="table-container" id="compare" style={{width: '100%', maxWidth: '900px', margin: '0 auto', overflowX: 'auto', borderRadius: '8px', boxShadow: '0 4px 15px rgba(0, 0, 0, 0.1)'}}>

| CARACTERÍSTICA        | OBJETO TRADICIONAL    | REDUX                       | ZUSTAND                    | JODS (SISTEMA DE DINÁMICAS)                            |
| --------------------- | --------------------- | --------------------------- | -------------------------- | ------------------------------------------------------ |
| Actualizar el estado  | `obj.name = "Burt"`   | `dispatch(setName("Burt"))` | `setState({name: "Burt"})` | `user.name = "Burt"`                                   |
| Reactividad           | Ninguna               | Suscripciones manuales      | Funciones selector         | Automática + granular                                  |
| Valores calculados    | Funciones manuales    | Funciones selector          | Funciones selector         | `computed(() => user.firstName + " " + user.lastName)` |
| Serialización         | `JSON.stringify(obj)` | Hacen falta serializadores a medida | Hacen falta serializadores a medida | `json(user)`                                   |
| Integración con frameworks | Ninguna          | Requiere conectores         | Hooks                      | Hooks directos y ligeros                               |

</div>

## ⚡ El poder de las dinámicas: ejemplos de código

Veamos cómo un sistema de dinámicas hace el desarrollo más intuitivo:

```typescript
import { store, computed, onUpdate, json, diff } from "jods";
import { batch } from "jods/batch";

// Crear un store reactivo
const user = store({
  firstName: "Burt",
  lastName: "Macklin",
  age: 36,
  department: "FBI",
});

// Añadir una propiedad calculada - se recalcula solo cuando cambian las dependencias
user.fullName = computed(() => `${user.firstName} ${user.lastName}`);

// Suscribirse a los cambios con el estado nuevo y el anterior
onUpdate(user, (newState, oldState) => {
  console.log("Estado anterior:", json(oldState));
  console.log("Estado actual:", json(newState));

  // El agente Macklin investiga los cambios con diff()
  const changes = diff(oldState, newState);
  console.log("Expediente del agente Macklin:", changes);
  console.log(
    "Macklin: 'He identificado todos los cambios. ¡Tal como sospechaba!'"
  );
});
// Haz cambios de forma directa: ¡se siente como JavaScript normal!
user.firstName = "FBI Agent";
// Registros:
// Estado anterior: {
//   firstName: 'Burt',
//   lastName: 'Macklin',
//   age: 36,
//   department: 'FBI',
//   fullName: 'Burt Macklin'
// }
// Estado actual: {
//   firstName: 'FBI Agent',
//   lastName: 'Macklin',
//   age: 36,
//   department: 'FBI',
//   fullName: 'FBI Agent Macklin'
// }
// Expediente del agente Macklin: {
//   firstName: { from: 'Burt', to: 'FBI Agent' },
//   fullName: { from: 'Burt Macklin', to: 'FBI Agent Macklin' }
// }
// Macklin: 'He identificado todos los cambios. ¡Tal como sospechaba!'

// Varias propiedades en una sola notificación: envuelve Object.assign en batch().
// Object.assign(user, …) a secas dispara una actualización por propiedad. batch las agrupa.
// Muta el proxy en su sitio; no reasignes `user = { ...user, ... }` (eso reemplaza el proxy reactivo por un objeto plano).
batch(user, () => {
  Object.assign(user, {
    lastName: "Macklin Jr.",
    age: 37,
    department: "Special Agent Division",
  });
});
// El diff() mostrará todos los cambios a la vez, y las propiedades calculadas se actualizan solas
```

## 🦋 Adaptabilidad dinámica

Un aspecto clave de un sistema de dinámicas es su capacidad de adaptarse a cómo trabajan juntas las personas y la IA 🧑‍💻🤖. A medida que la IA cobra más peso en la generación y el mantenimiento de código, jods ofrece un modelo que:

1. **🤖 Funciona con código generado por IA**: los patrones predecibles facilitan que las herramientas de IA entiendan y modifiquen el código
2. **📝 Exige poco boilerplate**: céntrate en la lógica de negocio, no en la fontanería
3. **⚡ Se integra en cualquier sitio**: funciona con React, Preact, Remix o JS vanilla
4. **🔍 Facilita la depuración**: depuración con viaje en el tiempo mediante `history(store)`
5. **🧩 Se compone de forma natural**: construye estado complejo combinando piezas simples

## 🏗️ Dinámicas en un contexto full-stack

En una aplicación full-stack, sobre todo con frameworks como Remix, un sistema de dinámicas sirve de puente perfecto entre el estado del servidor y el del cliente:

```js
// Define un modelo una sola vez con jods/remix
export const todoStore = defineStore({
  name: "todos",
  schema: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        text: z.string(),
        completed: z.boolean(),
      })
    ),
    filter: z.enum(["all", "active", "completed"]),
  }),
  // Manejador del lado del servidor
  handlers: {
    async addTodo({ current, form }) {
      return {
        ...current,
        items: [
          ...current.items,
          {
            id: crypto.randomUUID(),
            text: form.get("text"),
            completed: false,
          },
        ],
      };
    },
  },
});

// Úsalo en el componente con la misma API simple
function TodoApp() {
  const todos = useJodsStore(todoStore);
  const { Form } = useJodsForm(todoStore, "addTodo");

  return (
    <div>
      <Form>
        <input name="text" />
        <button type="submit">Añadir</button>
      </Form>
      <ul>
        {todos.items.map((item) => (
          <li key={item.id}>
            <input
              type="checkbox"
              checked={item.completed}
              onChange={() => (item.completed = !item.completed)}
            />
            {item.text}
          </li>
        ))}
      </ul>
    </div>
  );
}
```

## 🤝 Por qué importan las "dinámicas" para colaborar con la IA 🤖 🧠

En la era de la programación asistida por IA, el enfoque de sistema de dinámicas abre nuevas posibilidades. Cuando tú y las herramientas de IA colaboráis en el código, jods ofrece un modelo mental que:

- 🗣️ Es fácil de explicar a la IA ("actualiza este estado de forma directa")
- 💻 Es fácil para que la IA genere código correcto
- 📉 Minimiza el boilerplate que la IA tiene que generar
- 🔄 Ofrece patrones consistentes que la IA puede entender y mantener
- 🧩 Permite que la IA se centre en la lógica de negocio, no en la fontanería del estado

## 🌟 Un modelo vivo de tu aplicación

Un **sistema de dinámicas** es más que un contenedor de estado: es un modelo vivo de tu aplicación que reacciona, calcula y se sincroniza de forma automática. Al abrazar la forma natural en que funciona JavaScript, y al añadir reactividad y valores calculados, jods crea una experiencia de desarrollo a la vez más simple y más potente.

Los días de la gestión de estado compleja están llegando a su fin. 🎬

👋 Bienvenido a la era de los sistemas de dinámicas, donde tus objetos cobran vida. 🐿️ 🦆

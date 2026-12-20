# 🐿️ 🦆 Introducción a jods

> > ¡Configúralo y olvídate!

```js
state.framework.is = "awesome";
```

**jods (JavaScript Object Dynamics System)** es una biblioteca de estado reactiva, divertida e intuitiva que da vida a los objetos JavaScript. Crea almacenes ligeros que reaccionan a los cambios, calculan valores derivados y mantienen sincronizado el estado de tu aplicación.

## 🤔 ¿Qué es jods?

jods es una pequeña biblioteca de gestión de estado diseñada para ser simple, flexible y potente. Es perfecta para:

- 🔄 Sincronizar el estado de la aplicación
- 🚀 Alimentar APIs
- 🎨 Construir interfaces de usuario reactivas sin frameworks pesados

## ✨ Características clave

- ☁️ Cero dependencias
- 🧠 Valores calculados integrados
- ⚡ Funciona con React/Preact a través de useSyncExternalStore
- 🧱 `jods/element` opcional (**1.71 kB** gzip) para Web Components simples, incluyendo `static props` reactivas y auto-seguimiento de stores sin configuración
- 🧷 Prefiere `jods/html` (**2.93 kB** gzip standalone, **4.40 kB** con `jods/element`, **0 B** si no se usa) para markup familiar al estilo Lit. Sustituye por `jods/h` (**401 B** standalone, **1.91 kB** con `jods/element`) para un bundle más pequeño. Las listas con clave usan `jods/list` opcional (**522 B** gzip).
- 📷 Clonación profunda integrada con json()
- 🧬 API mínima, sin acciones o reductores complejos
- 🧪 Detección de diferencias integrada
- 🧩 Independiente de frameworks, pero se integra bien con React/Preact/Remix

Las subrutas opcionales mantienen fuera del bundle las funciones que no usas: `jods/history`, `jods/persist`, `jods/persist/local`, `jods/persist/session`, `jods/persist/indexeddb`, `jods/batch`, `jods/element`, `jods/h`, `jods/html`, `jods/list` y más.

## 📦 Instalación

```bash
npm install jods
```

## 🌱 Uso básico

```js
import { store, json, onUpdate, computed } from "jods";

const user = store({
  firstName: "Pip",
  lastName: "Hazel",
  mood: "curious",
});

// Suscribirse a los cambios
onUpdate(user, (newUserState) => {
  console.log("Estado de usuario actualizado:", json(newUserState));
});

// Modificar campos existentes
user.firstName = "Pip Hazel";
user.mood = "sneaky";

// Añadir un nuevo campo calculado
user.fullName = computed(() => `${user.firstName} ${user.lastName}`);

console.log(json(user));
// { firstName: "Pip Hazel", lastName: "Hazel", mood: "sneaky", fullName: "Pip Hazel Hazel" }
```

## 🌟 ¿Por qué elegir jods?

jods lleva la gestión de estado a lo esencial. Ofrece una API simple e intuitiva que da la sensación de trabajar con objetos JavaScript ordinarios, a la vez que añade potentes capacidades reactivas.

## 🎓 Tutoriales

- [⚡ Inicio rápido - Contador de bellotas (5-10 min)](https://jods.run/es/tutorials/quickstart.md)
- [🧠 Construye un portal de chat LLM (~30 min)](https://jods.run/es/tutorials/llm-portal.md)

¿Listo para saber más? Exploremos jods en profundidad. 🚀 🐿️ 🦆

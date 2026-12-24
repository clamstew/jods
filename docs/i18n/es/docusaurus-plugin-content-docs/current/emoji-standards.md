---
id: emoji-standards
title: 🎭 Guía de estándares de emojis
---

# 🎭 Guía de estándares de emojis para jods ✨

Este documento describe el uso estandarizado de emojis en la documentación y el código de jods. Un uso coherente ayuda a mantener un lenguaje visual cohesivo y facilita reconocer conceptos en distintas partes del código y de la documentación.

## 📦 Conceptos núcleo

| Emoji | Concepto                 | Uso                                                              |
| ----- | ------------------------ | ---------------------------------------------------------------- |
| 📦    | **Store/Estado**         | Contenedores de estado núcleo y funcionalidad relacionada con almacenamiento |
| 🧠    | **Valores calculados**   | Todas las referencias a valores calculados y estado derivado     |
| 🔄    | **Reactividad**          | Actualizaciones reactivas, suscripciones y cambios de estado     |
| 📷    | **Instantáneas**         | Para `json()` y la funcionalidad de serialización                |
| 🔍    | **Detección de diff**    | Funcionalidad de diff y comparación                              |
| 🕰️    | **Viaje en el tiempo**   | Funciones de historial y depuración con viaje en el tiempo       |
| 👂    | **Suscripciones**        | Oyentes y mecanismos de suscripción como `onUpdate`              |

## ⚡ Integraciones con frameworks

| Emoji | Framework  | Uso                                          |
| ----- | ---------- | -------------------------------------------- |
| ⚛️    | **React**  | Integración con React y hooks                |
| ⚡    | **Preact** | Integración con Preact y rendimiento         |
| 💿    | **Remix**  | Integración con Remix y funciones del servidor |

## 📚 Organización de la documentación

| Emoji | Sección                    | Uso                                                   |
| ----- | -------------------------- | ----------------------------------------------------- |
| 📋    | **Ejemplos**               | Muestras de código y ejemplos de uso                  |
| 📚    | **Referencia de la API**   | Documentación de funciones y detalles técnicos        |
| 🚀    | **Primeros pasos**         | Material introductorio e inicios rápidos              |
| 🔧    | **Configuración**          | Instrucciones de setup y opciones de configuración    |
| ✨    | **Funciones**              | Destacados y capacidades                              |
| 🛠️    | **Guía del mantenedor**    | Instrucciones de desarrollo y mantenimiento           |

## ⭐ Cualidades del producto

| Emoji | Cualidad         | Uso                                           |
| ----- | ---------------- | --------------------------------------------- |
| ☁️    | **Cero deps**    | Destacar la ausencia de dependencias          |
| 🧩    | **Mínimo**       | Enfatizar una API mínima y la simplicidad     |
| 📐    | **Seguro en tipos** | Soporte de TypeScript y seguridad de tipos |
| ⚡    | **Rápido**       | Beneficios de rendimiento y optimizaciones    |
| 🧬    | **Simple**       | Modelo mental simple y facilidad de uso       |

## 🐿️🦆 Mascotas/Marca

Las mascotas ardilla y pato 🐿️ 🦆 deben usarse de forma coherente para representar la marca jods:

- 🐿️ - A menudo se usa para el modelado de datos y la estructura
- 🦆 - A menudo se usa para componentes e integración de UI

## 💫 Identidad del proyecto

| Emoji | Uso                                           |
| ----- | --------------------------------------------- |
| 💫    | Marca principal del logo / marca de jods      |
| ✨    | Destacados de funciones y capacidades mágicas |

## 🔧 Buenas prácticas

1. **Consistencia** ✅: usa el mismo emoji para el mismo concepto en toda la documentación
2. **Claridad** 🔍: elige emojis que representen el concepto con claridad
3. **Moderación** ⚖️: no abuses de los emojis; deben reforzar, no distraer
4. **Accesibilidad** ♿: incluye siempre descripciones de texto junto a los emojis

## 💻 Implementación en comentarios de código

```js
// 📦 Creación del store
const myStore = store({ count: 0 });

// 🧠 Valor calculado
myStore.doubled = computed(() => myStore.count * 2);

// 🔄 Manejo de reactividad
onUpdate(myStore, (newState) => {
  console.log("¡Estado actualizado!");
});

// 📷 Instantánea
const snapshot = json(myStore);

// 🔍 Detección de diff
const changes = diff(oldState, newState);

// 🕰️ Viaje en el tiempo
const myHistory = history(myStore);

// 👂 Suscripción
onUpdate(myStore, (state) => console.log("Store actualizado"));
```

## 🔄 Revisión y actualizaciones

Esta guía de emojis debe revisarse de forma periódica para asegurar que sigue siendo relevante y coherente con el desarrollo de jods. Los conceptos nuevos pueden requerir nuevas asociaciones de emoji, que deben añadirse a esta guía.

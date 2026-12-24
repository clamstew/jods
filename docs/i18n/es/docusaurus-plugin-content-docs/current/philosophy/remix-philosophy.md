---
title: La filosofía detrás de Remixing Remix
description: Qué aporta un store de jods a loaders, actions y formularios
sidebar_position: 3
---

# La filosofía detrás de Remixing Remix

Remix recuperó lo que funcionaba en la web de los primeros años: el servidor envía una página, y un formulario cambia los datos. Rails mostró cuánto código puedes ahorrarte cuando el caso habitual tiene un lugar fijo.

`jods/remix` une las dos cosas. Todo lo relativo a un tipo de datos tiene su sitio en `defineStore()`:

| Pregunta | En `defineStore()` |
| --- | --- |
| ¿Qué aspecto tiene? | `schema` y `defaults` |
| ¿De dónde viene? | `loader` |
| ¿Cómo puede cambiar? | `handlers` |

Después, una ruta exporta el loader y la action, y el componente muestra el estado.

## Lo que no es

**No es un mismo estado en dos sitios.** El servidor envía una copia, y desde ese momento el navegador tiene su propio store. El servidor solo se entera de un cambio cuando se envía un formulario. Tu base de datos sigue siendo el único sitio que tiene razón.

Para el estado que solo necesita la página, un [`store()`](../api-reference) normal es más sencillo.

## Siguiente

- [Remix](/remix) y [React Router](/react-router)
- [Patrones habituales](/remix/common-patterns)

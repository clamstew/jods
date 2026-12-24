---
sidebar_position: 30
title: Acerca de jods
description: Por qué existe jods, qué pone primero y de dónde viene
---

# ✨ Acerca de jods

**jods quiere que las aplicaciones web correctas necesiten menos código**, lo escribas tú, un agente de código o los dos.

El nombre viene de JavaScript Object [Dynamics System](./dynamics-system): cambia un objeto normal y la página se actualiza.

## ¿Por qué otra biblioteca?

Los navegadores ya tienen componentes, eventos y formularios. Les falta una forma sencilla de mantener la página al día con tus datos. jods añade eso y poco más.

- **Poco que aprender.** El estado es un objeto, y un componente es una clase con un método, `render()`.
- **Menos código.** Los tres componentes de [nuestra comparación](./guides/web-components#by-hand) necesitaron menos de la mitad del código que los mismos tres escritos a mano. A mano eran más pequeños y más rápidos.
- **Bueno para agentes de código.** Con objetos normales y HTML normal hay menos en qué equivocarse. También hay un [`llms.txt`](https://jods.run/llms.txt) para que lo lean. Aún no hemos demostrado que los agentes trabajen mejor con jods. [Pensamos comprobarlo](https://github.com/clamstew/jods/issues/304).

## Qué va primero

Cuando dos objetivos chocan, gana el de arriba:

1. **Correcto.** Nunca perder ni filtrar los datos de nadie.
2. **Claro.** La llamada obvia funciona, y una equivocada falla de forma visible.
3. **Menos código** para ti.
4. **Pequeño.** Solo descargas lo que importas, y el núcleo no tiene dependencias.
5. **Rápido.**

La [constitución](https://github.com/clamstew/jods/blob/main/CONSTITUTION.md) tiene la lista completa y las preguntas que siguen abiertas.

## Lo que jods no es

- **Un framework completo.** Tú eliges el router, los estilos y los componentes.
- **Una herramienta para editar un texto entre varios.** Cuando muchas personas escriben en el mismo texto o lista, usa [Yjs](https://yjs.dev) o [Automerge](https://automerge.org).
- **Antiguo y probado.** jods es joven y lo han escrito en gran parte agentes de IA. Lo probamos a fondo y contamos lo que encontramos, también lo malo.

Para elegir entre jods y otras bibliotecas, consulta la [comparación](./comparison).

## Cómo empezó

[Clay Stewart](https://github.com/clamstew) quería el nombre en npm. La primera broma fue una cola de trabajos: jods, por "jobs". En abril de 2025 escribió el README y, esa misma noche, la biblioteca: un objeto que puedes cambiar, y código que se entera.

- **Primavera de 2025:** signals, para que un cambio llegue solo a quien lo lee. Después React, Preact y Remix.
- **Diciembre de 2026:** una reconstrucción hecha por un equipo de agentes de código, con Web Components y con los errores que encontraron en el trabajo de los demás.
- **Versión 4, diciembre de 2026:** los Web Components primero. [Qué cambió](./upgrading).

**Pip**, la ardilla, sostiene tus datos. **Dewey**, el pato, escribe el código.

## Participa

¿Has encontrado un error o algo raro en estas páginas? [Abre un issue](https://github.com/clamstew/jods/issues). Para cambiar algo tú, empieza por la [guía de contribución](https://github.com/clamstew/jods/blob/main/CONTRIBUTING.md).

Encuentra a Clay aquí:

- [GitHub](https://github.com/clamstew)
- [X](https://x.com/clay_stewart)
- [LinkedIn](https://www.linkedin.com/in/claystewart/)

# Acerca de jods

> Por qué existe jods, qué pone primero y de dónde viene

# ✨ Acerca de jods

**jods te ayuda a crear aplicaciones web correctas con menos código**, lo escribas tú, un agente de código o los dos.

El nombre viene de JSON [Dynamics System](https://jods.run/es/dynamics-system.md): cambia un objeto normal y la página se actualiza.

## ¿Por qué otra biblioteca?

Los navegadores ya tienen componentes, eventos y formularios. Les falta una forma sencilla de mantener la página al día con tus datos. jods añade eso y poco más.

- **Poco que aprender.** El estado es un objeto, y un componente es una clase con un método, `render()`.
- **Menos código.** Los tres componentes de [nuestra comparación](https://jods.run/es/guides/web-components.md#by-hand) necesitaron menos de la mitad del código que los mismos tres escritos a mano. Las versiones a mano pesaban menos y casi siempre eran más rápidas.
- **También para agentes de código.** Hay un [`llms.txt`](https://jods.run/llms.txt) para que lo lean. En [nuestra primera prueba](https://github.com/clamstew/jods/blob/main/bench/agents/RESULTS.md), los agentes superaron el 98 % de las pruebas ocultas con jods y con lit-html, y todas con React y Preact. Las apps con jods tenían una cuarta parte menos de líneas que las de React, pero costó más tokens escribirlas. Frente a Svelte y Vue, la ventaja en líneas vino de [solo una de tres apps](https://github.com/clamstew/jods/blob/main/bench/agents/least/RESULTS.md).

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
- **Una herramienta para editar un texto entre varios.** Cuando muchas personas escriben en el mismo texto, usa [Yjs](https://yjs.dev) o [Automerge](https://automerge.org).
- **Una biblioteca con años de uso.** jods es joven, y la mayor parte la escribieron agentes de IA. La versión 4 es la primera que recomendamos para producción. La probamos a fondo y publicamos lo que encontramos, bueno o malo.

Para elegir entre jods y otras bibliotecas, consulta la [comparación](https://jods.run/es/comparison.md).

## Cómo empezó

[Clay Stewart](https://github.com/clamstew) quería un nombre corto en npm. La primera idea fue una cola de trabajos: jods, por "jobs". Una noche de abril de 2025 escribió un README para otra cosa, un objeto que avisa a tu código cuando cambia, y después la mayor parte de la biblioteca.

- **Primavera de 2025:** React y Preact en pocos días. Luego, un registro de quién lee qué, para que un cambio llegue solo a quien lo lee. Después, Remix.
- **Diciembre de 2026:** un equipo de agentes de código la reconstruyó, añadió Web Components y corrigió los errores que cada uno encontró en el trabajo de los demás.
- **Versión 4, diciembre de 2026:** la primera versión para producción, con los Web Components primero. [Qué cambió](https://jods.run/es/upgrading.md#from-version-3).
- **Versión 5:** menos memoria y menos código. [Qué cambió](https://jods.run/es/upgrading.md).
- **Versión 6:** deshacer basado en cambios, `onUpdate` sigue solo lo que lee, `jods/context` se elimina, y sync ya no tiene límite de tamaño de mensaje por defecto. [Qué cambió](https://jods.run/es/upgrading.md#from-version-5).
- **Versión 7:** quien escucha se entera una sola vez, cuando tu código termina. `onUpdate()` y `json()` reemplazan a `subscribe()` y `getState()`. `jods/live` guarda un store con una línea, y lo muestra en las demás pantallas. [Qué cambió](https://jods.run/es/upgrading.md#from-version-6).

En la página de inicio están **Pip**, la ardilla que guarda tus datos, y **Dewey**, el pato que escribe el código.

## Participa

¿Has encontrado un error o algo raro en estas páginas? [Abre un issue](https://github.com/clamstew/jods/issues). Para cambiar algo tú, empieza por la [guía de contribución](https://github.com/clamstew/jods/blob/main/CONTRIBUTING.md).

Encuentra a Clay aquí:

- [GitHub](https://github.com/clamstew)
- [X](https://x.com/clay_stewart)
- [LinkedIn](https://www.linkedin.com/in/claystewart/)

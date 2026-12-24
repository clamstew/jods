# 🐿️ 🦆 Introducción a jods

> **Tu estado es un objeto normal. Cámbialo y la página se actualiza.**

```js
import { store } from "jods";

const stash = store({ acorns: [], goal: 3 });

stash.acorns.push("oak"); // everything that shows the acorns updates
```

No hay acciones, reducers ni setters que aprender. Lees y escribes un store como cualquier otro objeto, a cualquier profundidad.

## Instalación

```bash
npm install jods
```

## Valores que dependen de otros

```js
import { computed } from "jods";

stash.missing = computed(() => stash.goal - stash.acorns.length);
stash.missing; // 2
```

Un `computed()` se actualiza solo, y se ejecuta de nuevo únicamente cuando cambia algo que lee. En TypeScript, ponlo en el store desde el principio, con un tipo de retorno: `missing: computed((): number => ...)`. Un getter normal (`get missing()`) no se actualiza.

## Muéstralo

Con un Web Component:

```js
import { JodsElement } from "jods/element";
import { html } from "jods/html";

class AcornStash extends JodsElement {
  render() {
    return html`
      <p>${stash.missing} to go</p>
      <button @click=${() => stash.acorns.push("oak")}>Add an acorn</button>
    `;
  }
}
AcornStash.define("acorn-stash"); // now use <acorn-stash></acorn-stash>
```

**¿Ya usas React o Preact?** Usa solo el store. Más adelante puedes pasar los componentes uno a uno, o no hacerlo:

```jsx
import { useJods } from "jods/react"; // or "jods/preact"

function AcornStash() {
  const { missing } = useJods(stash);
  return <button onClick={() => stash.acorns.push("oak")}>{missing} to go</button>;
}
```

El componente se renderiza de nuevo cuando cambia el store. No te suscribes y no hay nada que limpiar.

## Haz más con el mismo objeto

```js
import { json, onUpdate } from "jods";
import { history } from "jods/history";
import { persist } from "jods/persist/local";

onUpdate(stash, () => console.log(stash.missing)); // runs now, and when it changes
json(stash); // { acorns: ["oak"], goal: 3, missing: 2 }

persist(stash, "stash"); // still there after a reload
const undo = history(stash);
stash.goal = 10;
undo.back(); // goal is 3 again
```

Cada extra se importa por separado, así que solo envías lo que usas:

| Quieres | Usa |
| --- | --- |
| Crear componentes sin framework | [`jods/element` y `jods/html`](https://jods.run/es/guides/web-components.md) |
| Usar React, Preact, Remix o React Router | [Integraciones con frameworks](https://jods.run/es/guides/framework-integrations.md) |
| Deshacer y rehacer | [`jods/history`](https://jods.run/es/time-travel-debugging.md) |
| Conservar el estado al recargar | [`jods/persist`](https://jods.run/es/state-persistence.md) |
| Compartir estado entre personas o pestañas | [`jods/sync`](https://jods.run/es/sync/framework-integration.md) |
| Mostrar datos según llegan | [`jods/stream`](https://jods.run/es/streaming.md) |
| Traducir tu aplicación | [`jods/i18n`](https://jods.run/es/i18n.md) |

El núcleo no tiene dependencias. Consulta los [tamaños exactos](https://jods.run/es/bundle-size.md).

## Siguiente paso

- [⚡ Inicio rápido: un contador de bellotas](https://jods.run/es/tutorials/quickstart.md) (5-10 minutos)
- [🧩 Organiza tu estado](https://jods.run/es/guides/complex-state-patterns.md) cuando la aplicación crezca
- [⚡ Qué herramienta usar](https://jods.run/es/guides/performance-best-practices.md), en una página
- [🧠 Crea un portal de chat con LLM](https://jods.run/es/tutorials/llm-portal.md) (30 minutos)

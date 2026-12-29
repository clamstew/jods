# 🐿️ 🦆 Introducción a jods

> **jods es una abstracción de Web Components con un store real.** Tu estado es un objeto normal de JavaScript. Cámbialo y se actualiza cada componente que lo muestra.

```js
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const stash = store({ acorns: 0, goal: 3 });

class AcornStash extends JodsElement {
  render() {
    return html`
      <p>${stash.acorns} of ${stash.goal}</p>
      <button @click=${() => stash.acorns++}>
        Add an acorn
      </button>
    `;
  }
}
AcornStash.define("acorn-stash");
```

```html
<acorn-stash></acorn-stash>
```

Eso es un componente completo. Pulsa el botón y solo cambia el número. No hay acciones, reducers ni setters que aprender, y no tienes que suscribirte ni limpiar nada.

## Instalación

```bash
npm install jods
```

Para probarlo en un proyecto real, sigue el [inicio rápido](https://jods.run/es/tutorials/quickstart.md). Se tarda entre 5 y 10 minutos.

**Navegadores:** Chrome y Edge 93, Firefox 92, Safari 15.4, o posteriores. El CSS en `static styles` necesita Firefox 101 o Safari 16.4. **Node:** 18 o posterior.

## Valores que dependen de otros

```js
import { computed } from "jods";

stash.missing = computed(
  () => stash.goal - stash.acorns
);
stash.missing; // 3
stash.acorns++;
stash.missing; // 2
```

Úsalo en `render()` como cualquier otro valor. Un `computed()` se actualiza solo, y se ejecuta de nuevo únicamente cuando cambia algo que lee.

En TypeScript, ponlo en el store desde el principio, con un tipo de retorno: `missing: computed((): number => ...)`. Dale también su tipo a una lista vacía: `names: [] as string[]`. Un getter (`get missing()`) también funciona, pero se ejecuta de nuevo cada vez que se lee. `computed()` guarda su resultado.

## ¿Ya usas React o Preact?

Usa solo el store. Más adelante puedes pasar los componentes uno a uno, o no hacerlo:

```jsx
// or from "jods/preact"
import { useJods } from "jods/react";

function AcornStash() {
  const { missing } = useJods(stash);
  return (
    <button onClick={() => stash.acorns++}>
      {missing} to go
    </button>
  );
}
```

El componente se renderiza de nuevo cuando cambia el store.

## Haz más con el mismo objeto

```js
import { json, onUpdate } from "jods";
import { history } from "jods/history";
import { persist } from "jods/persist/local";

// Runs now, and after every change
onUpdate(stash, () => {
  console.log(stash.missing);
});

// { acorns: 1, goal: 3, missing: 2 }
json(stash);

// Still there after a reload
persist(stash, "stash");

const stashHistory = history(stash);
stash.goal = 10;
stashHistory.undo(); // goal is 3 again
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
- [🌀 La idea de jods](https://jods.run/es/dynamics-system.md), en un ejemplo
- [🧩 Organiza tu estado](https://jods.run/es/guides/complex-state-patterns.md) cuando la aplicación crezca
- [⚡ Qué herramienta usar](https://jods.run/es/guides/performance-best-practices.md), en una página
- [🧠 Crea un portal de chat con LLM](https://jods.run/es/tutorials/llm-portal.md) (30 minutos)

# Inicio rápido - Contador de bellotas

> Construye un contador reactivo de bellotas con store, JodsElement, jods/html y computed en 5-10 minutos

# ⚡ Inicio rápido - Contador de bellotas (5-10 min)

Vas a construir este contador de bellotas. Aquí ya funciona, así que llena el tarro:

**Ejemplo ejecutable:** [`examples/tutorials/acorn-counter`](https://github.com/clamstew/jods/tree/main/examples/tutorials/acorn-counter) · [Abrir en StackBlitz](https://stackblitz.com/github/clamstew/jods/tree/main/examples/tutorials/acorn-counter)

## 📋 Aprenderás

- Guardar el estado en un `store()` y cambiarlo como cualquier objeto
- Mostrarlo con un componente propio, `<acorn-counter>`
- Dejar que la página siga cada cambio por sí sola
- Calcular un texto a partir del estado con `computed()`

## Árbol de archivos objetivo

```text
acorn-counter/
├── index.html
├── package.json
└── src/
    ├── main.ts
    ├── style.css
    ├── stores/
    │   └── acorns.ts
    └── components/
        └── acorn-counter.ts
```

## 👉 Paso 1. Crear la app Vite

```bash
pnpm create vite@latest acorn-counter --template vanilla-ts
cd acorn-counter
pnpm add jods
pnpm dev
```

Irás sustituyendo los archivos de inicio.

**Punto de control:** la página de Vite carga en tu navegador.

## 👉 Paso 2. Crear el store

Crea `src/stores/acorns.ts` con este archivo completo:

```ts
// src/stores/acorns.ts
import { store, computed } from "jods";

export const acorns = store({ count: 0, goal: 10 });

export const status = computed(() =>
  acorns.count === acorns.goal
    ? "Full jar!"
    : "Keep going"
);
```

Aquí `status` es una función: `status()` da el texto actual. Un `computed()` dentro de un store se lee como cualquier otra clave, sin `()`.

Todavía no hay nada que ver. Ahora viene el componente.

## 👉 Paso 3. Construir el componente con `jods/html`

Crea `src/components/acorn-counter.ts`:

```ts
// src/components/acorn-counter.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { acorns, status } from "../stores/acorns";

class AcornCounter extends JodsElement {
  render() {
    const { count, goal } = acorns;
    return html`
      <p class="jar" aria-hidden="true">
        ${"🌰".repeat(count)}
      </p>
      <p class="count">${count} / ${goal}</p>
      <p class="status">${status()}</p>
      <div class="row">
        <button
          ?disabled=${count === 0}
          @click=${() => acorns.count--}
        >
          Remove
        </button>
        <button
          ?disabled=${count === goal}
          @click=${() => acorns.count++}
        >
          Add
        </button>
        <button
          @click=${() => (acorns.count = 0)}
        >
          Reset
        </button>
      </div>
    `;
  }
}

AcornCounter.define("acorn-counter");
```

Los botones cambian el objeto directamente. No hay acciones ni setters que escribir.

`render()` lee `acorns`, así que se ejecuta otra vez cuando `acorns` cambia. Pon cada componente en su propio archivo, y llama a `define()` después de la clase. [Por qué](https://jods.run/es/guides/web-components-reference.md#shared-idioms)

:::tip 🪶 Sustitución con bundle más pequeño
`jods/h` es más pequeño que `jods/html`, y da más trabajo al escribir. Consulta la [guía de Web Components](https://jods.run/es/guides/web-components-reference.md#h) y [Cuándo usar cuál](https://jods.run/es/guides/web-components.md#when-to-use-which) para los tamaños. Con `jods/h`, crea los elementos en `build(root)` y cámbialos en `render()`: un árbol devuelto por `render()` se reemplaza en cada actualización, y el botón que pulsaste pierde el foco.
:::

:::note 🛠️ HTML sin build
Para probarlo en un solo archivo HTML sin Vite, usa el [import map con jods@4.10.0](#no-build-html-note) del final de esta página.
:::

## 👉 Paso 4. Montar el componente

`src/main.ts`:

```ts
// src/main.ts
import "./components/acorn-counter";
```

`index.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Acorn Counter</title>
    <link rel="stylesheet" href="/src/style.css" />
  </head>
  <body>
    <main>
      <h1>Acorn Counter</h1>
      <acorn-counter></acorn-counter>
    </main>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

Tu CSS normal funciona dentro del componente. Copia los [estilos del ejemplo](https://github.com/clamstew/jods/tree/main/examples/tutorials/acorn-counter/src/style.css) en `src/style.css`, o escribe los tuyos. Más sobre [estilos](https://jods.run/es/guides/web-components.md#styling).

**Punto de control:** el contador está en la página, y los botones lo cambian.

## 👉 Paso 5. Mira cómo cambia el texto

Haz clic en **Add** hasta que el contador llegue a `10`.

**Punto de control:** el texto pasa de `Keep going` a `Full jar!`. Con **Reset** vuelve.

## Siguientes pasos

- [Construye un portal de chat LLM](https://jods.run/es/tutorials/llm-portal.md), en unos 30 minutos
- [Web Components](https://jods.run/es/guides/web-components.md): props, listas, formularios y estilos
- [Referencia de la API](https://jods.run/es/api-reference.md)

## Nota de HTML sin build {#no-build-html-note}

Guarda esto como archivo `.html` y ábrelo:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Acorn Counter (no build)</title>
    <script type="importmap">
      {
        "imports": {
          "jods": "https://cdn.jsdelivr.net/npm/jods@4.10.0/dist/index.js",
          "jods/element": "https://cdn.jsdelivr.net/npm/jods@4.10.0/dist/element.js",
          "jods/html": "https://cdn.jsdelivr.net/npm/jods@4.10.0/dist/html.js"
        }
      }
    </script>
  </head>
  <body>
    <acorn-counter></acorn-counter>
    <script type="module">
      import { store, computed } from "jods";
      import { JodsElement } from "jods/element";
      import { html } from "jods/html";

      const acorns = store({ count: 0, goal: 10 });
      const status = computed(() =>
        acorns.count >= acorns.goal ? "Full jar!" : "Keep going"
      );

      class AcornCounter extends JodsElement {
        render() {
          return html`
            <p>${acorns.count}</p>
            <p>${status()}</p>
            <button @click=${() => acorns.count++}>Add</button>
          `;
        }
      }

      AcornCounter.define("acorn-counter");
    </script>
  </body>
</html>
```

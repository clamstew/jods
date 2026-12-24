# Inicio rápido - Contador de bellotas

> Construye un contador reactivo de bellotas con store, JodsElement, jods/html y computed en 5-10 minutos

# ⚡ Inicio rápido - Contador de bellotas (5-10 min)

Vas a construir este contador de bellotas. Aquí ya funciona, así que llena el tarro:

**Ejemplo ejecutable:** [`examples/tutorials/acorn-counter`](https://github.com/clamstew/jods/tree/main/examples/tutorials/acorn-counter) · [Abrir en StackBlitz](https://stackblitz.com/github/clamstew/jods/tree/main/examples/tutorials/acorn-counter)

## 📋 Aprenderás

- Crear un `store()` reactivo y mutarlo como un objeto plano
- Mantener cada clase `JodsElement` en su propio archivo
- Leer `acorns` en `render()` para que el elemento haga auto-seguimiento de los cambios y vuelva a pintar
- Devolver markup al estilo Lit desde `render()` con `jods/html`
- Derivar texto de UI con `computed()` independiente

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

Sustituye los archivos de inicio a medida que avances. Conserva el tooling por defecto de Vite.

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

Los valores `computed()` independientes son funciones. Llama a `status()` para leer la cadena actual. Cuando un computed se asigna a una propiedad del store, lo lees como propiedad.

**Punto de control:** importa el store en la consola del navegador o con un `console.log(acorns.count)` temporal y confirma que es `0`.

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

Convenciones en este archivo (detalle completo en la [guía de Web Components](https://jods.run/es/guides/web-components-reference.md#shared-idioms)):

- Una clase `JodsElement` por archivo; leer `acorns` en `render()` hace auto-seguimiento de ese store
- Prefiere `AcornCounter.define(tag)` después del cuerpo de la clase; mantén la plantilla `html` en un solo punto de llamada

:::tip 🪶 Sustitución con bundle más pequeño
¿Quieres el ayudante de markup más pequeño posible? Sustituye `jods/html` por `jods/h`. Consulta la [guía de Web Components](https://jods.run/es/guides/web-components-reference.md#h) y [Cuándo usar cuál](https://jods.run/es/guides/web-components.md#when-to-use-which) para los tamaños. Con `jods/h`, crea los elementos en `build(root)` y cámbialos en `render()`: un árbol devuelto por `render()` se reemplaza en cada actualización, y el botón que pulsaste pierde el foco.
:::

:::note 🛠️ HTML sin build
Prefiere Vite para los tutoriales. Para una demo rápida sin bundler, usa un [import map con jods@4.5.0](#no-build-html-note) al final de esta página.
:::

**Punto de control:** tras el siguiente paso de montaje, Add / Remove cambian el contador.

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

El CSS de inicio opcional está en la [app de ejemplo](https://github.com/clamstew/jods/tree/main/examples/tutorials/acorn-counter/src/style.css). Light DOM más un import estándar de `.css` es la historia de estilos por defecto para apps; consulta [Estilos](https://jods.run/es/guides/web-components.md#styling).

**Punto de control:** el contador aparece en la página y los botones actualizan el valor.

## 👉 Paso 5. Observar el estado computed

Haz clic en **Add** hasta que el contador llegue a `10`.

**Punto de control:** el estado pasa de `Keep going` a `Full jar!`. Reset lo devuelve.

## Siguientes pasos

- Nivel 2: [Construye un portal de chat LLM](https://jods.run/es/tutorials/llm-portal.md) (~30 min)
- Referencia: [Guía de Web Components](https://jods.run/es/guides/web-components.md) (incluye [Estilos](https://jods.run/es/guides/web-components.md#styling))
- Referencia: [Referencia de la API](https://jods.run/es/api-reference.md)

## Nota de HTML sin build {#no-build-html-note}

Prefiere Vite para los tutoriales. Para una demo rápida sin bundler, usa un import map:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Acorn Counter (no build)</title>
    <script type="importmap">
      {
        "imports": {
          "jods": "https://cdn.jsdelivr.net/npm/jods@4.5.0/dist/index.js",
          "jods/element": "https://cdn.jsdelivr.net/npm/jods@4.5.0/dist/element.js",
          "jods/html": "https://cdn.jsdelivr.net/npm/jods@4.5.0/dist/html.js"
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

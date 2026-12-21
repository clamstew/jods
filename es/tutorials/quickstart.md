# Inicio rápido - Contador de bellotas

> Construye un contador reactivo de bellotas con store, JodsElement, jods/html y computed en 5-10 minutos

# ⚡ Inicio rápido - Contador de bellotas (5-10 min)

Construye un pequeño contador de ardilla con jods. Crearás un store, un Web Component y una línea de estado calculada.

**Ejemplo ejecutable:** [`examples/tutorials/acorn-counter`](https://github.com/clamstew/jods/tree/main/examples/tutorials/acorn-counter) · [Abrir en StackBlitz](https://stackblitz.com/github/clamstew/jods/tree/main/examples/tutorials/acorn-counter)

## 📋 Qué aprenderás

- Crear un `store()` reactivo y mutarlo como un objeto plano
- Mantener cada clase `JodsElement` en su propio archivo
- Leer `acorns` en `render()` para que el elemento haga auto-seguimiento de los cambios y se repinte
- Devolver markup al estilo Lit desde `render()` con `jods/html`
- Derivar texto de la UI con `computed()`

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

Sustituye los archivos iniciales a medida que avances. Conserva las herramientas por defecto de Vite.

**Punto de control:** la página de Vite carga en el navegador.

## 👉 Paso 2. Crear el store

Sustituye `src/stores/acorns.ts` con este archivo completo:

```ts
// src/stores/acorns.ts
import { store, computed } from "jods";

export const acorns = store({
  count: 0,
  goal: 10,
});

export const status = computed(() =>
  acorns.count >= acorns.goal ? "Full jar!" : "Keep going"
);

export function addAcorn() {
  acorns.count += 1;
}

export function removeAcorn() {
  if (acorns.count > 0) acorns.count -= 1;
}

export function resetAcorns() {
  acorns.count = 0;
}
```

Los valores `computed()` independientes son funciones. Llama a `status()` para leer la cadena actual. Cuando un computed se asigna a una propiedad del store, lo lees como propiedad.

**Punto de control:** importa el store en la consola del navegador o usa un `console.log(acorns.count)` temporal y confirma que es `0`.

## 👉 Paso 3. Construir el componente con `jods/html`

Crea `src/components/acorn-counter.ts`:

```ts
// src/components/acorn-counter.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import {
  acorns,
  status,
  addAcorn,
  removeAcorn,
  resetAcorns,
} from "../stores/acorns";

class AcornCounter extends JodsElement {
  render() {
    return html`
      <p class="count">${acorns.count} / ${acorns.goal} acorns</p>
      <p class="status">${status()}</p>
      <div class="row">
        <button type="button" @click=${() => removeAcorn()}>Remove</button>
        <button type="button" @click=${() => addAcorn()}>Add</button>
        <button
          type="button"
          class="secondary"
          @click=${() => resetAcorns()}
        >
          Reset
        </button>
      </div>
    `;
  }
}

AcornCounter.define("acorn-counter");
```

Convenciones de este archivo:

- Una clase `JodsElement` por archivo
- Leer `acorns` y `status()` en `render()` hace auto-seguimiento de esos stores. La forma explícita `store = acorns` sigue admitida.
- Devuelve `html\`...\`` desde `render()`; `JodsElement` lo monta en `this.root`
- Mantén la plantilla en un solo punto de llamada para que los pintados posteriores actualicen las zonas de inserción in situ
- Prefiere `AcornCounter.define(tag)` después del cuerpo de la clase (cero riesgo de orden). `define(name, Class)` también funciona. `static { this.define(tag); }` debe ir debajo de `static props` y `static shadow`; en desarrollo se advierte si se invierte (**0 B** en producción).

:::tip 🪶 Sustitución por un bundle más pequeño
¿Quieres el ayudante de markup más pequeño posible? Sustituye `jods/html` por `jods/h` (**401 B** standalone / **1.91 kB** con `jods/element`). Los agentes de código suelen elegir `jods/h` cuando cada byte cuenta. Consulta la [guía de Web Components](https://jods.run/es/guides/web-components.md#jodsh-hyperscript-401-b-gzip).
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

El CSS inicial opcional está en la [app de ejemplo](https://github.com/clamstew/jods/tree/main/examples/tutorials/acorn-counter/src/style.css). El DOM ligero más una importación `.css` estándar es la historia de estilos predeterminada para apps; consulta [Estilos](https://jods.run/es/guides/web-components.md#styling).

**Punto de control:** el contador aparece en la página y los botones actualizan el valor.

## 👉 Paso 5. Observar el estado calculado

Haz clic en **Add** hasta que el contador llegue a `10`.

**Punto de control:** el estado pasa de `Keep going` a `Full jar!`. Reset lo devuelve.

## Siguientes pasos

- Nivel 2: [Construye un portal de chat LLM](https://jods.run/es/tutorials/llm-portal.md) (~30 min)
- Referencia: [Guía de Web Components](https://jods.run/es/guides/web-components.md) (incluye [Estilos](https://jods.run/es/guides/web-components.md#styling))
- Referencia: [Referencia de la API](https://jods.run/es/api-reference.md)

## Nota HTML sin build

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
          "jods": "https://esm.sh/jods@3.0.0",
          "jods/element": "https://esm.sh/jods@3.0.0/element",
          "jods/html": "https://esm.sh/jods@3.0.0/html"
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

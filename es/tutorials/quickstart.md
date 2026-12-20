# Inicio rápido - Contador de bellotas

> Construye un contador reactivo de bellotas con store, JodsElement, jods/h y computed en 5-10 minutos

# ⚡ Inicio rápido - Contador de bellotas (5-10 min)

Construye un pequeño contador de ardilla con jods. Crearás un store, un Web Component y una línea de estado calculada.

**Ejemplo ejecutable:** [`examples/tutorials/acorn-counter`](https://github.com/clamstew/jods/tree/main/examples/tutorials/acorn-counter) · [Abrir en StackBlitz](https://stackblitz.com/github/clamstew/jods/tree/main/examples/tutorials/acorn-counter)

## 📋 Qué aprenderás

- Crear un `store()` reactivo y mutarlo como un objeto plano
- Mantener cada clase `JodsElement` en su propio archivo
- Conectar `store = acorns` para que el elemento se repinte ante cambios
- Construir el DOM una vez en `build(root)` con `jods/h`, y actualizar en `render()`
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

## 👉 Paso 3. Construir el componente con `jods/h`

Crea `src/components/acorn-counter.ts`:

```ts
// src/components/acorn-counter.ts
import { JodsElement, define } from "jods/element";
import { h } from "jods/h";
import {
  acorns,
  status,
  addAcorn,
  removeAcorn,
  resetAcorns,
} from "../stores/acorns";

class AcornCounter extends JodsElement {
  store = acorns;

  declare countEl: HTMLElement;
  declare statusEl: HTMLElement;

  build(root: ParentNode) {
    this.countEl = h("p", { class: "count" });
    this.statusEl = h("p", { class: "status" });

    root.append(
      this.countEl,
      this.statusEl,
      h(
        "div",
        { class: "row" },
        h("button", { type: "button", onclick: () => removeAcorn() }, "Remove"),
        h("button", { type: "button", onclick: () => addAcorn() }, "Add"),
        h(
          "button",
          {
            type: "button",
            class: "secondary",
            onclick: () => resetAcorns(),
          },
          "Reset"
        )
      )
    );
  }

  render() {
    this.countEl.textContent = `${acorns.count} / ${acorns.goal} acorns`;
    this.statusEl.textContent = status();
  }
}

define("acorn-counter", AcornCounter);
```

Convenciones de este archivo:

- Una clase `JodsElement` por archivo
- `store = acorns` se suscribe y cancela la suscripción por ti
- Construye el DOM una vez en `build(root)`
- Actualiza solo el texto en `render()`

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

El CSS inicial opcional está en la [app de ejemplo](https://github.com/clamstew/jods/tree/main/examples/tutorials/acorn-counter/src/style.css).

**Punto de control:** el contador aparece en la página y los botones actualizan el valor.

## 👉 Paso 5. Observar el estado calculado

Haz clic en **Add** hasta que el contador llegue a `10`.

**Punto de control:** el estado pasa de `Keep going` a `Full jar!`. Reset lo devuelve.

## Siguientes pasos

- Nivel 2: [Construye un portal de chat LLM](https://jods.run/es/tutorials/llm-portal.md) (~30 min)
- Referencia: [Guía de Web Components](https://jods.run/es/guides/web-components.md)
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
          "jods": "https://esm.sh/jods@2.4.0",
          "jods/element": "https://esm.sh/jods@2.4.0/element",
          "jods/h": "https://esm.sh/jods@2.4.0/h"
        }
      }
    </script>
  </head>
  <body>
    <acorn-counter></acorn-counter>
    <script type="module">
      import { store, computed } from "jods";
      import { JodsElement, define } from "jods/element";
      import { h } from "jods/h";

      const acorns = store({ count: 0, goal: 10 });
      const status = computed(() =>
        acorns.count >= acorns.goal ? "Full jar!" : "Keep going"
      );

      class AcornCounter extends JodsElement {
        store = acorns;
        build(root) {
          this.countEl = h("p");
          this.statusEl = h("p");
          root.append(
            this.countEl,
            this.statusEl,
            h("button", { onclick: () => acorns.count++ }, "Add")
          );
        }
        render() {
          this.countEl.textContent = String(acorns.count);
          this.statusEl.textContent = status();
        }
      }

      define("acorn-counter", AcornCounter);
    </script>
  </body>
</html>
```

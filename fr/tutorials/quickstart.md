# Démarrage rapide - Compteur de glands

> Construisez un compteur réactif de glands avec store, JodsElement, jods/h et computed en 5-10 minutes

# ⚡ Démarrage rapide - Compteur de glands (5-10 min)

Construisez un petit compteur d'écureuil avec jods. Vous créerez un store, un Web Component et une ligne d'état calculée.

**Exemple exécutable :** [`examples/tutorials/acorn-counter`](https://github.com/clamstew/jods/tree/main/examples/tutorials/acorn-counter) · [Ouvrir dans StackBlitz](https://stackblitz.com/github/clamstew/jods/tree/main/examples/tutorials/acorn-counter)

## 📋 Ce que vous apprendrez

- Créer un `store()` réactif et le muter comme un objet simple
- Garder chaque classe `JodsElement` dans son propre fichier
- Brancher `store = acorns` pour que l'élément se repeigne aux changements
- Construire le DOM une fois dans `build(root)` avec `jods/h`, puis mettre à jour dans `render()`
- Dériver le texte de l'UI avec `computed()`

## Arborescence cible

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

## 👉 Étape 1. Créer l'app Vite

```bash
pnpm create vite@latest acorn-counter --template vanilla-ts
cd acorn-counter
pnpm add jods
pnpm dev
```

Remplacez les fichiers de démarrage au fur et à mesure. Conservez les outils par défaut de Vite.

**Point de contrôle :** la page Vite se charge dans le navigateur.

## 👉 Étape 2. Créer le store

Remplacez `src/stores/acorns.ts` par ce fichier complet :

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

Les valeurs `computed()` autonomes sont des fonctions. Appelez `status()` pour lire la chaîne actuelle. Quand un computed est assigné à une propriété du store, vous le lisez comme une propriété.

**Point de contrôle :** importez le store dans la console du navigateur ou utilisez un `console.log(acorns.count)` temporaire et confirmez que c'est `0`.

## 👉 Étape 3. Construire le composant avec `jods/h`

Créez `src/components/acorn-counter.ts` :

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

Conventions dans ce fichier :

- Une classe `JodsElement` par fichier
- `store = acorns` s'abonne et se désabonne pour vous
- Construire le DOM une fois dans `build(root)`
- Mettre à jour uniquement le texte dans `render()`

**Point de contrôle :** après l'étape de montage suivante, Add / Remove changent le compteur.

## 👉 Étape 4. Monter le composant

`src/main.ts` :

```ts
// src/main.ts
import "./components/acorn-counter";
```

`index.html` :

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

Le CSS de démarrage optionnel se trouve dans l'[app d'exemple](https://github.com/clamstew/jods/tree/main/examples/tutorials/acorn-counter/src/style.css).

**Point de contrôle :** le compteur s'affiche sur la page et les boutons mettent à jour le compte.

## 👉 Étape 5. Observer l'état calculé

Cliquez sur **Add** jusqu'à ce que le compte atteigne `10`.

**Point de contrôle :** l'état passe de `Keep going` à `Full jar!`. Reset le ramène.

## Prochaines étapes

- Niveau 2 : [Construire un portail de chat LLM](https://jods.run/fr/tutorials/llm-portal.md) (~30 min)
- Référence : [Guide Web Components](https://jods.run/fr/guides/web-components.md)
- Référence : [Référence de l'API](https://jods.run/fr/api-reference.md)

## Note HTML sans build

Préférez Vite pour les tutoriels. Pour une démo rapide sans bundler, utilisez un import map :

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
          "jods/h": "https://esm.sh/jods@3.0.0/h"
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

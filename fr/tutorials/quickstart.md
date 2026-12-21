# Démarrage rapide - Compteur de glands

> Construisez un compteur réactif de glands avec store, JodsElement, jods/html et computed en 5-10 minutes

# ⚡ Démarrage rapide - Compteur de glands (5-10 min)

Construisez un petit compteur d'écureuil avec jods. Vous créerez un store, un Web Component et une ligne d'état calculée.

**Exemple exécutable :** [`examples/tutorials/acorn-counter`](https://github.com/clamstew/jods/tree/main/examples/tutorials/acorn-counter) · [Ouvrir dans StackBlitz](https://stackblitz.com/github/clamstew/jods/tree/main/examples/tutorials/acorn-counter)

## 📋 Ce que vous apprendrez

- Créer un `store()` réactif et le muter comme un objet simple
- Garder chaque classe `JodsElement` dans son propre fichier
- Lire `acorns` dans `render()` pour que l'élément suive automatiquement les changements et se repeigne
- Renvoyer un markup style Lit depuis `render()` avec `jods/html`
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

## 👉 Étape 3. Construire le composant avec `jods/html`

Créez `src/components/acorn-counter.ts` :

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

Conventions dans ce fichier :

- Une classe `JodsElement` par fichier
- Lire `acorns` et `status()` dans `render()` suit automatiquement ces stores. Un `store = acorns` explicite reste pris en charge.
- Renvoyez `html\`...\`` depuis `render()` ; `JodsElement` le monte dans `this.root`
- Gardez le template à un seul point d'appel pour que les peintures suivantes mettent à jour les zones d'insertion sur place
- Préférez `AcornCounter.define(tag)` après le corps de la classe (aucun piège d'ordre). `define(name, Class)` fonctionne aussi. `static { this.define(tag); }` doit se placer sous `static props` et `static shadow` ; en développement un avertissement apparaît si l'ordre est inversé (**0 B** en production).

:::tip 🪶 Remplacement pour un bundle plus petit
Vous voulez l'aide de markup la plus petite possible ? Remplacez `jods/html` par `jods/h` (**401 B** standalone / **1.91 kB** avec `jods/element`). Les agents de code choisissent souvent `jods/h` quand chaque octet compte. Voir le [guide Web Components](https://jods.run/fr/guides/web-components.md#jodsh-hyperscript-401-b-gzip).
:::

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

Le CSS de démarrage optionnel se trouve dans l'[app d'exemple](https://github.com/clamstew/jods/tree/main/examples/tutorials/acorn-counter/src/style.css). Light DOM plus une import `.css` standard est l'histoire de styles par défaut pour les apps ; voir [Styles](https://jods.run/fr/guides/web-components.md#styling).

**Point de contrôle :** le compteur s'affiche sur la page et les boutons mettent à jour le compte.

## 👉 Étape 5. Observer l'état calculé

Cliquez sur **Add** jusqu'à ce que le compte atteigne `10`.

**Point de contrôle :** l'état passe de `Keep going` à `Full jar!`. Reset le ramène.

## Prochaines étapes

- Niveau 2 : [Construire un portail de chat LLM](https://jods.run/fr/tutorials/llm-portal.md) (~30 min)
- Référence : [Guide Web Components](https://jods.run/fr/guides/web-components.md) (y compris [Styles](https://jods.run/fr/guides/web-components.md#styling))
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

# Démarrage rapide - Compteur de glands

> Construisez un compteur réactif de glands avec store, JodsElement, jods/html et computed en 5-10 minutes

# ⚡ Démarrage rapide - Compteur de glands (5-10 min)

Vous allez construire ce compteur de glands. Il fonctionne déjà ici, alors remplissez le bocal :

**Exemple exécutable :** [`examples/tutorials/acorn-counter`](https://github.com/clamstew/jods/tree/main/examples/tutorials/acorn-counter) · [Ouvrir dans StackBlitz](https://stackblitz.com/github/clamstew/jods/tree/main/examples/tutorials/acorn-counter)

## 📋 Ce que vous apprendrez

- Créer un `store()` réactif et le muter comme un objet simple
- Garder chaque classe `JodsElement` dans son propre fichier
- Lire `acorns` dans `render()` pour que l'élément suive automatiquement les changements et se repeigne
- Renvoyer un markup style Lit depuis `render()` avec `jods/html`
- Dériver le texte de l'UI avec `computed()` autonome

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

Créez `src/stores/acorns.ts` avec ce fichier complet :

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

Les valeurs `computed()` autonomes sont des fonctions. Appelez `status()` pour lire la chaîne actuelle. Quand un computed est assigné à une propriété du store, vous le lisez comme une propriété.

**Point de contrôle :** importez le store dans la console du navigateur ou utilisez un `console.log(acorns.count)` temporaire et confirmez que c'est `0`.

## 👉 Étape 3. Construire le composant avec `jods/html`

Créez `src/components/acorn-counter.ts` :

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

Les boutons changent l'objet directement. Il n'y a ni actions ni setters à écrire.

Idiomes dans ce fichier (détail complet dans le [guide Web Components](https://jods.run/fr/guides/web-components-reference.md#shared-idioms)) :

- Une classe `JodsElement` par fichier ; lire `acorns` dans `render()` suit automatiquement ce store
- Préférez `AcornCounter.define(tag)` après le corps de la classe ; gardez le template `html` à un seul point d'appel

:::tip 🪶 Remplacement pour un bundle plus petit
Vous voulez l'aide de markup la plus petite possible ? Remplacez `jods/html` par `jods/h`. Voir le [guide Web Components](https://jods.run/fr/guides/web-components-reference.md#h) et [Quand utiliser quoi](https://jods.run/fr/guides/web-components.md#when-to-use-which) pour les tailles. Avec `jods/h`, créez les éléments dans `build(root)` et modifiez-les dans `render()` : un arbre renvoyé par `render()` est remplacé à chaque mise à jour, et le bouton sur lequel vous avez appuyé perd le focus.
:::

:::note 🛠️ HTML sans build
Préférez Vite pour les tutoriels. Pour une démo rapide sans bundler, utilisez une [carte d'importation (import map) avec jods@4.0.0](#no-build-html-note) en bas de cette page.
:::

**Point de contrôle :** après l'étape de montage suivante, Ajouter / Retirer changent le compteur.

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

Le CSS de démarrage optionnel se trouve dans l'[app d'exemple](https://github.com/clamstew/jods/tree/main/examples/tutorials/acorn-counter/src/style.css). Light DOM plus une importation `.css` standard est l'histoire de styles par défaut pour les apps ; voir [Styles](https://jods.run/fr/guides/web-components.md#styling).

**Point de contrôle :** le compteur s'affiche sur la page et les boutons mettent à jour le compte.

## 👉 Étape 5. Observer le statut calculé

Cliquez sur **Add** jusqu'à ce que le compte atteigne `10`.

**Point de contrôle :** le statut bascule de `Keep going` à `Full jar!`. Reset le ramène.

## Étapes suivantes

- Niveau 2 : [Construire un portail de chat LLM](https://jods.run/fr/tutorials/llm-portal.md) (~30 min)
- Référence : [guide Web Components](https://jods.run/fr/guides/web-components.md) (y compris [Styles](https://jods.run/fr/guides/web-components.md#styling))
- Référence : [Référence de l'API](https://jods.run/fr/api-reference.md)

## Note HTML sans build {#no-build-html-note}

Préférez Vite pour les tutoriels. Pour une démo rapide sans bundler, utilisez une carte d'importation (import map) :

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Acorn Counter (no build)</title>
    <script type="importmap">
      {
        "imports": {
          "jods": "https://cdn.jsdelivr.net/npm/jods@4.0.0/dist/index.js",
          "jods/element": "https://cdn.jsdelivr.net/npm/jods@4.0.0/dist/element.js",
          "jods/html": "https://cdn.jsdelivr.net/npm/jods@4.0.0/dist/html.js"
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

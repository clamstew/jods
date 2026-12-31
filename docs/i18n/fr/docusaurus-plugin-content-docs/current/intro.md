---
sidebar_position: 1
---

# 🐿️ 🦆 Introduction à jods

**jods est une abstraction de Web Components avec un vrai store.** Votre état est un objet JavaScript ordinaire. Modifiez-le, et chaque composant qui l'affiche se met à jour.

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

C'est un composant complet. Appuyez sur le bouton, et seul le nombre change. Il n'y a ni actions, ni reducers, ni setters à apprendre, et vous n'avez ni abonnement à gérer, ni nettoyage à faire.

## Installation

```bash
npm install jods
```

Pour l'essayer dans un vrai projet, suivez le [démarrage rapide](./tutorials/quickstart). Il prend 5 à 10 minutes.

**Navigateurs :** Chrome et Edge 93, Firefox 92, Safari 15.4, ou plus récents. Le CSS dans `static styles` demande Firefox 101 ou Safari 16.4. **Node :** 18 ou plus récent.

## Des valeurs qui dépendent d'autres valeurs

```js
import { computed } from "jods";

stash.missing = computed(
  () => stash.goal - stash.acorns
);
stash.missing; // 3
stash.acorns++;
stash.missing; // 2
```

Utilisez-le dans `render()` comme n'importe quelle valeur. Un `computed()` se met à jour seul, et ne s'exécute de nouveau que si quelque chose qu'il lit a changé.

En TypeScript, mettez-le dans le store dès le départ, avec un type de retour : `missing: computed((): number => ...)`. Donnez aussi son type à une liste vide : `names: [] as string[]`. Un getter (`get missing()`) marche aussi, mais s'exécute à nouveau à chaque lecture. `computed()` garde son résultat.

## Vous utilisez déjà React ou Preact ?

Utilisez seulement le store. Vous pourrez ensuite passer les composants un par un, ou pas du tout :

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

Le composant se redessine quand quelque chose qu'il a lu change.

## Faire plus avec le même objet

```js
import { json, onUpdate } from "jods";
import { history } from "jods/history";
import { persist } from "jods/persist";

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

Chaque extra s'importe séparément, vous n'envoyez donc que ce que vous utilisez :

| Vous voulez | Utilisez |
| --- | --- |
| Créer des composants sans framework | [`jods/element` et `jods/html`](./guides/web-components) |
| Utiliser React, Preact, Remix ou React Router | [Intégrations frameworks](./guides/framework-integrations) |
| Annuler et rétablir | [`jods/history`](./time-travel-debugging) |
| Garder l'état après un rechargement, dans chaque onglet | [`jods/persist`](./guides/save-and-share) |
| Le partager entre personnes | [`jods/live`](./guides/save-and-share#with-everybody-else) |
| Afficher les données dès qu'elles arrivent | [`jods/stream`](./streaming) |
| Traduire votre application | [`jods/i18n`](./i18n) |

Le cœur n'a aucune dépendance. Voir les [tailles exactes](./bundle-size).

## Ensuite

- [⚡ Démarrage rapide : un compteur de glands](./tutorials/quickstart) (5-10 minutes)
- [🌀 L'idée derrière jods](./dynamics-system), en un exemple
- [🧩 Organiser votre état](./guides/complex-state-patterns) quand l'application grandit
- [⚡ Quel outil choisir](./guides/performance-best-practices), sur une page
- [🧠 Créer un portail de chat LLM](./tutorials/llm-portal) (30 minutes)

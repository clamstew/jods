# 🐿️ 🦆 Introduction à jods

> **Votre état est un objet ordinaire. Modifiez-le, et la page suit.**

```js
import { store } from "jods";

const stash = store({ acorns: [], goal: 3 });

stash.acorns.push("oak"); // everything that shows the acorns updates
```

Il n'y a ni actions, ni reducers, ni setters à apprendre. Vous lisez et écrivez un store comme n'importe quel objet, à toute profondeur.

## Installation

```bash
npm install jods
```

## Des valeurs qui dépendent d'autres valeurs

```js
import { computed } from "jods";

stash.missing = computed(() => stash.goal - stash.acorns.length);
stash.missing; // 2
```

Un `computed()` se met à jour seul, et ne s'exécute de nouveau que si quelque chose qu'il lit a changé. En TypeScript, mettez-le dans le store dès le départ, avec un type de retour : `missing: computed((): number => ...)`. Un getter ordinaire (`get missing()`) ne se met pas à jour.

## L'afficher

Avec un Web Component :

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

**Vous utilisez déjà React ou Preact ?** Utilisez seulement le store. Vous pourrez ensuite passer les composants un par un, ou pas du tout :

```jsx
import { useJods } from "jods/react"; // or "jods/preact"

function AcornStash() {
  const { missing } = useJods(stash);
  return <button onClick={() => stash.acorns.push("oak")}>{missing} to go</button>;
}
```

Le composant se redessine quand le store change. Vous ne vous abonnez pas, et il n'y a rien à nettoyer.

## Faire plus avec le même objet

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

Chaque extra s'importe séparément, vous n'envoyez donc que ce que vous utilisez :

| Vous voulez | Utilisez |
| --- | --- |
| Créer des composants sans framework | [`jods/element` et `jods/html`](https://jods.run/fr/guides/web-components.md) |
| Utiliser React, Preact, Remix ou React Router | [Intégrations frameworks](https://jods.run/fr/guides/framework-integrations.md) |
| Annuler et rétablir | [`jods/history`](https://jods.run/fr/time-travel-debugging.md) |
| Garder l'état après un rechargement | [`jods/persist`](https://jods.run/fr/state-persistence.md) |
| Partager l'état entre personnes ou onglets | [`jods/sync`](https://jods.run/fr/sync/framework-integration.md) |
| Afficher les données dès qu'elles arrivent | [`jods/stream`](https://jods.run/fr/streaming.md) |
| Traduire votre application | [`jods/i18n`](https://jods.run/fr/i18n.md) |

Le cœur n'a aucune dépendance. Voir les [tailles exactes](https://jods.run/fr/bundle-size.md).

## Ensuite

- [⚡ Démarrage rapide : un compteur de glands](https://jods.run/fr/tutorials/quickstart.md) (5-10 minutes)
- [🧩 Organiser votre état](https://jods.run/fr/guides/complex-state-patterns.md) quand l'application grandit
- [⚡ Quel outil choisir](https://jods.run/fr/guides/performance-best-practices.md), sur une page
- [🧠 Créer un portail de chat LLM](https://jods.run/fr/tutorials/llm-portal.md) (30 minutes)

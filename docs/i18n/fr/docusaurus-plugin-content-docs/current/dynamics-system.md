---
sidebar_position: 2
title: Qu'est-ce qu'un système de dynamiques ?
description: L'unique idée derrière jods, en un exemple
---

# 🌀 Qu'est-ce qu'un système de dynamiques ?

**Vous dites ce qui est vrai. Le reste en découle.** C'est l'idée derrière jods, et derrière son nom : **J**avaScript **O**bject **D**ynamics **S**ystem.

Un tableur fonctionne de la même façon. Vous tapez un nombre dans une cellule, et les totaux et le graphique suivent. Personne ne dit au graphique de se mettre à jour.

## Trois parties

**1. Les faits.** Ce que vous savez, dans un objet ordinaire :

```js
import { store, computed, onUpdate } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const stash = store({ acorns: 0, goal: 10 });
```

**2. Les règles.** Ce qui découle des faits :

```js
stash.missing = computed(() => Math.max(0, stash.goal - stash.acorns));
stash.full = computed(() => stash.missing === 0);
```

**3. Les réactions.** Ce à quoi le monde doit ressembler :

```js
class AcornStash extends JodsElement {
  render() {
    return html`<p>${stash.full ? "Full!" : `${stash.missing} to go`}</p>`;
  }
}
AcornStash.define("acorn-stash");

onUpdate(stash, () => {
  document.title = stash.full ? "Full!" : "Gathering";
});
```

Changez maintenant un fait :

```js
stash.acorns = 10;
```

`missing` vaut 0, `full` vaut true, la page affiche « Full! », et le titre de l'onglet aussi. La ligne qui a fait le changement ne sait rien d'eux.

## Pourquoi ne pas le faire à la main ?

Sans cela, chaque changement doit se souvenir de tout ce qui dépend de lui :

```js
let acorns = 0;
let goal = 10;

function addAcorn() {
  acorns++;
  showMissing();
  showFull();
  setTitle();
}

function setGoal(next) {
  goal = next;
  showMissing();
  showFull(); // forgot setTitle(): the title is now wrong
}
```

L'application se complique à chaque nouvel élément de la page. Avec des règles et des réactions, un nouvel élément n'est qu'un lecteur de plus, et le code qui change les faits reste tel quel.

## Ce que vous y gagnez

- **Un seul endroit pour chaque fait.** Vous n'avez pas à accorder `full` avec `acorns`. Il est calculé.
- **Moins de travail pour le navigateur.** jods note ce que lit chaque règle et chaque réaction. Un changement n'exécute que celles qui le lisent.
- **Annuler, enregistrer et synchroniser.** Les faits sont un objet ordinaire, donc [`history`](./time-travel-debugging), [`persist`](./state-persistence) et [`sync`](./sync/framework-integration) peuvent noter, enregistrer ou envoyer les changements.
- **Un travail plus simple pour un agent de code.** Pour ajouter une fonction, il change un fait ou ajoute une règle. Il n'a pas à chercher tous les endroits à prévenir.

## Trois habitudes

1. **Gardez des faits, pas des résultats.** Si une valeur se calcule, faites-en un `computed()`.
2. **Changez l'objet lui-même.** `stash.goal = 5`, pas une nouvelle copie du store.
3. **Des règles sans effets.** Un `computed()` calcule seulement une valeur. Enregistrer, envoyer ou écrire dans la console se fait dans un gestionnaire d'événement ou dans `onUpdate`.

## Ensuite

- [🔁 Ce qui se passe quand vous écrivez](./guides/state-update-flow) : ce qui s'exécute tout de suite, et ce qui s'exécute juste après
- [🧩 Organiser votre état](./guides/complex-state-patterns) : un store ou plusieurs
- [🧱 Web Components](./guides/web-components) : la page comme réaction

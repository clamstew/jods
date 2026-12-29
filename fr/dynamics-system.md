# Qu'est-ce qu'un système dynamique ?

> L'unique idée derrière jods, en un exemple

# 🌀 Qu'est-ce qu'un système dynamique ?

**Vous dites ce qui est vrai. Le reste en découle.** C'est l'idée derrière jods, et derrière son nom : **J**S**O**N **D**ynamics **S**ystem.

Un tableur fonctionne de la même façon. Vous tapez un nombre dans une cellule, et les totaux et le graphique suivent. Personne ne dit au graphique de se mettre à jour.

## Trois parties

D'abord, vos outils :

```js
import { store, computed, onUpdate } from "jods"; // faits, règles, réactions
import { JodsElement } from "jods/element"; // un composant
import { html } from "jods/html"; // ce qu'il affiche
```

**1. Les faits.** Ce que vous savez, dans un objet ordinaire :

```js
const stash = store({ acorns: 0, goal: 10 });
```

**2. Les règles.** Ce qui découle des faits :

```js
stash.missing = computed(() => Math.max(0, stash.goal - stash.acorns));
stash.full = computed(() => stash.missing === 0);
```

**3. Les réactions.** Ce que les gens doivent voir :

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

`missing` vaut 0, `full` vaut true, et le titre de l'onglet affiche « Full! ». Un instant plus tard, la page aussi. La ligne qui a fait le changement ne sait rien d'eux.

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
- **Moins de travail pour le navigateur.** jods note ce que lit chaque règle et chaque composant, et ne réexécute que ceux-là. Dans React, `useJods` suit la même règle. Dans Preact, `useJods` exécute encore le composant à chaque changement du store.
- **Annuler, enregistrer et synchroniser.** Les faits sont un objet ordinaire, donc [`history`](https://jods.run/fr/time-travel-debugging.md), [`persist`](https://jods.run/fr/state-persistence.md) et [`sync`](https://jods.run/fr/sync/framework-integration.md) peuvent noter, enregistrer ou envoyer les changements.
- **Moins d'endroits où chercher, pour vous et pour un agent de code.** Pour ajouter une fonctionnalité, changez un fait ou ajoutez une règle. Pas besoin de chercher tous les endroits à prévenir.

## Trois habitudes

1. **Gardez des faits, pas des résultats.** Si une valeur se calcule, faites-en un `computed()`.
2. **Changez l'objet lui-même.** `stash.goal = 5`, pas une nouvelle copie du store.
3. **Des règles sans effets.** Un `computed()` calcule seulement une valeur. Enregistrer, envoyer ou écrire dans la console se fait dans un gestionnaire d'événement ou dans `onUpdate`.

## Ensuite

- [🔁 Ce qui se passe quand vous écrivez](https://jods.run/fr/guides/state-update-flow.md) : ce qui s'exécute tout de suite, et ce qui s'exécute juste après
- [🧩 Organiser votre état](https://jods.run/fr/guides/complex-state-patterns.md) : un store ou plusieurs
- [🧱 Web Components](https://jods.run/fr/guides/web-components.md) : la page comme réaction
- [⚖️ Comparaison](https://jods.run/fr/comparison.md) avec Redux, Zustand et d'autres

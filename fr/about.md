# À propos de jods

> Pourquoi jods existe, ce qu'il met en premier et d'où il vient

# ✨ À propos de jods

**jods vous aide à créer des applications web correctes avec moins de code**, qu'il soit écrit par vous, par un agent de code ou par les deux.

Le nom vient de JSON [Dynamics System](https://jods.run/fr/dynamics-system.md) : modifiez un objet ordinaire, et la page suit.

## Pourquoi une bibliothèque de plus ?

Les navigateurs ont déjà des composants, des événements et des formulaires. Il leur manque un moyen simple de garder la page en accord avec vos données. jods ajoute cela, et peu d'autres choses.

- **Peu à apprendre.** L'état est un objet, et un composant est une classe avec une méthode, `render()`.
- **Moins de code.** Les trois composants de [notre comparaison](https://jods.run/fr/guides/web-components.md#by-hand) ont demandé moins de la moitié du code des trois mêmes écrits à la main. Les versions écrites à la main étaient plus légères à télécharger, et le plus souvent plus rapides.
- **Pour les agents de code aussi.** Il y a un [`llms.txt`](https://jods.run/llms.txt) à leur faire lire. Dans [notre premier test](https://github.com/clamstew/jods/blob/main/bench/agents/RESULTS.md), les agents ont réussi 98 % des tests cachés avec jods et avec lit-html, et tous avec React et Preact. Les applications avec jods avaient un quart de lignes en moins que celles avec React, mais il a fallu plus de tokens pour les écrire. Face à Svelte et Vue, l'avance en nombre de lignes venait d'[une seule application sur trois](https://github.com/clamstew/jods/blob/main/bench/agents/least/RESULTS.md).

## Ce qui passe en premier

Quand deux objectifs s'opposent, le plus haut l'emporte :

1. **Correct.** Ne jamais perdre ni divulguer les données de quelqu'un.
2. **Clair.** L'appel évident fonctionne, et un mauvais appel échoue de façon visible.
3. **Moins de code** pour vous.
4. **Petit.** Vous ne téléchargez que ce que vous importez, et le cœur n'a aucune dépendance.
5. **Rapide.**

La [constitution](https://github.com/clamstew/jods/blob/main/CONSTITUTION.md) contient la liste complète et les questions encore ouvertes.

## Ce que jods n'est pas

- **Un framework complet.** Vous choisissez votre routeur, vos styles et vos composants.
- **Un outil pour écrire un même texte à plusieurs.** Quand beaucoup de personnes modifient le même texte, utilisez [Yjs](https://yjs.dev) ou [Automerge](https://automerge.org).
- **Une bibliothèque utilisée depuis des années.** jods est jeune, et des agents d'IA en ont écrit la plus grande partie. La version 4 est la première que nous recommandons en production. Nous la testons sérieusement et publions ce que nous trouvons, bon ou mauvais.

Pour choisir entre jods et d'autres bibliothèques, voyez la [comparaison](https://jods.run/fr/comparison.md).

## Les débuts

[Clay Stewart](https://github.com/clamstew) voulait un nom court sur npm. La première idée était une file de tâches : jods, pour « jobs ». Un soir d'avril 2025, il a écrit un README pour autre chose, un objet qui prévient votre code quand il change, puis la plus grande partie de la bibliothèque.

- **Printemps 2025 :** React et Preact en quelques jours. Ensuite, un suivi de qui lit quoi, pour qu'un changement n'atteigne que ses lecteurs. Puis Remix.
- **Décembre 2026 :** une équipe d'agents de code l'a reconstruite, a ajouté les Web Components et a corrigé les bugs que chacun a trouvés dans le travail des autres.
- **Version 4, décembre 2026 :** la première version pour la production, avec les Web Components d'abord. [Ce qui a changé](https://jods.run/fr/upgrading.md#from-version-3).
- **Version 5 :** moins de mémoire et moins de code. [Ce qui a changé](https://jods.run/fr/upgrading.md).
- **Version 6 :** annulation basée sur les changements, `onUpdate` ne suit que ce qu'il lit, `jods/context` est retiré, et sync n'a plus de limite de taille de message par défaut. [Ce qui a changé](https://jods.run/fr/upgrading.md#from-version-5).
- **Version 7 :** ceux qui écoutent sont prévenus une seule fois, quand votre code a fini. `onUpdate()` et `json()` remplacent `subscribe()` et `getState()`. `jods/live` enregistre un store en une ligne, et le montre sur tous les autres écrans. [Ce qui a changé](https://jods.run/fr/upgrading.md#from-version-6).

Sur la page d'accueil, il y a **Pip**, l'écureuil qui garde vos données, et **Dewey**, le canard qui écrit le code.

## Participer

Vous avez trouvé un bug, ou quelque chose d'étrange dans ces pages ? [Ouvrez une issue](https://github.com/clamstew/jods/issues). Pour changer quelque chose vous-même, commencez par le [guide de contribution](https://github.com/clamstew/jods/blob/main/CONTRIBUTING.md).

Retrouvez Clay ici :

- [GitHub](https://github.com/clamstew)
- [X](https://x.com/clay_stewart)
- [LinkedIn](https://www.linkedin.com/in/claystewart/)

---
sidebar_position: 30
title: À propos de jods
description: Pourquoi jods existe, ce qu'il met en premier et d'où il vient
---

# ✨ À propos de jods

**jods veut que des applications web correctes demandent moins de code**, qu'il soit écrit par vous, par un agent de code ou par les deux.

Le nom vient de JavaScript Object [Dynamics System](./dynamics-system) : modifiez un objet ordinaire, et la page suit.

## Pourquoi une bibliothèque de plus ?

Les navigateurs ont déjà des composants, des événements et des formulaires. Il leur manque un moyen simple de garder la page en accord avec vos données. jods ajoute cela, et peu d'autres choses.

- **Peu à apprendre.** L'état est un objet, et un composant est une classe avec une méthode, `render()`.
- **Moins de code.** Les trois composants de [notre comparaison](./guides/web-components#by-hand) ont demandé moins de la moitié du code des trois mêmes écrits à la main. À la main, ils étaient plus légers et plus rapides.
- **Adapté aux agents de code.** Avec des objets ordinaires et du HTML ordinaire, il y a moins de façons de se tromper. Il y a aussi un [`llms.txt`](https://jods.run/llms.txt) à leur faire lire. Nous n'avons pas encore prouvé que les agents travaillent mieux avec jods. [Nous comptons le tester](https://github.com/clamstew/jods/issues/304).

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
- **Un outil pour écrire un même texte à plusieurs.** Quand beaucoup de personnes modifient le même texte ou la même liste, utilisez [Yjs](https://yjs.dev) ou [Automerge](https://automerge.org).
- **Ancien et éprouvé.** jods est jeune, et en grande partie écrit par des agents d'IA. Nous le testons sérieusement et disons ce que nous trouvons, même quand c'est mauvais.

Pour choisir entre jods et d'autres bibliothèques, voyez la [comparaison](./comparison).

## Les débuts

[Clay Stewart](https://github.com/clamstew) voulait le nom sur npm. La première blague était une file de tâches : jods, pour « jobs ». En avril 2025, il a écrit le README, puis la bibliothèque le même soir : un objet que l'on peut modifier, et du code qui en est informé.

- **Printemps 2025 :** les signals, pour qu'un changement n'atteigne que ce qui le lit. Puis React, Preact et Remix.
- **Décembre 2026 :** une reconstruction par une équipe d'agents de code, avec les Web Components, et les bugs que chacun a trouvés dans le travail des autres.
- **Version 4, décembre 2026 :** les Web Components d'abord. [Ce qui a changé](./upgrading).

**Pip** l'écureuil tient vos données. **Dewey** le canard écrit le code.

## Participer

Vous avez trouvé un bug, ou quelque chose d'étrange dans ces pages ? [Ouvrez une issue](https://github.com/clamstew/jods/issues). Pour changer quelque chose vous-même, commencez par le [guide de contribution](https://github.com/clamstew/jods/blob/main/CONTRIBUTING.md).

Retrouvez Clay ici :

- [GitHub](https://github.com/clamstew)
- [X](https://x.com/clay_stewart)
- [LinkedIn](https://www.linkedin.com/in/claystewart/)

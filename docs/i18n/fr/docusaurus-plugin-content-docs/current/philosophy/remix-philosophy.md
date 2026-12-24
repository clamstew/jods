---
title: La philosophie derrière Remixing Remix
description: Ce qu'un store jods apporte aux loaders, actions et formulaires
sidebar_position: 3
---

# La philosophie derrière Remixing Remix

Remix a repris ce qui marchait sur le web des débuts : le serveur envoie une page, et un formulaire change les données. Rails a montré combien de code on peut s'épargner quand le cas habituel a une place fixe.

`jods/remix` réunit les deux. Tout ce qui concerne un type de données a sa place dans `defineStore()` :

| Question | Dans `defineStore()` |
| --- | --- |
| À quoi cela ressemble ? | `schema` et `defaults` |
| D'où cela vient ? | `loader` |
| Comment cela peut changer ? | `handlers` |

Une route exporte ensuite le loader et l'action, et le composant affiche l'état.

## Ce que ce n'est pas

**Ce n'est pas un même état à deux endroits.** Le serveur envoie une copie, et le navigateur a dès lors son propre store. Le serveur n'apprend un changement que lorsqu'un formulaire est envoyé. Votre base de données reste le seul endroit qui fait foi.

Pour un état dont seule la page a besoin, un [`store()`](../api-reference) ordinaire est plus simple.

## Suite

- [Remix](/remix) et [React Router](/react-router)
- [Motifs courants](/remix/common-patterns)

---
title: La philosophie derrière Remixing Remix
description: Comment jods apporte des conventions de type Rails à Remix pour une expérience full-stack plus fluide
sidebar_position: 3
---

# La philosophie derrière Remixing Remix

## Une brève histoire des modèles de développement web

L'évolution du développement web nous a fait passer par plusieurs paradigmes :

1. **Rendu serveur traditionnel** - PHP, Rails, Django (années 2000)

   - Le serveur générait tout le HTML
   - Les formulaires étaient soumis à des endpoints qui renvoyaient de nouvelles pages
   - Modèle mental simple avec un flux de données clair

2. **Révolution SPA côté client** (années 2010)

   - Les frameworks JavaScript ont pris en charge le rendu
   - Récupération de données basée sur des API
   - UX puissante, mais gestion d'état complexe
   - Souvent déconnectée de la logique côté serveur

3. **Le retour de Remix aux principes serveur** (années 2020)
   - A ramené les formulaires et l'amélioration progressive
   - Rendu côté serveur avec hydratation côté client
   - Routage imbriqué avec chargement de données
   - Modèle mental simplifié avec des frontières claires

## Où s'inscrit jods : Remixing the Remix

Remix a réintroduit de nombreux avantages du rendu serveur traditionnel tout en conservant les capacités modernes du frontend. Mais nous avons vu l'occasion d'aller plus loin en ajoutant des principes de type Rails de « convention plutôt que configuration » :

### La philosophie Rails appliquée à Remix

[Ruby on Rails](https://rubyonrails.org/) a révolutionné le développement web par son approche opinionnée et son accent sur le bonheur du développeur. Parmi ses principes clés :

- **Convention plutôt que configuration** - Des valeurs par défaut raisonnables qui « marchent tout simplement »
- **Ne vous répétez pas (DRY)** - Minimiser la redondance dans votre code
- **Modèle Active Record** - Des modèles qui savent comment se persister

jods apporte ces principes à Remix via :

1. **Objets durables et réutilisables**

   - L'état serveur et client unifié dans un seul modèle
   - Des objets qui savent s'hydrater, se persister et se valider
   - Synchronisés automatiquement sur tout le stack

2. **Couche de données déclarative**

   - Définissez votre modèle de données une fois, utilisez-le partout
   - Typé de façon sûre dans toute l'application
   - Actions implicites qui n'exigent pas de gestionnaires manuels

3. **Gestion des formulaires fondée sur des conventions**
   - Des formulaires qui dispatchent automatiquement vers les bonnes actions
   - Validation intégrée avec des schémas Zod
   - Amélioration progressive qui fonctionne avec ou sans JavaScript

## Le meilleur de tous les mondes

jods vise à combiner :

- L'approche server-first de Remix et le routage imbriqué
- La philosophie de convention plutôt que configuration de Rails
- Le typage fort et l'expérience développeur du TypeScript moderne
- Le modèle de composants de React et les capacités côté client

Le résultat est une expérience de développement à la fois familière pour ceux qui se souviennent de la simplicité du développement Rails/PHP, et pleinement équipée pour les exigences des applications modernes.

## Premiers pas avec Remix sur jods

Si vous êtes prêt à essayer cette approche unifiée :

- [Guide d'intégration Remix](/remix)
- [Vue d'ensemble de l'intégration Remix](/remix)
- [Motifs courants Remix](/remix/common-patterns)

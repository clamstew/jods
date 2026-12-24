---
id: emoji-standards
title: 🎭 Guide des standards d'emojis
---

# 🎭 Guide des standards d'emojis pour jods ✨

Ce document décrit l'usage standardisé des emojis dans la documentation et le code de jods. Un usage cohérent aide à maintenir un langage visuel uni et améliore la reconnaissance des concepts dans les différentes parties du code et de la documentation.

## 📦 Concepts cœur

| Emoji | Concept                  | Usage                                                                 |
| ----- | ------------------------ | --------------------------------------------------------------------- |
| 📦    | **Store/État**           | Conteneurs d'état cœur et fonctionnalités liées au stockage           |
| 🧠    | **Valeurs calculées**    | Toutes les références aux valeurs calculées et à l'état dérivé        |
| 🔄    | **Réactivité**           | Mises à jour réactives, abonnements et changements d'état             |
| 📷    | **Instantanés**          | Pour `json()` et la fonctionnalité de sérialisation                   |
| 🔍    | **Détection de diff**    | Fonctionnalité de diff et de comparaison                              |
| 🕰️    | **Voyage dans le temps** | Fonctions d'historique et de débogage par voyage dans le temps        |
| 👂    | **Abonnements**          | Écouteurs et mécanismes d'abonnement comme `onUpdate`                 |

## ⚡ Intégrations de frameworks

| Emoji | Framework  | Usage                                          |
| ----- | ---------- | ---------------------------------------------- |
| ⚛️    | **React**  | Intégration React et hooks                     |
| ⚡    | **Preact** | Intégration Preact et performance              |
| 💿    | **Remix**  | Intégration Remix et fonctionnalités serveur   |

## 📚 Organisation de la documentation

| Emoji | Section                    | Usage                                                      |
| ----- | -------------------------- | ---------------------------------------------------------- |
| 📋    | **Exemples**               | Échantillons de code et exemples d'utilisation             |
| 📚    | **Référence de l'API**     | Documentation des fonctions et détails techniques          |
| 🚀    | **Pour commencer**         | Matériel d'introduction et démarrages rapides              |
| 🔧    | **Configuration**          | Instructions d'installation et options de configuration    |
| ✨    | **Fonctionnalités**        | Points forts et capacités                                  |
| 🛠️    | **Guide du mainteneur**    | Instructions de développement et de maintenance            |

## ⭐ Qualités du produit

| Emoji | Qualité            | Usage                                              |
| ----- | ------------------ | -------------------------------------------------- |
| ☁️    | **Zéro deps**      | Mettre en avant l'absence de dépendances           |
| 🧩    | **Minimal**        | Souligner une API minimale et la simplicité        |
| 📐    | **Typé**           | Prise en charge TypeScript et sûreté des types     |
| ⚡    | **Rapide**         | Bénéfices de performance et optimisations          |
| 🧬    | **Simple**         | Modèle mental simple et facilité d'usage           |

## 🐿️🦆 Mascottes/Marque

Les mascottes écureuil et canard 🐿️ 🦆 doivent être utilisées de façon cohérente pour représenter la marque jods :

- 🐿️ - Souvent utilisée pour la modélisation des données et la structure
- 🦆 - Souvent utilisée pour les composants et l'intégration UI

## 💫 Identité du projet

| Emoji | Usage                                              |
| ----- | -------------------------------------------------- |
| 💫    | Marqueur principal du logo / de la marque jods     |
| ✨    | Points forts des fonctionnalités et capacités magiques |

## 🔧 Bonnes pratiques

1. **Cohérence** ✅ : utilisez le même emoji pour le même concept dans toute la documentation
2. **Clarté** 🔍 : choisissez des emojis qui représentent clairement le concept
3. **Modération** ⚖️ : n'abusez pas des emojis ; ils doivent enrichir, pas distraire
4. **Accessibilité** ♿ : incluez toujours des descriptions textuelles à côté des emojis

## 💻 Implémentation dans les commentaires de code

```js
// 📦 Création du store
const myStore = store({ count: 0 });

// 🧠 Valeur calculée
myStore.doubled = computed(() => myStore.count * 2);

// 🔄 Gestion de la réactivité
onUpdate(myStore, (newState) => {
  console.log("État mis à jour !");
});

// 📷 Instantané
const snapshot = json(myStore);

// 🔍 Détection de diff
const changes = diff(oldState, newState);

// 🕰️ Voyage dans le temps
const myHistory = history(myStore);

// 👂 Abonnement
onUpdate(myStore, (state) => console.log("Store mis à jour"));
```

## 🔄 Revue et mises à jour

Ce guide d'emojis doit être revu périodiquement pour s'assurer qu'il reste pertinent et cohérent avec le développement de jods. De nouveaux concepts peuvent nécessiter de nouvelles associations d'emojis, qui doivent être ajoutées à ce guide.

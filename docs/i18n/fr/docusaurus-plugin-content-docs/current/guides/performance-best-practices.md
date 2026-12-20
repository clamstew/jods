---
sidebar_position: 2
title: Bonnes pratiques de performance
description: Optimisez votre implémentation jods pour des performances maximales
---

# Bonnes pratiques de performance

## Introduction

jods est conçu pour être léger et efficace, mais, comme pour tout système de gestion d'état réactif, un usage inadapté peut entraîner des problèmes de performance. Ce guide présente les bonnes pratiques pour que votre implémentation jods reste performante, même avec des structures d'état complexes.

## Comprendre la réactivité dans jods

jods utilise un système de réactivité basé sur des proxies pour suivre l'accès aux propriétés et leurs mutations. Lorsque vous mettez à jour une propriété, jods :

1. Détecte le changement via son gestionnaire de proxy
2. Compare la nouvelle valeur à l'ancienne
3. Met à jour l'état interne
4. Notifie les abonnés du changement

Comprendre ce flux aide à optimiser vos motifs d'utilisation.

## Principes clés de performance

### 1. Réduire les abonnements inutiles

Chaque abonnement ajoute un coût aux mises à jour d'état. Tenez compte de ces pratiques :

```js
// ❌ S'abonner à tout
store.subscribe(() => {
  // Se relance à CHAQUE changement d'état
  doSomething();
});

// ✅ S'abonner à des chemins précis
store.subscribe(() => {
  // Ne s'exécute que lorsque user.preferences change
  doSomething();
}, [["user", "preferences"]]);
```

### 2. Utiliser efficacement les propriétés calculées

Les propriétés calculées ne sont recalculées que lorsque leurs dépendances changent :

```js
// ❌ Recalculer dans un abonné
store.subscribe(() => {
  const total = store.items.reduce((sum, item) => sum + item.price, 0);
  updateTotal(total);
});

// ✅ Utiliser des propriétés calculées
store.total = computed(() => {
  return store.items.reduce((sum, item) => sum + item.price, 0);
});
store.subscribe(() => {
  updateTotal(store.total);
}, [["total"]]);
```

### 3. Éviter l'imbrication profonde lorsque c'est possible

Un état trop imbriqué peut poser des problèmes de performance :

```js
// ❌ Imbrication très profonde
store.level1.level2.level3.level4.level5.value = newValue;

// ✅ Structures plus plates
store.settings = {
  ui: {
    /* Paramètres d'UI */
  },
  data: {
    /* Paramètres de données */
  },
  permissions: {
    /* Paramètres de permissions */
  },
};
```

### 4. Gérer correctement les structures de données complexes

jods gère de façon optimisée les références circulaires et les objets complexes :

```js
// ✅ jods gère les références circulaires avec élégance
const user = { name: "Alice" };
user.self = user; // Référence circulaire
store.user = user; // Cela fonctionne bien dans jods
```

Évitez toutefois de créer des références circulaires sans nécessité, car elles ajoutent de la complexité.

### 5. Regrouper les mises à jour lorsque c'est possible

Lorsque vous effectuez plusieurs mises à jour liées, les regrouper peut améliorer les performances :

```js
// ❌ Plusieurs mises à jour individuelles
store.user.firstName = "John";
store.user.lastName = "Doe";
store.user.email = "john@example.com";

// ✅ Une seule mise à jour groupée (amélioration future)
// API de regroupement à venir :
// batch(() => {
//   store.user.firstName = 'John';
//   store.user.lastName = 'Doe';
//   store.user.email = 'john@example.com';
// });

// ✅ Approche alternative par affectation d'objet
store.user = {
  ...store.user,
  firstName: "John",
  lastName: "Doe",
  email: "john@example.com",
};
```

### 6. Optimiser la structure de l'état selon les motifs d'accès

Structurez votre état selon la façon dont il est consulté :

```js
// ❌ Structure mal alignée avec les motifs d'accès
// Si vous accédez souvent aux permissions utilisateur mais rarement aux préférences
store.user = {
  info: {
    /* ... */
  },
  preferences: {
    /* ... */
  },
  permissions: {
    /* ... */
  },
};

// ✅ Structure alignée avec les motifs d'accès
store.userInfo = {
  /* ... */
};
store.userPreferences = {
  /* ... */
}; // Accès rare
store.userPermissions = {
  /* ... */
}; // Accès fréquent
```

## Techniques avancées de performance

### Utiliser des fonctions de sélection pour des abonnements précis

Créez des fonctions de sélection pour cibler des parties précises de votre état :

```js
const selectActiveUsers = (store) =>
  store.users.filter((user) => user.status === "active");

// Dans un composant React :
const activeUsers = useSelector(store, selectActiveUsers);
```

### Mémoïser les calculs coûteux

Pour des calculs coûteux qui ne changent pas souvent :

```js
let lastInputs = null;
let lastResult = null;

store.expensiveComputation = computed(() => {
  const inputs = [store.data1, store.data2];

  // Si les entrées n'ont pas changé, renvoyer le résultat en cache
  if (
    lastInputs &&
    lastInputs[0] === inputs[0] &&
    lastInputs[1] === inputs[1]
  ) {
    return lastResult;
  }

  // Calculer le nouveau résultat
  lastInputs = [...inputs];
  lastResult = performExpensiveCalculation(inputs);
  return lastResult;
});
```

### Tenir compte de la taille des structures de données

Les grands tableaux ou les objets très imbriqués peuvent affecter les performances :

```js
// ❌ Stocker trop dans un seul store
store.allItems = [...thousandsOfItems];

// ✅ Pagination ou virtualisation
store.currentPageItems = items.slice(pageStart, pageEnd);
store.pagination = {
  currentPage: 1,
  totalPages: Math.ceil(items.length / pageSize),
  pageSize: 20,
};
```

## Fonctionnalités de performance à venir

L'équipe jods travaille sur plusieurs améliorations axées sur la performance :

1. **API de mises à jour groupées** : regrouper plusieurs mises à jour pour réduire le coût des notifications
2. **Support du middleware** : intercepter les opérations du store pour des optimisations personnalisées
3. **API de sélection améliorée** : abonnements plus ciblés pour une réactivité précise

## Débogage des performances

Si vous rencontrez des problèmes de performance :

1. Vérifiez le nombre et la portée de vos abonnements
2. Examinez la structure de votre objet d'état
3. Cherchez une imbrication profonde inutile ou des références circulaires
4. Envisagez d'utiliser des propriétés calculées plus granulaires
5. Vérifiez que vous n'exécutez pas de calculs coûteux dans les callbacks d'abonnement

## Pour aller plus loin

- [Référence de l'API](../api-reference.md) - Informations détaillées sur l'API
- [Réactivité à grain fin](../fine-grained-reactivity.md) - Plongée dans le système de réactivité
- [Exemples](../examples.md) - Exemples de code illustrant les bonnes pratiques

# Flux de mise à jour de l'état

> Guide visuel pour comprendre comment jods gère les mises à jour d'état

Ce guide propose une explication visuelle de la façon dont jods traite les mises à jour d'état, afin de vous aider à comprendre la mécanique interne de la bibliothèque.

## Flux de base d'une mise à jour d'état

Lorsque vous mettez à jour une valeur dans un store jods, plusieurs étapes se succèdent :

```
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐
│                 │         │                 │         │                 │
│  Affectation    │         │  Le gestionnaire│         │  Traitement de  │
│  de propriété   │────────▶│  de proxy       │────────▶│  la mise à      │
│                 │         │  intercepte     │         │  jour d'état    │
└─────────────────┘         └─────────────────┘         └─────────────────┘
                                                                │
                                                                │
                                                                ▼
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐
│                 │         │                 │         │                 │
│  Notifications  │◀────────│  Suivi des      │◀────────│  Détection de   │
│  aux abonnés    │         │  dépendances    │         │  changement     │
│                 │         │                 │         │  de valeur      │
└─────────────────┘         └─────────────────┘         └─────────────────┘
```

### 1. Affectation de propriété

Tout commence lorsque vous affectez une valeur à une propriété de votre store :

```js
store.user.name = "Alice";
```

### 2. Le gestionnaire de proxy intercepte

Le gestionnaire de proxy de jods intercepte cette opération d'affectation :

```js
// Dans le gestionnaire de proxy de jods
set(target, prop, value, receiver) {
  // Vérifier si la valeur change réellement
  const currentVal = Reflect.get(target, prop, receiver);
  const valueActuallyChanged = !Object.is(currentVal, value);

  // Poursuivre la mise à jour si la valeur change
  if (valueActuallyChanged) {
    // ...le traitement continue
  }

  return true;
}
```

### 3. Traitement de la mise à jour d'état

jods traite la mise à jour et gère des cas particuliers tels que :

- Les propriétés calculées
- Les références circulaires
- Les changements de type (par exemple, d'objet vers primitif)

### 4. Détection de changement de valeur

La bibliothèque détermine si la valeur a réellement changé :

```js
// Seulement si la valeur a vraiment changé (et n'est pas simplement la même référence)
// nous notifions les abonnés
if (valueActuallyChanged) {
  notifySubscribers(path);
}
```

### 5. Suivi des dépendances

jods identifie quelles propriétés calculées et quels abonnés dépendent de la valeur qui a changé :

```
┌───────────────────┐
│ store.user.name   │──────┐
└───────────────────┘      │
                           │  dépend de
┌───────────────────┐      │
│ store.displayName │◀─────┘
└───────────────────┘
```

### 6. Notifications aux abonnés

Enfin, tous les abonnés concernés sont notifiés du changement :

```js
// Pseudocode de la notification
function notifySubscribers(path) {
  for (const subscriber of subscribers) {
    if (subscriber.watchesPath(path)) {
      subscriber.callback(currentState);
    }
  }
}
```

## Flux des propriétés calculées

Les propriétés calculées ajoutent une couche supplémentaire au flux de mise à jour :

```
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐
│                 │         │                 │         │                 │
│  La valeur      │         │  Propriété      │         │  Système de     │
│  d'état change  │────────▶│  calculée       │────────▶│  suivi des      │
│                 │         │  déclenchée     │         │  dépendances    │
└─────────────────┘         └─────────────────┘         └─────────────────┘
                                                                │
                                                                │
                                                                ▼
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐
│                 │         │                 │         │                 │
│  Notifications  │◀────────│  Cache de la    │◀────────│  Recalcul de la │
│  aux abonnés    │         │  valeur calculée│         │  valeur calculée│
│                 │         │                 │         │                 │
└─────────────────┘         └─────────────────┘         └─────────────────┘
```

Lorsque les dépendances d'une propriété calculée changent :

1. Le système de suivi des dépendances identifie les propriétés calculées concernées
2. jods ne recalcule la valeur calculée que si les dépendances ont changé
3. La nouvelle valeur calculée est mise en cache
4. Les abonnés de la propriété calculée sont notifiés

## Mises à jour imbriquées

Pour les mises à jour imbriquées, le flux est similaire mais inclut le suivi du chemin :

```
store.user.contact.address.city = 'New York';

Chemin : ['user', 'contact', 'address', 'city']
```

Cela génère plusieurs chemins de mise à jour :

```
['user', 'contact', 'address', 'city']
['user', 'contact', 'address']
['user', 'contact']
['user']
```

Chaque chemin est traité pour le suivi des dépendances.

## Gestion des références circulaires

jods gère les références circulaires avec un suivi spécial :

```
┌─────────────────┐                  ┌─────────────────┐
│                 │                  │                 │
│  Objet A        │                  │  Objet B        │
│                 │──────────────────▶                 │
│                 │                  │                 │
└─────────────────┘                  └─────────────────┘
         ▲                                    │
         │                                    │
         └────────────────────────────────────┘
```

Lors d'opérations comme `json()` ou `diff()`, jods détecte les cycles. `diff()`
parcourt des paires d'ancêtres, ainsi une propriété circulaire est signalée
comme `{ __circular: true }` sous n'importe quel nom de clé, tandis que les
références partagées non cycliques sont toujours comparées sur chaque chemin :

```js
// Pseudocode simplifié pour diff()
function walk(a, b, ancestorsA = new WeakMap(), ancestorsB = new WeakSet()) {
  if (a === b) return undefined;
  if (typeof a !== "object" || a === null || typeof b !== "object" || b === null) {
    return { __old: a, __new: b };
  }

  // Cycle par paires d'ancêtres : s'arrêter sous n'importe quel nom de clé
  if (ancestorsA.has(a) || ancestorsB.has(b)) {
    return { __circular: true };
  }

  ancestorsA.set(a, b);
  ancestorsB.add(b);

  // Comparer les clés / construire l'objet diff
  // ...

  ancestorsA.delete(a);
  ancestorsB.delete(b);
}
```

## Flux de mise à jour groupée (à venir)

La fonctionnalité de regroupement à venir modifiera légèrement le flux :

```
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐
│                 │         │                 │         │                 │
│  Plusieurs      │         │  Contexte       │         │  Collecter tous │
│  mises à jour   │────────▶│  de             │────────▶│  les            │
│  d'état         │         │  regroupement   │         │  changements    │
└─────────────────┘         └─────────────────┘         └─────────────────┘
                                                                │
                                                                │
                                                                ▼
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐
│                 │         │                 │         │                 │
│  Notifications  │◀────────│  Appliquer tous │◀────────│  Optimiser      │
│  aux abonnés    │         │  les            │         │  les            │
│  (une fois)     │         │  changements    │         │  changements    │
│                 │         │  d'un coup      │         │                 │
└─────────────────┘         └─────────────────┘         └─────────────────┘
```

Ce motif :

1. Collectera plusieurs changements dans une file
2. Optimisera les changements (par exemple, retirer les opérations redondantes)
3. Appliquera tous les changements en une seule opération
4. Notifiera les abonnés une seule fois, après application de tous les changements

## Schéma complet du flux interne

Ce schéma plus détaillé montre le flux interne complet :

```
┌───────────────────────────────────────────────────────────────┐
│                                                               │
│                      Code utilisateur                         │
│                                                               │
│   store.user.name = 'Alice';     console.log(store.fullName)  │
│         │                                  │                  │
└─────────┼──────────────────────────────────┼──────────────────┘
          ▼                                  ▼
┌─────────────────────┐             ┌──────────────────────┐
│                     │             │                      │
│  Gestionnaire set   │             │  Gestionnaire get    │
│  du proxy           │             │  du proxy            │
│                     │             │                      │
└─────────┬───────────┘             └──────────┬───────────┘
          │                                    │
          ▼                                    ▼
┌─────────────────────┐             ┌──────────────────────┐
│                     │             │                      │
│  Détection de       │             │  Suivi des           │
│  changement de      │             │  signaux             │
│  valeur             │             │                      │
└─────────┬───────────┘             └──────────┬───────────┘
          │                                    │
          ▼                                    │
┌─────────────────────┐                        │
│                     │                        │
│  Système de suivi   │◀───────────────────────┘
│  des dépendances    │
│                     │
└─────────┬───────────┘
          │
          ▼
┌─────────────────────┐             ┌──────────────────────┐
│                     │             │                      │
│  Propriétés         │────────────▶│  Calculer la valeur  │
│  calculées          │             │                      │
│  concernées         │             │                      │
└─────────┬───────────┘             └──────────┬───────────┘
          │                                    │
          ▼                                    │
┌─────────────────────┐                        │
│                     │◀───────────────────────┘
│  Système            │
│  d'abonnements      │
│                     │
└─────────┬───────────┘
          │
          ▼
┌───────────────────────────────────────────────────────────────┐
│                                                               │
│                    Callbacks des abonnés                      │
│                                                               │
│   Mises à jour UI    Effets de bord      Autres calculs       │
│                                                               │
└───────────────────────────────────────────────────────────────┘
```

## Points clés

Comprendre ce flux vous aide à optimiser votre usage de jods :

1. **Détection de changement de valeur** : jods ne déclenche des mises à jour que lorsque les valeurs changent réellement
2. **Efficacité des propriétés calculées** : les propriétés calculées ne se recalculent que lorsque les dépendances changent
3. **Abonnements par chemin** : abonnez-vous à des chemins précis pour des mises à jour plus efficaces
4. **Sécurité face aux références circulaires** : les références circulaires sont gérées avec élégance
5. **Mises à jour groupées (à venir)** : regrouperont les changements pour un traitement plus efficace

## Flux d'intégration aux frameworks

Lorsque vous utilisez jods avec React, Preact ou d'autres frameworks, le flux de mise à jour s'étend :

```
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐
│                 │         │                 │         │                 │
│  Mise à jour    │         │  Hook           │         │  Redessin du    │
│  du store jods  │────────▶│  d'intégration  │────────▶│  composant      │
│                 │         │  du framework   │         │                 │
└─────────────────┘         └─────────────────┘         └─────────────────┘
```

Par exemple, avec React :

```jsx
import { useStore } from "jods/react";

function UserProfile() {
  // Abonner le composant aux changements du store
  const store = useStore(userStore);

  // Le composant se redessine lorsque les parties pertinentes du store changent
  return <div>{store.user.name}</div>;
}
```

## Pour aller plus loin

Pour en savoir plus sur les mécanismes internes de jods :

- [Référence de l'API](https://jods.run/fr/api-reference.md)
- [Bonnes pratiques de performance](https://jods.run/fr/guides/performance-best-practices.md)
- [Motifs d'état complexe](https://jods.run/fr/guides/complex-state-patterns.md)
- [Réactivité à grain fin](https://jods.run/fr/fine-grained-reactivity.md)

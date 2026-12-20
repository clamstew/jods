# Problème : propriétés calculées perdues pendant le voyage dans le temps de l'historique

## Statut : ✅ RÉSOLU

## Priorité : Moyenne

## Découvert : 2024-11-28

## Résolu : 2024-11-28

---

## Résolution

L'**Option 1** (Suivre et réappliquer les définitions calculées) a été implémentée avec un support complet de l'historique versionné.

### Nouveaux fichiers

- `src/core/computed-registry.ts` - Registre pour suivre les définitions calculées par store

### Fichiers modifiés

- `src/core/store/traps/set.ts` - Enregistrer computed à l'assignation
- `src/core/history/core.ts` - Réappliquer computed après le voyage dans le temps

### Tests

- `src/__tests__/computed-history-integration.test.ts` - 5 cas de test couvrant :
  - Restauration de base après goBack/forward
  - Plusieurs propriétés calculées
  - Computed imbriqués (computed qui dépendent de computed)
  - Méthodes de tableau sur des tableaux computed restaurés

---

## Description originale du problème (archivée)

---

## Description du problème

Lors de l'utilisation de `history()` pour le débogage par voyage dans le temps, les propriétés calculées deviennent `undefined` après restauration d'un instantané. Cela se produit parce que :

1. `json()` sérialise les stores en données brutes (les valeurs calculées deviennent leurs résultats évalués)
2. `history()` stocke ces instantanés JSON
3. Lors de la restauration ou du voyage vers un instantané, les **fonctions** calculées sont perdues : seules les valeurs de données sérialisées existent

## Reproduction

```typescript
import { store, computed, json } from "jods";
import { history } from "jods/history";

interface AppState {
  count: number;
  doubled?: ComputedValue<number>;
}

const appState = store<AppState>({ count: 5 });
appState.doubled = computed(() => appState.count * 2);

const appHistory = history(appState);

// Fonctionne bien :
console.log(appState.doubled); // 10

// Faire quelques changements
appState.count = 10;
appState.count = 15;

// Voyager en arrière
appHistory.goBack();
appHistory.goBack();

// CASSÉ : la propriété calculée est maintenant undefined !
console.log(appState.doubled); // undefined ❌
```

## Contournement actuel

Les utilisateurs doivent calculer les valeurs dérivées directement à partir des données source plutôt que de s'appuyer sur des propriétés calculées après un voyage dans le temps :

```typescript
// Au lieu de :
console.log(appState.stats.total); // undefined après le voyage dans le temps

// Faire ceci :
const total = appState.todos.length; // Fonctionne toujours
```

## Solutions proposées

### Option 1 : Suivre et réappliquer les définitions calculées (recommandée)

Stocker les définitions de propriétés calculées séparément et les réappliquer après restauration de l'historique :

```typescript
// Suivi interne
const computedDefinitions = new Map<string, ComputeFunction>();

// Lorsque computed est assigné :
computedDefinitions.set("doubled", () => appState.count * 2);

// Après restauration de l'historique :
for (const [key, fn] of computedDefinitions) {
  if (appState[key] === undefined) {
    appState[key] = computed(fn);
  }
}
```

**Avantages :**

- Transparent pour les utilisateurs
- Les propriétés calculées « marchent tout simplement » après le voyage dans le temps
- Aucun changement d'API nécessaire

**Inconvénients :**

- Suivi interne plus complexe
- Il faut gérer les propriétés calculées imbriquées
- Surcoût mémoire pour stocker les définitions

### Option 2 : Propriétés calculées conscientes de l'historique

Créer un nouveau `persistentComputed()` qui survit au voyage dans le temps :

```typescript
appState.doubled = persistentComputed(() => appState.count * 2);
```

**Avantages :**

- Comportement opt-in
- Distinction claire entre computed ordinaires et persistants

**Inconvénients :**

- Nouvelle API à apprendre
- Les utilisateurs doivent se souvenir d'utiliser la bonne fonction

### Option 3 : Métadonnées d'instantané

Inclure les métadonnées de propriétés calculées dans les instantanés :

```typescript
// Format de l'instantané :
{
  data: { count: 5, doubled: 10 },
  computed: ['doubled'], // Suivre quelles props étaient computed
  computedDefinitions: { doubled: '() => this.count * 2' } // Optionnel : stocker sous forme de chaîne
}
```

**Avantages :**

- Reconstruction complète possible
- Instantanés autodocumentés

**Inconvénients :**

- Taille d'instantané plus grande
- Sérialiser des fonctions est fragile
- Préoccupations de sécurité avec une reconstruction de type eval

### Option 4 : Documentation uniquement

Documenter ceci comme un comportement attendu et recommander le contournement.

**Avantages :**

- Aucun changement de code
- Simple

**Inconvénients :**

- Mauvaise DX
- Comportement inattendu pour les utilisateurs

## Plan d'implémentation (Option 1)

1. **Phase 1 : Suivi**

   - Ajouter une WeakMap interne `computedDefinitions` indexée par store
   - Suivre quand des valeurs `computed()` sont assignées aux stores
   - Stocker la référence de la fonction de calcul

2. **Phase 2 : Intégration à l'historique**

   - Modifier `history()` pour qu'il connaisse les définitions calculées
   - Après `goBack()`/`goForward()`/`goTo()`, réappliquer les fonctions computed

3. **Phase 3 : Tests**

   - Ajouter des tests de restauration des propriétés calculées
   - Tester les propriétés calculées imbriquées
   - Tester les propriétés calculées qui dépendent d'autres propriétés calculées

4. **Phase 4 : Documentation**
   - Documenter le comportement
   - Ajouter des exemples montrant le voyage dans le temps avec des propriétés calculées

## Fichiers associés

- `src/core/computed.ts` - Implémentation des propriétés calculées
- `src/core/history/core.ts` - Implémentation historique/voyage dans le temps
- `src/core/json.ts` - Sérialisation JSON

## Notes

- Ce problème a été découvert en construisant un exemple d'app de tâches avec débogage par voyage dans le temps
- Le contournement consistant à calculer directement à partir des données source est valide mais n'est pas la DX idéale
- Cela concerne tout usage de `history()` avec des stores qui ont des propriétés calculées

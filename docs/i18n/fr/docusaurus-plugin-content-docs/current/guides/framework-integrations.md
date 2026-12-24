---
sidebar_position: 2
---

# Guide des intégrations de frameworks

Ce guide documente la façon dont jods s'intègre aux frameworks frontend populaires et propose des bonnes pratiques pour utiliser ces intégrations.

## Architecture des intégrations de frameworks

jods offre un support de premier ordre pour plusieurs frameworks frontend via des modules d'intégration dédiés :

```
src/
  ├── frameworks/        # Intégrations de frameworks
  │   ├── react/         # Intégration React
  │   ├── preact/        # Intégration Preact
  │   ├── remix/         # Intégration Remix
  │   └── react-router/  # Intégration React Router
  │
  └── utils/ # Fonctions utilitaires
```

Chaque intégration de framework suit un motif cohérent :

1. **Point d'entrée** : `frameworks/{framework}/index.ts` exporte toutes les fonctionnalités de l'intégration
2. **Hooks** : les hooks propres à chaque framework se trouvent dans leurs répertoires `src/frameworks/{framework}/` respectifs (par exemple, `useJods.ts`, `useJodsPreact.ts`).
3. **Utilitaires supplémentaires** : utilitaires propres à chaque framework dans leurs répertoires respectifs

## Intégration React {#react-integration}

L'intégration React offre un moyen fluide d'utiliser les stores jods dans des composants React.

### Fonctionnalités principales

- **Hook useJods** : s'abonne automatiquement aux changements du store et met à jour les composants
- **Résolution des valeurs calculées** : résout automatiquement les propriétés calculées lors de l'accès
- **Intégration au cycle de vie React** : gère les abonnements avec les méthodes de cycle de vie appropriées

### Exemple d'utilisation

```tsx
import { store } from "jods";
import { useJods } from "jods/react";

// Créer un store
const userStore = store({
  firstName: "John",
  lastName: "Doe",
  fullName: computed(() => `${userStore.firstName} ${userStore.lastName}`),
});

// Utiliser dans un composant
function UserProfile() {
  const user = useJods(userStore);

  return (
    <div>
      <h1>{user.fullName}</h1> {/* Propriété calculée résolue automatiquement */}
      <input
        value={user.firstName}
        onChange={(e) => (userStore.firstName = e.target.value)}
      />
    </div>
  );
}
```

### Sécurité de typage

Lorsque vous utilisez le hook `useJods` avec TypeScript, veillez à annoter correctement les types :

```tsx
interface UserStore {
  firstName: string;
  lastName: string;
  fullName: string; // Type représentant le résultat de la valeur calculée
}

// Typer correctement le hook useJods
const user = useJods<UserStore>(userStore);
```

Lors du rendu de valeurs calculées, il est recommandé de s'assurer qu'elles ont le type attendu :

```tsx
// Conversion explicite en chaîne pour les valeurs calculées
return <div>{String(user.fullName)}</div>;
```

#### Motifs de sécurité de typage renforcés

Pour une sécurité de typage encore meilleure avec le hook `useJods`, suivez ces motifs :

1. **Imports de types explicites**

   Importez les types React explicitement pour une clarté maximale :

   ```tsx
   import type { Dispatch, SetStateAction } from "react";
   ```

2. **Assertions de type explicites pour la gestion d'état**

   Lorsque vous définissez un état avec `useState`, utilisez des assertions de type explicites :

   ```tsx
   // Correctement typé avec une assertion de type explicite
   const [state, setState] = useState(() => store.getState()) as [
     T,
     Dispatch<SetStateAction<T>>
   ];
   ```

3. **Vérification de types approfondie pour les valeurs calculées**

   Lorsque vous traitez des valeurs calculées dans des proxies, utilisez une vérification de types complète :

   ```tsx
   get(obj, prop) {
     const value = Reflect.get(obj, prop);

     // Vérification de types approfondie avant de résoudre la valeur calculée
     if (value && typeof value === "function" && isComputed(value)) {
       return (value as any)();
     }

     return value;
   }
   ```

4. **Gardes de type pour les valeurs calculées**

   Créez des gardes de type pour vérifier les valeurs calculées en toute sécurité :

   ```tsx
   function isComputedFunction<T>(
     value: unknown
   ): value is (() => T) & { __computed: true } {
     return (
       !!value &&
       typeof value === "function" &&
       (value as any).__computed === true
     );
   }

   // Puis utilisez la garde
   if (isComputedFunction<string>(value)) {
     return value();
   }
   ```

## Intégration Preact {#preact-integration}

L'intégration Preact suit un motif similaire à React, mais elle est optimisée pour l'API de hooks propre à Preact.

### Fonctionnalités principales

- **Hook useJods** : similaire à React, mais avec les hooks de Preact
- **Taille de bundle plus petite** : optimisée pour l'empreinte plus réduite de Preact
- **API équivalente** : la même API que l'intégration React, pour la cohérence

### Exemple d'utilisation

```jsx
import { store } from "jods";
import { useJods } from "jods/preact";

// Créer un store
const counterStore = store({ count: 0 });

// Utiliser dans un composant Preact
function Counter() {
  const state = useJods(counterStore);

  return (
    <div>
      <p>Count: {state.count}</p>
      <button onClick={() => counterStore.count++}>Increment</button>
    </div>
  );
}
```

## Intégration Remix

L'intégration Remix offre des fonctionnalités plus complexes pour le rendu côté serveur.

### Fonctionnalités principales

- **defineStore** : crée un store nommé qui peut être enregistré dans le système Remix
- **useJods** : hook unifié qui combine l'état du store et les gestionnaires de formulaires
- **useJodsStore** : fournit des mises à jour d'état réactives avec suivi des propriétés
- **useJodsForm** : crée des composants de formulaire reliés aux gestionnaires du store
- **Rendu côté serveur** : prend en charge l'hydratation et la déshydratation de l'état

### Exemple d'utilisation

```tsx
// Définir un store
import { defineStore } from "jods/remix";
import { j } from "jods/zod";

const todoStore = defineStore({
  name: "todos",
  schema: j.object({
    items: j.array(
      j.object({
        id: j.string(),
        text: j.string(),
        completed: j.boolean(),
      })
    ),
  }),
  initialState: {
    items: [],
  },
  handlers: {
    // Gestionnaires d'actions
    addTodo: (store, { text }) => {
      store.items.push({
        id: Math.random().toString(36).substr(2, 9),
        text,
        completed: false,
      });
    },
    toggleTodo: (store, { id }) => {
      const todo = store.items.find((item) => item.id === id);
      if (todo) todo.completed = !todo.completed;
    },
  },
});

// Utiliser dans un composant Remix
import { useJods } from "jods/remix";

export default function TodoApp() {
  const { stores, actions } = useJods(todoStore, ["addTodo", "toggleTodo"]);

  return (
    <div>
      <h1>Todo List ({stores.items.length})</h1>

      <actions.addTodo.Form>
        <input name="text" placeholder="Add todo" />
        <button type="submit">Add</button>
      </actions.addTodo.Form>

      <ul>
        {stores.items.map((todo) => (
          <li key={todo.id}>
            <actions.toggleTodo.Form>
              <input type="hidden" name="id" value={todo.id} />
              <button type="submit">
                {todo.completed ? "✓" : "○"} {todo.text}
              </button>
            </actions.toggleTodo.Form>
          </li>
        ))}
      </ul>
    </div>
  );
}
```

## Intégration React Router

`jods/react-router` reprend l'intégration Remix sur le package `react-router` (peer `>=7`, testé sur 8). Utilisez-la pour les loaders/actions du mode framework de React Router et pour la réhydratation côté client. Les applications Remix doivent continuer à utiliser `jods/remix`.

Voir [Intégration React Router](../react-router/index.md) pour l'installation, l'hydratation et les détails de l'API. Voir aussi : [#27](https://github.com/clamstew/jods/issues/27).

```tsx
import { defineStore, withJods, useJods } from "jods/react-router";
import { j } from "jods/zod";

const todoStore = defineStore({
  name: "todos",
  schema: j.object({ items: j.array(j.object({ id: j.string(), text: j.string() })) }),
  defaults: { items: [] },
  // Lire et enregistrer la liste de chaque utilisateur : le serveur ne garde rien en mémoire
  loader: async ({ request }) => ({ items: await getTodos(request) }),
  handlers: {
    async addTodo({ current, form, request }) {
      const items = [
        ...current.items,
        { id: crypto.randomUUID(), text: String(form.get("text") || "") },
      ];
      await saveTodos(request, items);
      return { items };
    },
  },
});

export const loader = withJods([todoStore]);
export const action = todoStore.action;

export default function Todos() {
  const { stores, actions } = useJods(todoStore, "addTodo");
  return (
    <actions.addTodo.Form>
      <input name="text" />
      <button type="submit">Add</button>
    </actions.addTodo.Form>
  );
}
```

## Hooks de frameworks optimisés pour l'IA

jods fournit des versions des hooks de frameworks optimisées pour l'IA, afin d'améliorer l'efficacité de la fenêtre de contexte lorsque vous travaillez sur le code avec des assistants IA.

### Fichiers optimisés pour l'IA disponibles

- `src/ai/react-useJods.ai.ts` : version simplifiée du hook React
- `src/ai/preact-useJods.ai.ts` : version simplifiée du hook Preact
- `src/ai/remix-useJods.ai.tsx` : version simplifiée du hook Remix
- `src/ai/remix-useJodsStore.ai.tsx` : version simplifiée du hook de store Remix
- `src/ai/remix-useJodsForm.ai.tsx` : version simplifiée du hook de formulaire Remix

### Différences clés dans les fichiers optimisés pour l'IA

1. **Implémentations simplifiées** : moins de code pour la même fonctionnalité
2. **Suppression du code propre aux tests** : code propre, orienté production
3. **Utilitaires de débogage cohérents** : utilisation de l'utilitaire `debug` plutôt que console.log
4. **Commentaires plus concis** : centrés sur le « pourquoi », pas le « quoi »

### Quand consulter les fichiers optimisés pour l'IA

- **Pour comprendre les concepts de base** : les fichiers optimisés pour l'IA sont plus faciles à comprendre
- **Lorsque vous travaillez avec des assistants IA** : réduit l'usage de tokens pour de meilleures réponses
- **Pour apprendre le code** : offre une image plus claire du fonctionnement des intégrations

Les fichiers d'implémentation standard doivent être consultés pour :

- Les détails d'implémentation qui peuvent être simplifiés dans les versions optimisées pour l'IA
- Le comportement propre aux tests et les cas limites
- La surface complète de l'API

## Motifs d'intégration courants

Lorsque vous travaillez avec les intégrations de frameworks, vous observerez ces motifs courants :

### 1. Détection du framework

```typescript
// Détecter si l'on s'exécute dans le contexte d'un framework donné
function isReactContext() {
  return (
    (typeof window !== "undefined" && !!(window as any).React) ||
    (typeof globalThis !== "undefined" && !!(globalThis as any).React)
  );
}

// Utiliser la détection du framework
if (isReactContext()) {
  // Gérer le comportement propre à React
}
```

### 2. Motifs de hooks

Tous les hooks de frameworks suivent un motif cohérent :

```typescript
function useFrameworkHook(store) {
  // 1. Initialiser l'état avec l'état actuel du store
  const [state, setState] = useState(() => store.getState());

  // 2. S'abonner aux changements du store au montage
  useEffect(() => {
    const unsubscribe = store.subscribe((newState) => {
      setState(newState);
    });

    // 3. Se désabonner au démontage
    return unsubscribe;
  }, [store]);

  // 4. Renvoyer l'état ou un état enrichi
  return state;
}
```

### 3. Résolution des valeurs calculées

Résolution automatique des valeurs calculées à l'aide de proxies :

```typescript
// Créer un proxy pour résoudre automatiquement les valeurs calculées
const proxiedState = new Proxy(state, {
  get(obj, prop) {
    const value = Reflect.get(obj, prop);

    // Si la propriété est une valeur calculée, l'appeler
    if (isComputed(value)) {
      return value();
    }

    return value;
  },
});
```

### 4. Utilitaires de débogage

Le code d'intégration des frameworks utilise l'utilitaire debug avec des catégories propres à chaque framework :

```typescript
import { debug } from "../utils/debug";

// Journalisation propre à React
debug.log("react", "Setting up store subscription");

// Journalisation propre à Preact
debug.log("preact", "Store changed, updating component");

// Journalisation propre à Remix
debug.log("remix", "Creating form for handler: " + handler);
```

## Bonnes pratiques

Lorsque vous travaillez avec les intégrations de frameworks :

1. **Utilisez le hook adapté à votre framework** :

   - React : `import { useJods } from 'jods/react'`
   - Preact : `import { useJods } from 'jods/preact'`
   - Remix : `import { useJods } from 'jods/remix'`

2. **Gérez la sécurité de typage de façon explicite** :

   - Fournissez des paramètres de type génériques à `useJods<T>`
   - Convertissez les valeurs calculées vers les types appropriés avant le rendu
   - Utilisez des interfaces TypeScript pour documenter la structure attendue du store

3. **Conservez les motifs propres à chaque framework** :

   - Suivez les règles des hooks de React lorsque vous travaillez avec l'intégration React
   - Utilisez les imports propres à Preact (`preact/hooks`) pour l'intégration Preact
   - Suivez les conventions Remix pour l'intégration Remix

4. **Déboguez efficacement avec l'utilitaire debug** :
   - Activez debug pour les catégories de framework nécessaires
   - Utilisez des formats de messages debug cohérents
   - Fournissez un contexte utile dans les messages debug

## Dépannage

Problèmes courants lors du travail avec les intégrations de frameworks :

1. **Le composant ne se met pas à jour lorsque le store change** :

   - Vérifiez que vous utilisez le hook `useJods`, et que vous n'accédez pas au store directement
   - Vérifiez que le composant se redessine bien au moment attendu
   - Confirmez que vous ne créez pas un nouveau store à chaque rendu

2. **Erreurs de types avec les valeurs calculées** :

   - Assurez-vous que les valeurs calculées sont correctement typées
   - Utilisez des conversions de type explicites lors du rendu (`String()`, etc.)
   - Définissez des interfaces TypeScript appropriées pour vos stores

3. **React DevTools affiche des valeurs incorrectes** :

   - C'est le comportement attendu pour les valeurs proxifiées
   - Le store lui-même contient l'état canonique
   - Utilisez le débogueur jods pour un débogage plus précis

4. **Problèmes d'hydratation serveur/client dans Remix** :
   - Assurez une hydratation correcte en utilisant `withJods` dans les loaders
   - Vérifiez que la définition de votre store est cohérente entre le serveur et le client
   - Utilisez les utilitaires de réhydratation fournis par jods/remix

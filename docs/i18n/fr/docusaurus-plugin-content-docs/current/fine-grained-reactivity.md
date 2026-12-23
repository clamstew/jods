---
sidebar_position: 6
---

# 🧬 Réactivité fine

JODS utilise un système réactif basé sur les signaux pour fournir des mises à jour efficaces et fines aux abonnés. Cette optimisation garantit que les abonnés ne sont notifiés que lorsque les données précises dont ils dépendent changent.

## 🤔 Comment ça marche

Contrairement à de nombreuses bibliothèques de gestion d'état qui notifient tous les abonnés dès qu'une partie de l'état change, JODS suit les propriétés que chaque abonné utilise réellement et ne déclenche des mises à jour que lorsque ces propriétés précises changent.

### 📡 Architecture basée sur les signaux

L'implémentation du store repose sur ces concepts clés :

1. **Signaux** : chaque propriété de votre store est adossée à un signal (une paire de fonctions lecture/écriture)
2. **Suivi des dépendances** : JODS suit automatiquement les propriétés accédées pendant une fonction d'abonnement
3. **Notifications fines** : les mises à jour ne se déclenchent que pour les abonnés qui dépendent des propriétés modifiées

## 🚀 Avantages

Cette approche apporte plusieurs avantages :

- ✅ **Moins de re-rendus** : les composants ne se re-rendent que lorsque les données qu'ils utilisent vraiment changent
- ⚡ **Meilleures performances** : moins de cycles de mise à jour gaspillés, surtout dans les applications plus grandes
- 🪄 **Optimisation automatique** : pas besoin de fonctions sélecteur manuelles ; les dépendances sont suivies automatiquement

## 🔄 Comportement des abonnements

Quand vous vous abonnez à un store, JODS utilise un mécanisme automatique de suivi des dépendances :

1. JODS exécute votre fonction d'abonnement immédiatement, puis à nouveau à chaque notification, pour suivre les propriétés accédées
2. Il notifie l'abonné lorsque ces propriétés actuellement suivies changent
3. Si votre abonné n'accède à aucune propriété, il devient un abonné global notifié à chaque changement, y compris les **écritures imbriquées sur place** (par exemple `store.user.profile.theme = "dark"`). Les abonnés qui dépendent d'une clé racine sont aussi notifiés quand des données imbriquées sous cette clé changent.
4. Une liste de paramètres avec un paramètre nommé, y compris un paramètre déstructuré, un paramètre rest ou une valeur par défaut, marque un lecteur d'instantané. Ces abonnés reçoivent un instantané simple, compatible structuredClone, y compris après des écritures imbriquées.
5. Les écritures imbriquées conservent la même identité de tableau ou d'objet sur le store, `getState()` et les lectures `computed()` de cette clé. Après `store.items.push(2)`, `store.items`, `getState().items` et `computed(() => store.items)()` sont la même référence qu'avant l'écriture. Comparez le contenu, ou un champ comme `length`, quand une vérification de référence vise à détecter un changement sur place. Un enfant `React.memo` qui reçoit `state.items` et compare cette prop par référence peut sauter une mise à jour après une telle écriture.
6. Les lectures de la liste des clés sont suivies aussi. `Object.keys()`, la décomposition (spread), `for...in`, `in` et la lecture d'une clé qui n'existe pas encore sont prévenus quand cette clé est ajoutée ou supprimée, sur le store comme sur les objets imbriqués.
7. Chaque abonné s'exécute à chaque écriture, et la première erreur est levée ensuite. Si un abonné lève une erreur, les autres s'exécutent quand même, `json()` est à jour et le code qui a fait l'écriture reçoit l'erreur. Cela vaut pour les affectations, les méthodes de tableau, `delete`, `setState()`, le setter d'un `computed` et la fin d'un `batch()`.

### 🎯 Portée du suivi des dépendances

Pour `store.subscribe()`, les dépendances sont **resuivies à chaque notification** (et lors de l'appel initial). Le callback s'exécute sous l'abonné de suivi, les abonnements précédents aux signaux et aux computed sont détachés, et seules les clés et les computed lus lors de cette exécution sont réenregistrés. Les clés que vous commencez à lire après qu'une condition a basculé reçoivent les mises à jour suivantes, et les clés que vous cessez de lire ne notifient plus cet abonné. (`computed()` resuit aussi les dépendances à chaque recalcul.)

Si un abonné planifie du travail (par exemple avec `queueMicrotask`) et **ne** lit **pas** le proxy pendant le callback de notification lui-même, jods conserve l'ensemble de dépendances précédent pour que les peintures UI différées restent fines. `JodsElement` resuit les dépendances à chaque peinture (y compris quand vous surchargez `update()` pour utiliser `requestAnimationFrame` tout en appelant encore `_paint()`), de sorte que les lectures conditionnelles dans `render()` restent fines sur un ou plusieurs stores liés. Sur un `store` / `stores` déclaré explicitement, `getState()` ou `json()` pendant `render()` maintient ce store abonné de façon globale, y compris quand `render()` lit aussi une clé précise. Sur un store non déclaré, `json()` / `getState()` seuls ne provoquent pas d'auto-abonnement.

```js
// Suit `title` à chaque exécution. Quand showDetails passe à true, `description` est aussi suivi.
// Si showDetails repasse à false, les écritures suivantes de `description` ne notifient plus cet abonné.
store.subscribe(() => {
  console.log("Toujours affiché :", store.title);
  if (store.showDetails) {
    console.log("Seulement quand les détails sont affichés :", store.description);
  }
});
```

### 🗑️ Comportement de désabonnement

La méthode `subscribe` renvoie une fonction de désabonnement que vous pouvez appeler pour cesser de recevoir des mises à jour :

```js
const unsubscribe = store.subscribe((state) => {
  console.log("Compteur :", state.count);
});

// Plus tard, quand vous voulez cesser de recevoir des mises à jour
unsubscribe();
```

Quand vous appelez la fonction de désabonnement :

1. L'abonné est immédiatement retiré de la liste de notification
2. Tous les abonnements aux signaux associés à cet abonné sont correctement nettoyés
3. L'abonné ne sera plus jamais appelé quand les propriétés changent
4. L'usage mémoire est optimisé en retirant toutes les références à l'abonné

Ce désabonnement propre évite les fuites de mémoire ou un comportement inattendu quand des composants sont démontés ou que les abonnements ne sont plus nécessaires.

## 💡 Exemples

### 🟢 Exemple de base

```js
import { store } from "jods";

const appState = store({
  user: { name: "Pip" },
  theme: "light",
  counter: 0,
});

// Cet abonné ne dépend que de counter
appState.subscribe((state) => {
  console.log("Compteur :", state.counter);
});

// Cet abonné ne dépend que de theme
appState.subscribe((state) => {
  console.log("Thème :", state.theme);
});

// Mettre à jour counter ne notifie que le premier abonné
appState.counter++;

// Mettre à jour theme ne notifie que le second abonné
appState.theme = "dark";
```

### ⚛️ Exemple de composant React

```jsx
import { store } from "jods";
import { useJods } from "jods/react";

// Créer un store avec plusieurs sections
const appStore = store({
  user: { name: "Pip", role: "admin" },
  settings: { theme: "light", notifications: true },
  todos: [{ text: "Acheter du lait", done: false }],
});

// Le composant UserProfile ne se re-rend que lorsque les données user changent
function UserProfile() {
  const state = useJods(appStore);
  console.log("Rendu de UserProfile");

  return <div>Utilisateur : {state.user.name}</div>;
}

// Le composant SettingsPanel ne se re-rend que lorsque settings change
function SettingsPanel() {
  const state = useJods(appStore);
  console.log("Rendu de SettingsPanel");

  return (
    <div>
      <div>Thème : {state.settings.theme}</div>
      <button
        onClick={() =>
          (appStore.settings.theme =
            state.settings.theme === "light" ? "dark" : "light")
        }
      >
        Basculer le thème
      </button>
    </div>
  );
}

// Le composant TodoList ne se re-rend que lorsque les todos changent
function TodoList() {
  const state = useJods(appStore);
  console.log("Rendu de TodoList");

  return (
    <div>
      <h3>Tâches :</h3>
      <ul>
        {state.todos.map((todo, i) => (
          <li key={i}>{todo.text}</li>
        ))}
      </ul>
      <button
        onClick={() =>
          appStore.todos.push({
            text: "Nouvelle tâche",
            done: false,
          })
        }
      >
        Ajouter une tâche
      </button>
    </div>
  );
}
```

## 🛠️ Implémentation technique

En interne, JODS met en œuvre cette optimisation en combinant le Proxy de JavaScript et un système de suivi des dépendances :

1. Quand un abonné s'exécute, lors de l'appel initial et à chaque notification suivante, JODS suit les propriétés accédées
2. Ces dépendances sont stockées dans une map propre à cet abonné et remplacées à chaque exécution
3. Quand des propriétés sont mises à jour, JODS ne notifie que les abonnés qui dépendent actuellement de ces propriétés

Cette approche est similaire aux systèmes de réactivité des frameworks modernes comme Vue 3 et SolidJS, mais elle est packagée de façon indépendante des frameworks et se ressent comme du travail avec des objets JavaScript simples.

## ⚖️ Comparaison avec d'autres approches

| Approche                  | Stratégie de mise à jour                                      | Performance                              |
| ------------------------- | ------------------------------------------------------------- | ---------------------------------------- |
| Redux                     | Notifie tous les abonnés ; les composants doivent utiliser des sélecteurs | Nécessite une optimisation manuelle |
| Zustand                   | Mises à jour de tout le store ; des fonctions sélecteur sont nécessaires | Nécessite une optimisation manuelle |
| Signals (SolidJS, Preact) | Granularité au niveau de la propriété                         | Mises à jour fines automatiques          |
| JODS                      | Granularité au niveau de la propriété avec suivi automatique  | Mises à jour fines automatiques          |

## 👍 Bonnes pratiques

Pour tirer le meilleur parti de la réactivité fine de JODS :

1. **Gardez les fonctions d'abonnement ciblées** : n'accédez qu'aux propriétés dont vous avez besoin
2. **Structurez votre état de façon logique** : regroupez les données liées
3. **Utilisez des valeurs calculées** : elles suivent aussi leurs dépendances automatiquement

## 🌳 Imbrication profonde et tableaux

Le suivi fin de JODS fonctionne avec des propriétés et des tableaux très imbriqués. Quand vous accédez à une propriété imbriquée ou à un élément de tableau, JODS suit ce chemin précis comme dépendance.

```js
const store = createStore({
  nested: {
    deeply: {
      value: 42,
    },
  },
  items: [1, 2, 3],
});

// Ceci ne suit que nested.deeply.value comme dépendance
store.subscribe((state) => console.log(state.nested.deeply.value));

// Ceci ne suit que items comme dépendance
store.subscribe((state) => console.log(state.items.length));
```

Un `store.subscribe(fn)` simple qui ne lit pas un chemin imbriqué précis (un abonné de tout le store / global) est quand même notifié quand des données imbriquées changent sur place. jods fait remonter les écritures imbriquées vers les abonnés de la clé racine sans cloner les objets parents à chaque écriture.

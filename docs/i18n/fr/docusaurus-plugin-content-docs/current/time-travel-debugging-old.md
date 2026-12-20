---
sidebar_position: 6
title: Débogage par voyage dans le temps (ancienne version)
---

# Débogage par voyage dans le temps 🕰️ 🔄 🐿️

jods inclut de puissantes capacités de débogage par voyage dans le temps qui vous permettent de suivre les changements d'état au fil du temps et de revenir à des états précédents. Cette fonctionnalité est précieuse pour déboguer des changements d'état complexes et comprendre comment l'état de votre application évolue.

## Utilisation de base 🚀

La fonction `history()` crée un suivi d'historique pour un store, qui enregistre tous les changements d'état et fournit des méthodes pour voyager entre eux :

```js
import { store, json } from "jods";
import { history } from "jods/history";

// Créer un store
const counter = store({ count: 0 });

// Créer un suivi d'historique
const counterHistory = history(counter);

// Faire quelques changements
counter.count = 1;
counter.count = 2;
counter.count = 3;

// Voyager vers le premier état
counterHistory.travelTo(0);
console.log(json(counter)); // { count: 0 }

// Avancer
counterHistory.forward();
console.log(json(counter)); // { count: 1 }

// Aller au dernier état
counterHistory.travelTo(counterHistory.getEntries().length - 1);
console.log(json(counter)); // { count: 3 }
```

## API d'historique 📖

### `history(store, options?)` 🕰️

Crée un suivi d'historique pour un store.

- **Paramètres** :

  - `store` : Le store à suivre
  - `options` (optionnel) : Options de configuration
    - `maxEntries` : Nombre maximal d'entrées d'historique à conserver (par défaut : 50)
    - `active` : Si le suivi d'historique est actif (par défaut : true en développement, false en production)

- **Renvoie** : Une instance History avec les méthodes suivantes :
  - `travelTo(index)` 🚗 : Voyager vers un point précis de l'historique
  - `back()` ⏮️ : Reculer d'un pas dans l'historique
  - `forward()` ⏭️ : Avancer d'un pas dans l'historique
  - `getEntries()` 📋 : Obtenir toutes les entrées d'historique
  - `getCurrentIndex()` 🔍 : Obtenir l'index actuel dans l'historique
  - `clear()` 🧹 : Effacer toutes les entrées d'historique sauf l'actuelle
  - `destroy()` 🗑️ : Retirer l'abonnement aux mises à jour du store

## Entrées d'historique 📝

Chaque entrée d'historique contient :

- `state` 📦 : Un instantané de tout l'état du store
- `timestamp` ⏱️ : Quand le changement s'est produit
- `diff` 🔄 : Ce qui a changé par rapport à l'état précédent

```js
// Exemple d'accès aux entrées d'historique
const entries = counterHistory.getEntries();
entries.forEach((entry, index) => {
  console.log(`Entrée ${index} :`);
  console.log(`État :`, entry.state);
  console.log(`Heure :`, new Date(entry.timestamp).toLocaleTimeString());
  if (entry.diff) {
    console.log(`Changements :`, entry.diff);
  }
});
```

## Historique ramifié 🌲

Lorsque vous voyagez en arrière dans le temps puis faites des changements, jods crée automatiquement une nouvelle branche d'historique et écarte les états futurs qui ne sont plus pertinents :

```js
// Commencer avec un compteur simple
const counter = store({ count: 0 });
const counterHistory = history(counter);

// Faire quelques changements
counter.count = 10;
counter.count = 20;
counter.count = 30;

// Revenir au premier changement
counterHistory.travelTo(1); // count vaut maintenant 10

// Faire un nouveau changement : cela crée une branche et écarte les états futurs
counter.count = 15;

// L'historique contient maintenant : [0, 10, 15] au lieu de [0, 10, 20, 30]
console.log(counterHistory.getEntries().map((entry) => entry.state.count));
```

## Intégration React ⚛️

Pour les applications React, jods fournit un composant débogueur qui affiche une UI pour le débogage par voyage dans le temps :

```jsx
import { store } from "jods";
import { useJods, createDebugger } from "jods/react";

// Créer un store
const appStore = store({ count: 0 });

// Créer un composant débogueur
const AppDebugger = createDebugger(appStore, {
  position: "bottom", // ou 'right'
  showDiff: true,
  maxEntries: 50,
});

function App() {
  const state = useJods(appStore);

  return (
    <div>
      <h1>Compteur : {state.count}</h1>
      <button onClick={() => state.count++}>Incrémenter</button>

      {/* Ajouter le composant débogueur (inclus uniquement en développement) */}
      <AppDebugger />
    </div>
  );
}
```

Le composant débogueur est réservé au développement et n'ajoute aucune surcharge dans les builds de production.

## Exemple complet 🦆

Voici un exemple plus complet d'utilisation de l'historique pour le débogage :

```js
import { store, json, onUpdate, computed } from "jods";
import { history } from "jods/history";

// Créer un store de liste de tâches
const todos = store({
  items: [],
  filter: "all",
});

// Ajouter une propriété calculée
todos.activeCount = computed(
  () => todos.items.filter((item) => !item.completed).length
);

// Créer un suivi d'historique
const todosHistory = history(todos);

// Journaliser les changements au fur et à mesure
onUpdate(todos, (state) => {
  console.log("État mis à jour :", json(state));
});

// Ajouter quelques tâches
function addTodo(text) {
  todos.items.push({
    id: Date.now(),
    text,
    completed: false,
  });
}

addTodo("Apprendre jods");
addTodo("Construire une app");
addTodo("Maîtriser le voyage dans le temps");

// Terminer une tâche
todos.items[1].completed = true;

// Inspecter l'historique
console.log(`L'historique a ${todosHistory.getEntries().length} entrées`);

// Revenir avant l'ajout de la deuxième tâche
todosHistory.travelTo(1);
console.log("Voyage en arrière :", json(todos));

// Ajouter maintenant une tâche différente : cela crée une nouvelle ligne temporelle
addTodo("Tâche alternative");
console.log("Nouvelle branche :", json(todos));
```

## Bonnes pratiques ✅

- 🔬 N'utilisez le suivi d'historique qu'en développement ou dans des scénarios de débogage
- 📊 Définissez une valeur raisonnable de `maxEntries` pour éviter les problèmes de mémoire
- 🧹 Appelez `destroy()` lorsque vous avez terminé avec un suivi d'historique afin d'éviter les fuites de mémoire
- 🔍 Utilisez la propriété `diff` pour comprendre ce qui a changé entre les états

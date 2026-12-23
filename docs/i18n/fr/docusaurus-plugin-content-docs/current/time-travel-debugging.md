---
sidebar_position: 5
---

# 🕰️ Débogage par voyage dans le temps avec jods

jods fournit le débogage par voyage dans le temps via l'entrée optionnelle `jods/history`. Importer `history()` active l'enregistrement pour que vous puissiez avancer et reculer parmi les instantanés du store (y compris annuler/rétablir dans les builds de production).

## 🔍 Comprendre le débogage par voyage dans le temps

Le débogage par voyage dans le temps vous permet de :

1. Enregistrer les changements d'état au fil du temps
2. Inspecter une liste d'entrées d'historique
3. Sauter en arrière ou en avant vers n'importe quel index enregistré
4. Voir ce qui a changé entre les états (`diff` optionnel sur chaque entrée)

C'est particulièrement utile pour :

- Déboguer des transitions d'état complexes
- Implémenter annuler/rétablir
- Suivre les interactions de l'utilisateur
- Comprendre la séquence d'événements de votre application

## 🛠️ Utilisation de base

### 📝 Créer un suivi d'historique

```js
import { store } from "jods";
import { history } from "jods/history";

const counter = store({ count: 0 });
const counterHistory = history(counter); // actif par défaut

counter.count = 1;
counter.count = 2;
counter.count = 3;

console.log(counterHistory.getCurrentIndex()); // 3
console.log(counterHistory.getEntries().length); // 4 (initial + 3 changements)
```

### ⏳ Voyager dans le temps

```js
counterHistory.travelTo(0);
console.log(counter.count); // 0

counterHistory.forward();
console.log(counter.count); // 1

counterHistory.back();
console.log(counter.count); // 0

// Aller à la dernière entrée enregistrée
const last = counterHistory.getEntries().length - 1;
counterHistory.travelTo(last);
```

## 🌐 Référence de l'API

Pour la documentation complète de l'API jods, voir la [📚 Référence de l'API](/api-reference).

### 🔄 `history(store, options?)`

Crée un suivi d'historique pour le store indiqué (`jods/history`).

#### ⚙️ Options

```typescript
interface HistoryOptions {
  maxEntries?: number; // Nombre max d'entrées à conserver (par défaut : 50)
  active?: boolean; // Enregistrer les changements (par défaut : true). Passez false pour désactiver.
  throttleMs?: number; // Regroupe les mutations rapides ; <= 0, omis ou non fini enregistre immédiatement
  debug?: boolean; // Journaux de débogage supplémentaires de l'historique (par défaut : false)
}
```

`active` vaut **`true`** par défaut. Importer `jods/history` active l'enregistrement en développement et en production. Passez `{ active: false }` si vous voulez un suivi sans effet.

`throttleMs` regroupe les mutations rapides. Lorsqu'il est omis, `<= 0` ou non fini, chaque changement est enregistré immédiatement. Lorsqu'il est `> 0`, les mutations dans la fenêtre partagent une entrée finale qui fait un diff par rapport au dernier instantané enregistré. `back()`, `forward()`, `travelTo()` et `clear()` vident d'abord une fenêtre en attente. `destroy()` abandonne tout timer en attente pour qu'il ne puisse plus écrire plus tard. Appelez `flush()` pour terminer une étape plus tôt, par exemple quand un champ de texte perd le focus.

#### 📊 Valeur de retour (`IHistory<T>`)

```typescript
interface HistoryEntry<T> {
  state: T;
  timestamp: number;
  diff?: DiffResult;
}

interface IHistory<T> {
  getEntries(): HistoryEntry<T>[];
  getCurrentIndex(): number;
  readonly entries: HistoryEntry<T>[];
  readonly currentIndex: number;
  readonly canBack: boolean;
  readonly canForward: boolean;
  travelTo(index: number): void;
  back(): void; // no-op au début de l'historique
  forward(): void; // no-op à la fin de l'historique
  flush(): void; // termine l'étape en cours tout de suite
  clear(): void;
  destroy(): void; // se désabonner et libérer
}
```

`canBack`, `canForward`, `currentIndex` et `entries` sont réactifs. Les lire dans `JodsElement.render()`, `computed()` ou `onUpdate()` suit la navigation de l'historique, y compris les mutations du store qui enregistrent une nouvelle entrée, `back()`, `forward()`, `travelTo()` et `clear()`. Les valeurs se mettent à jour dans le même tour que le changement d'historique. Un abonné du même store qui lit `currentIndex`, `canBack` ou `entries` pendant cette écriture voit l'état de navigation validé une seule fois, y compris lorsque l'abonné a été enregistré avant `history()` ou que les écritures ont tourné dans `batch()`. `entries[currentIndex]` est l'entrée live de cette écriture. `entries` et `getEntries()` renvoient le tableau d'entrées live, pas un instantané.

## 💡 Exemples avancés

### 📏 Limiter la taille de l'historique

```js
import { store } from "jods";
import { history } from "jods/history";

const bigStore = store({
  /* beaucoup de données */
});
const limitedHistory = history(bigStore, { maxEntries: 50 });
```

### ⏸️ Désactiver l'enregistrement

```js
import { store } from "jods";
import { history } from "jods/history";

const userStore = store({ name: "", email: "" });
const userHistory = history(userStore, { active: false });
// Les mutations ne sont pas enregistrées tant que vous ne créez pas une instance d'historique active
```

### ⏱️ Limiter les mutations rapides

```js
import { store } from "jods";
import { history } from "jods/history";

const draft = store({ text: "" });
const draftHistory = history(draft, { throttleMs: 50 });

draft.text = "h";
draft.text = "he";
draft.text = "hello";
// Jusqu'à la fin de la fenêtre : seul l'instantané initial est enregistré
// Après 50 ms : une entrée finale avec text "hello"
```

### ↩️ Créer une fonction annuler/rétablir

```js
import { store, onUpdate } from "jods";
import { history } from "jods/history";
import { useEffect, useState } from "react";

const documentStore = store({ text: "" });
const docHistory = history(documentStore);

function TextEditor() {
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const syncButtons = () => {
    const index = docHistory.getCurrentIndex();
    const len = docHistory.getEntries().length;
    setCanUndo(index > 0);
    setCanRedo(index < len - 1);
  };

  useEffect(() => {
    // Les mutations du store (saisie) mettent à jour les boutons ; rafraîchir aussi après un voyage.
    const unsubscribe = onUpdate(documentStore, syncButtons);
    syncButtons();
    return unsubscribe;
  }, []);

  return (
    <div>
      <textarea
        value={documentStore.text}
        onChange={(e) => {
          documentStore.text = e.target.value;
        }}
      />
      <div>
        <button
          disabled={!canUndo}
          onClick={() => {
            docHistory.back();
            syncButtons();
          }}
        >
          Annuler
        </button>
        <button
          disabled={!canRedo}
          onClick={() => {
            docHistory.forward();
            syncButtons();
          }}
        >
          Rétablir
        </button>
      </div>
    </div>
  );
}
```

Le même état de navigation est réactif pour les Web Components :

```js
import { store } from "jods";
import { history } from "jods/history";
import { JodsElement } from "jods/element";

const documentStore = store({ text: "" });
const docHistory = history(documentStore);

class HistoryBar extends JodsElement {
  render() {
    this.textContent = `${docHistory.currentIndex}:${
      docHistory.canBack ? "undo" : "-"
    }:${docHistory.canForward ? "redo" : "-"}`;
  }
}
HistoryBar.define("history-bar");
```

`render()` lit `canBack`, `canForward` et `currentIndex`, donc la barre se repeint quand l'historique bouge. Aucun minuteur ni compteur annexe n'est requis.

## 🔄 Fonctionnement

Le helper `history()` :

1. Capture l'état initial du store lorsque `active` est true
2. S'abonne aux changements du store
3. Stocke des instantanés (avec des diffs optionnels) jusqu'à `maxEntries`
4. Restaure les instantanés (y compris les définitions calculées) lors du voyage dans le temps
5. Continue d'enregistrer les éditions suivantes après le voyage dans le temps, y compris les stores avec des propriétés `computed()`

Vous continuez à muter le store proxy comme d'habitude ; l'historique observe ces mises à jour. Les écritures imbriquées sur place (`store.cards[0].title = "t1"`) et les mutateurs de tableaux (`push`, `pop`, `splice` et similaires) enregistrent chacun un instantané, comme une affectation de premier niveau. Enveloppez plusieurs de ces écritures dans `batch()` lorsqu'elles doivent partager une seule étape d'annulation.

## 🧠 Bonnes pratiques

### 💾 Considérations de mémoire

L'historique conserve des instantanés de l'état du store. Pour de grands stores ou des mises à jour fréquentes :

- Utilisez `maxEntries` pour plafonner la longueur
- Appliquez l'historique à des stores ciblés plutôt qu'à tout l'arbre de l'app
- Appelez `clear()` ou `destroy()` lorsque vous avez terminé

### 🧩 État complexe

Les valeurs calculées sont restaurées lors du voyage dans le temps :

```js
import { store, computed, json } from "jods";
import { history } from "jods/history";

const userData = store({
  firstName: "Ada",
  lastName: "Lovelace",
  visits: 0,
});

userData.fullName = computed(
  () => `${userData.firstName} ${userData.lastName}`
);

const userHistory = history(userData);

userData.visits = 1;
userData.lastName = "Byron";

userHistory.travelTo(0);
console.log(json(userData));
// { firstName: "Ada", lastName: "Lovelace", visits: 0, fullName: "Ada Lovelace" }
```

### 🧰 Intégration aux frameworks

```jsx
import { store } from "jods";
import { history } from "jods/history";
import { useJods } from "jods/react";

const counterStore = store({ count: 0 });
export const counterHistory = history(counterStore);

function Counter() {
  const counter = useJods(counterStore);

  return (
    <div>
      <p>Compteur : {counter.count}</p>
      <button
        onClick={() => {
          counter.count++;
        }}
      >
        Incrémenter
      </button>
      <button onClick={() => counterHistory.back()}>Annuler</button>
    </div>
  );
}
```

# 🐿️ 🦆 Introduction à jods

> > Réglez-le et oubliez-le !

```js
state.framework.is = "awesome";
```

**jods (JavaScript Object Dynamics System)** est une bibliothèque d'état réactive, amusante et intuitive qui donne vie aux objets JavaScript. Créez des stores légers qui réagissent aux changements, calculent des valeurs dérivées et maintiennent l'état de votre application synchronisé.

## 🤔 Qu'est-ce que jods ?

jods est une petite bibliothèque de gestion d'état conçue pour être simple, flexible et puissante. Elle est parfaite pour :

- 🔄 Synchroniser l'état de l'application
- 🚀 Alimenter des APIs
- 🎨 Construire des interfaces utilisateur réactives sans frameworks lourds

## ✨ Fonctionnalités clés

- ☁️ Zéro dépendance
- 🧠 Valeurs calculées intégrées
- ⚡ Fonctionne avec React/Preact via useSyncExternalStore
- 🧱 `jods/element` optionnel (**1.71 kB** gzip) pour des Web Components simples, y compris des `static props` réactives et un suivi automatique des stores sans configuration
- 🧷 Préférez `jods/html` (**2.93 kB** gzip standalone, **4.40 kB** avec `jods/element`, **0 B** s'il n'est pas utilisé) pour un markup familier style Lit. Remplacez par `jods/h` (**401 B** standalone, **1.91 kB** avec `jods/element`) pour un bundle plus petit. Les listes avec clé utilisent `jods/list` optionnel (**522 B** gzip).
- 📷 Clonage profond intégré avec json()
- 🧬 API minimale, pas d'actions ou de reducers complexes
- 🧪 Détection de différences intégrée
- 🧩 Indépendant des frameworks, mais s'intègre bien avec React/Preact/Remix

Les sous-chemins optionnels gardent hors de votre bundle les fonctionnalités inutilisées : `jods/history`, `jods/persist`, `jods/persist/local`, `jods/persist/session`, `jods/persist/indexeddb`, `jods/batch`, `jods/element`, `jods/h`, `jods/html`, `jods/list`, et plus encore.

## 📦 Installation

```bash
npm install jods
```

## 🌱 Utilisation de base

```js
import { store, json, onUpdate, computed } from "jods";

const user = store({
  firstName: "Pip",
  lastName: "Hazel",
  mood: "curious",
});

// S'abonner aux changements
onUpdate(user, (newUserState) => {
  console.log("État utilisateur mis à jour :", json(newUserState));
});

// Modifier les champs existants
user.firstName = "Pip Hazel";
user.mood = "sneaky";

// Ajouter un nouveau champ calculé
user.fullName = computed(() => `${user.firstName} ${user.lastName}`);

console.log(json(user));
// { firstName: "Pip Hazel", lastName: "Hazel", mood: "sneaky", fullName: "Pip Hazel Hazel" }
```

## 🌟 Pourquoi choisir jods ?

jods ramène la gestion d'état à l'essentiel. Il offre une API simple et intuitive qui donne l'impression de travailler avec des objets JavaScript ordinaires, tout en ajoutant de puissantes capacités réactives.

## 🎓 Tutoriels

- [⚡ Démarrage rapide - Compteur de glands (5-10 min)](https://jods.run/fr/tutorials/quickstart.md)
- [🧠 Construire un portail de chat LLM (~30 min)](https://jods.run/fr/tutorials/llm-portal.md)

Prêt à en savoir plus ? Explorons jods en profondeur. 🚀 🐿️ 🦆

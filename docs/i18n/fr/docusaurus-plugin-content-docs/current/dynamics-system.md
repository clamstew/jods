---
sidebar_position: 2
title: Qu'est-ce qu'un système de dynamiques ?
description: Comprendre jods comme un JavaScript Object Dynamics System
---

# 🧠 Qu'est-ce qu'un système de dynamiques ?

## 🔄 Au-delà de la gestion d'état traditionnelle

Un **système de dynamiques** représente une évolution importante dans la façon dont nous pensons la gestion d'état dans les applications JavaScript. Contrairement aux solutions traditionnelles, qui se concentrent uniquement sur le stockage et la mise à jour de valeurs, un système de dynamiques crée un _écosystème vivant et réactif_ où les objets réagissent de façon intuitive aux changements, calculent des valeurs dérivées et maintiennent la cohérence dans toute votre application.

## 💡 La philosophie de jods

jods (**J**avaScript **O**bject **D**ynamics **S**ystem) adopte une approche fondamentalement différente des autres bibliothèques d'état. Au lieu de vous demander d'apprendre des motifs complexes, des middlewares ou des actions/reducers, jods embrasse la façon naturelle dont les développeurs travaillent déjà avec les objets JavaScript.

Au fond, un système de dynamiques :

1. **📱 Se sent naturel** : utilise des mutations directes (`user.name = "Burt"`) plutôt que des dispatchers d'actions verbeux
2. **🔄 Réagit avec intelligence** : suit automatiquement les dépendances et déclenche les mises à jour
3. **🧮 Calcule sans effort** : gère les valeurs dérivées via de simples déclarations de fonctions
4. **📷 Prend des instantanés sans friction** : crée des instantanés cohérents et sérialisables de l'état de l'application
5. **🧬 Relie les environnements** : fonctionne de la même façon côté client, côté serveur ou dans tout environnement JavaScript

## 🔍 En quoi un système de dynamiques est-il différent ?

Comparons jods à quelques approches populaires :

<div className="table-container" id="compare" style={{width: '100%', maxWidth: '900px', margin: '0 auto', overflowX: 'auto', borderRadius: '8px', boxShadow: '0 4px 15px rgba(0, 0, 0, 0.1)'}}>

| FONCTIONNALITÉ        | OBJET TRADITIONNEL    | REDUX                       | ZUSTAND                    | JODS (SYSTÈME DE DYNAMIQUES)                           |
| --------------------- | --------------------- | --------------------------- | -------------------------- | ------------------------------------------------------ |
| Mettre à jour l'état  | `obj.name = "Burt"`   | `dispatch(setName("Burt"))` | `setState({name: "Burt"})` | `user.name = "Burt"`                                   |
| Réactivité            | Aucune                | Abonnements manuels         | Fonctions sélecteur        | Automatique + granulaire                               |
| Valeurs calculées     | Fonctions manuelles   | Fonctions sélecteur         | Fonctions sélecteur        | `computed(() => user.firstName + " " + user.lastName)` |
| Sérialisation         | `JSON.stringify(obj)` | Sérialiseurs personnalisés nécessaires | Sérialiseurs personnalisés nécessaires | `json(user)`                              |
| Intégration de frameworks | Aucune            | Nécessite des connecteurs   | Hooks                      | Hooks directs et légers                                |

</div>

## ⚡ La puissance des dynamiques : exemples de code

Voyons comment un système de dynamiques rend le développement plus intuitif :

```typescript
import { store, computed, onUpdate, json, diff } from "jods";
import { batch } from "jods/batch";

// Créer un store réactif
const user = store({
  firstName: "Burt",
  lastName: "Macklin",
  age: 36,
  department: "FBI",
});

// Ajouter une propriété calculée - elle se recalcule seulement quand les dépendances changent
user.fullName = computed(() => `${user.firstName} ${user.lastName}`);

// S'abonner aux changements avec le nouvel état et l'ancien
onUpdate(user, (newState, oldState) => {
  console.log("État précédent :", json(oldState));
  console.log("État actuel :", json(newState));

  // L'agent Macklin enquête sur les changements avec diff()
  const changes = diff(oldState, newState);
  console.log("Dossier de l'agent Macklin :", changes);
  console.log(
    "Macklin : 'J'ai identifié tous les changements. Comme je le soupçonnais !'"
  );
});
// Faites des changements directement : on dirait du JavaScript ordinaire !
user.firstName = "FBI Agent";
// Journaux :
// État précédent : {
//   firstName: 'Burt',
//   lastName: 'Macklin',
//   age: 36,
//   department: 'FBI',
//   fullName: 'Burt Macklin'
// }
// État actuel : {
//   firstName: 'FBI Agent',
//   lastName: 'Macklin',
//   age: 36,
//   department: 'FBI',
//   fullName: 'FBI Agent Macklin'
// }
// Dossier de l'agent Macklin : {
//   firstName: { from: 'Burt', to: 'FBI Agent' },
//   fullName: { from: 'Burt Macklin', to: 'FBI Agent Macklin' }
// }
// Macklin : 'J'ai identifié tous les changements. Comme je le soupçonnais !'

// Plusieurs propriétés dans une seule notification : enveloppez Object.assign dans batch().
// Object.assign(user, …) seul déclenche une mise à jour par propriété. batch les regroupe.
// Mutez le proxy sur place ; ne réassignez pas `user = { ...user, ... }` (cela remplace le proxy réactif par un objet simple).
batch(user, () => {
  Object.assign(user, {
    lastName: "Macklin Jr.",
    age: 37,
    department: "Special Agent Division",
  });
});
// Le diff() montrera tous les changements d'un coup, et les propriétés calculées se mettent à jour automatiquement
```

## 🦋 Adaptabilité dynamique

Un aspect clé d'un système de dynamiques est sa capacité à s'adapter à la façon dont les développeurs et l'IA travaillent ensemble 🧑‍💻🤖. À mesure que l'IA devient plus importante pour la génération et la maintenance de code, jods fournit un modèle qui :

1. **🤖 Fonctionne avec le code assisté par IA** : des motifs prévisibles aident les outils d'IA à comprendre et modifier le code
2. **📝 Exige peu de boilerplate** : concentrez-vous sur la logique métier, pas sur la plomberie
3. **⚡ S'intègre partout** : fonctionne avec React, Preact, Remix ou JS vanilla
4. **🔍 Facilite le débogage** : débogage par voyage dans le temps avec `history(store)`
5. **🧩 Se compose naturellement** : construisez un état complexe en combinant des pièces simples

## 🏗️ Les dynamiques dans un contexte full-stack

Dans une application full-stack, en particulier avec des frameworks comme Remix, un système de dynamiques sert de pont parfait entre l'état serveur et l'état client :

```js
// Définir un modèle une seule fois avec jods/remix
export const todoStore = defineStore({
  name: "todos",
  schema: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        text: z.string(),
        completed: z.boolean(),
      })
    ),
    filter: z.enum(["all", "active", "completed"]),
  }),
  // Gestionnaire côté serveur
  handlers: {
    async addTodo({ current, form }) {
      return {
        ...current,
        items: [
          ...current.items,
          {
            id: crypto.randomUUID(),
            text: form.get("text"),
            completed: false,
          },
        ],
      };
    },
  },
});

// Utiliser dans un composant avec la même API simple
function TodoApp() {
  const todos = useJodsStore(todoStore);
  const { Form } = useJodsForm(todoStore, "addTodo");

  return (
    <div>
      <Form>
        <input name="text" />
        <button type="submit">Ajouter</button>
      </Form>
      <ul>
        {todos.items.map((item) => (
          <li key={item.id}>
            <input
              type="checkbox"
              checked={item.completed}
              onChange={() => (item.completed = !item.completed)}
            />
            {item.text}
          </li>
        ))}
      </ul>
    </div>
  );
}
```

## 🤝 Pourquoi les « dynamiques » comptent pour la collaboration avec l'IA 🤖 🧠

À l'ère du code assisté par IA, l'approche système de dynamiques ouvre de nouvelles possibilités. Quand vous et les outils d'IA collaborez sur le code, jods fournit un modèle mental qui :

- 🗣️ Est facile à expliquer à l'IA (« mets à jour cet état directement »)
- 💻 Est facile pour l'IA à générer correctement
- 📉 Minimise le boilerplate que l'IA doit générer
- 🔄 Fournit des motifs cohérents que l'IA peut comprendre et maintenir
- 🧩 Permet à l'IA de se concentrer sur la logique métier, pas sur la plomberie de l'état

## 🌟 Un modèle vivant de votre application

Un **système de dynamiques** est plus qu'un simple conteneur d'état : c'est un modèle vivant de votre application, qui réagit, calcule et se synchronise automatiquement. En embrassant la façon naturelle dont JavaScript fonctionne, tout en ajoutant réactivité et valeurs calculées, jods crée une expérience de développement à la fois plus simple et plus puissante.

Les jours de la gestion d'état complexe touchent à leur fin. 🎬

👋 Bienvenue dans l'ère des systèmes de dynamiques, où vos objets prennent vie. 🐿️ 🦆

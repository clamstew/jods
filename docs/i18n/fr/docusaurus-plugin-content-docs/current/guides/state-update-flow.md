---
sidebar_position: 4
title: Ce qui se passe quand vous écrivez
description: D'une affectation à la page à jour, en une seule page
---

# Ce qui se passe quand vous écrivez

Vous écrivez dans un store comme dans n'importe quel objet. Cette page montre ce que jods fait ensuite.

```text
user.name = "Alice";
  │
  ├─ same value as before? stop here
  ├─ store the new value
  ├─ mark every computed() that read user.name as out of date
  ├─ run onUpdate callbacks that read user.name        (now)
  └─ ask components that read user.name to render      (soon, once)
```

## Seuls les lecteurs sont prévenus

jods note quelles valeurs chaque callback, `computed()` ou composant lit. Une écriture prévient seulement ceux qui lisent cette valeur.

```js
const user = store({ first: "Pip", last: "Hazel", clicks: 0 });
user.full = computed(() => `${user.first} ${user.last}`);

onUpdate(user, () => console.log(user.full)); // logs "Pip Hazel"

user.first = "Ash"; // logs "Ash Hazel"
user.clicks++; //      logs nothing: the callback does not read clicks
```

Ce qui est lu peut changer d'une exécution à l'autre. jods met ses notes à jour à chaque fois.

## Les valeurs imbriquées fonctionnent de la même façon

```js
store.user.address.city = "Oslo"; // tells readers of city
store.user.address = { city: "Oslo" }; // tells readers of anything in address
```

Changez donc la plus petite partie possible. Voir [Quel outil choisir](./performance-best-practices.md).

## Les valeurs calculées attendent d'être lues

Une écriture marque seulement le `computed()` comme périmé. Il s'exécute de nouveau quand quelque chose le lit, puis garde le résultat jusqu'à ce qu'une de ses entrées change.

## Tout de suite ou juste après

- `onUpdate` et `history` sont prévenus de chaque écriture immédiatement. Un callback `onUpdate` est prévenu de tout changement sous une clé de premier niveau qu'il lit.
- `sync` regroupe les écritures d'environ 100 ms dans un seul message.
- Les composants se redessinent une fois, quand le code en cours est terminé. Dix écritures dans un clic font un seul rendu.

Pour que `onUpdate` reçoive plusieurs écritures en une seule fois, utilisez [`batch`](../batch.md) :

```js
batch(user, () => {
  user.first = "Pip";
  user.last = "Oak";
}); // logs "Pip Oak" once
```

## Les objets qui se contiennent eux-mêmes

Un store peut contenir un objet qui fait référence à lui-même. `diff()` signale la répétition. `json()` la conserve : `JSON.stringify()` ne peut donc pas transformer le résultat en texte.

Voir aussi : [Réactivité fine](../fine-grained-reactivity.md) pour plus de détails.

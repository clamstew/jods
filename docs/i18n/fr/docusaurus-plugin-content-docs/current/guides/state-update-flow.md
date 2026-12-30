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
  └─ store the new value, and note: user.name is new

… the rest of your code runs …

  ├─ run each onUpdate callback that read something new
  ├─ draw each element that read something new
  └─ all of it is one undo step
```

## Seuls les lecteurs sont prévenus

jods note quelles valeurs chaque callback, `computed()` ou composant lit. Une écriture prévient seulement ceux qui lisent cette valeur.

```js
const user = store({ first: "Pip", last: "Hazel", clicks: 0 });
user.full = computed(() => `${user.first} ${user.last}`);

onUpdate(user, () => console.log(user.full)); // logs "Pip Hazel"

user.clicks++; // nobody runs: the callback does not read clicks
user.first = "Dewey";
user.first = "Ash"; // logs "Ash Hazel" once, when this code is done
```

Ce qui est lu peut changer d'une exécution à l'autre. jods met ses notes à jour à chaque fois.

## Les valeurs imbriquées fonctionnent de la même façon

```js
store.user.address.city = "Oslo"; // tells readers of city
store.user.address = { city: "Oslo" }; // tells readers of anything in address
```

Changez donc la plus petite partie possible. Voir [Quel outil choisir](./performance-best-practices.md).

## Les valeurs calculées attendent d'être lues

Un `computed()` s'exécute quand quelque chose le lit, puis garde le résultat jusqu'à ce qu'une de ses entrées change. La ligne suivante a donc déjà la bonne valeur.

## Tout de suite ou juste après

- **Le store a la nouvelle valeur tout de suite,** et chaque `computed()` aussi.
- **Ceux qui écoutent sont prévenus une seule fois, quand votre code a fini :** d'abord `onUpdate`, puis les éléments de la page, puis `history`. Dix écritures dans un clic font une seule mise à jour. Ce qu'un callback écrit en fait partie.

La ligne suivante a besoin du résultat, par exemple d'un champ qui vient d'être dessiné ? Appelez d'abord [`flush()`](../api-reference.md#flush) :

```js
form.editing = true;
flush();
this.querySelector("input").focus();
```

## Les objets qui se contiennent eux-mêmes

Un store peut contenir un objet qui fait référence à lui-même. `diff()` signale la répétition. `json()` la conserve : `JSON.stringify()` ne peut donc pas transformer le résultat en texte.

Voir aussi : [Réactivité fine](../fine-grained-reactivity.md) pour plus de détails.

---
sidebar_position: 5
---

# 🔋 Mises à jour par lots

`batch()` retient les appels des abonnés du store jusqu'au retour du callback, ainsi `onUpdate` s'exécute une fois pour plusieurs écritures. [`history`](./time-travel-debugging) enregistre déjà une étape d'annulation par tour. Pour regrouper des écritures de plusieurs tours en une seule étape d'annulation, utilisez `history(store, { throttleMs })`.

```js
import { onUpdate, store } from "jods";
import { batch } from "jods/batch";

const user = store({ first: "Pip", last: "Hazel" });
onUpdate(user, () => console.log(user.first, user.last));

batch(user, () => {
  user.first = "Dewey";
  user.last = "Pond";
}); // affiche "Dewey Pond" une fois
```

## En avez-vous besoin ?

Souvent non. Les composants, `useJods` dans un même gestionnaire d'événement, `persist` et `sync` regroupent déjà plusieurs écritures. Utilisez `batch()` quand :

- un callback de `onUpdate` ne doit pas voir un changement à moitié fait

Dans le lot, les lectures et les valeurs `computed()` sont déjà à jour.

## Plusieurs écritures dans un tour

Un tour est déjà une étape d'annulation, avec ou sans `batch()`. Ici `batch()` empêche seulement les abonnés de voir un déplacement à moitié fait :

```js
import { history } from "jods/history";

const boardHistory = history(board);

function moveCard(card, from, to) {
  batch(board, () => {
    from.cards.splice(from.cards.indexOf(card), 1);
    to.cards.push(card);
  });
}

boardHistory.undo(); // la carte est de retour dans sa première liste
```

## Commencer maintenant, finir plus tard

```js
import { beginBatch, commitBatch } from "jods/batch";

beginBatch(cart);
cart.items.push(apple);
cart.items.push(pear);
commitBatch();
```

Préférez `batch()` : il se termine aussi quand votre code lève une erreur. `isBatchActive()` indique si un lot est ouvert.

## Règles

- **Le premier argument est le store lui-même,** pas un objet qu'il contient. Toute autre valeur lève une `TypeError`.
- **`batch()` retourne** ce que retourne votre fonction.
- **La fonction ne doit pas être `async`.** Le lot se termine au premier `await`.
- **Si votre fonction lève une erreur,** les écritures déjà faites restent, les lecteurs sont prévenus et vous recevez l'erreur.
- **Un lot dans un autre** sur le même store le rejoint : les lecteurs sont prévenus à la fin du lot extérieur.
- **Chaque store a son propre lot.** Les écritures dans un autre store préviennent tout de suite.

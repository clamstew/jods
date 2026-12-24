---
sidebar_position: 5
---

# 🔋 Mises à jour par lots

Avec `batch()`, plusieurs écritures comptent comme une seule. Les callbacks de `onUpdate` s'exécutent une fois, et [`history`](./time-travel-debugging) enregistre une seule étape à annuler.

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
- plusieurs écritures doivent être une seule étape à annuler

Dans le lot, les lectures et les valeurs `computed()` sont déjà à jour.

## Annuler plusieurs changements à la fois

```js
import { history } from "jods/history";

const boardHistory = history(board);

function moveCard(card, from, to) {
  batch(board, () => {
    from.cards.splice(from.cards.indexOf(card), 1);
    to.cards.push(card);
  });
}

boardHistory.back(); // la carte est de retour dans sa première liste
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
- **La première écriture imbriquée** d'un lot, comme `cart.items.push(item)`, copie l'état de tout le store. Avec un très grand store, n'écrivez que des clés de premier niveau, ou passez-vous du lot.

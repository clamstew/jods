---
sidebar_position: 5
---

# 🔋 Mises à jour par lots

Vous avez rarement besoin de cette page. **Plusieurs écritures font déjà une seule mise à jour :** `onUpdate`, les composants, l'annulation et sync sont prévenus une seule fois, quand votre code a fini.

`batch()` est fait pour le code qui a besoin du résultat à la ligne suivante. Quand il a fini, tout le monde est prévenu et la page est dessinée :

```js
import { batch } from "jods/batch";

batch(form, () => {
  form.editing = true;
  form.name = "Pip";
});
document.querySelector("input").focus(); // le champ est là
```

[`flush()`](./api-reference#flush) après les écritures fait la même chose, et fait partie de `jods` lui-même.

## Règles

- **Le premier argument est un store,** pas un objet qu'il contient. Toute autre valeur lève une `TypeError`.
- **`batch()` retourne** ce que retourne votre fonction.
- **Si votre fonction lève une erreur,** les écritures déjà faites restent, tout le monde en est prévenu et vous recevez l'erreur.
- **Une fonction `async`** ne compte que jusqu'à son premier `await`.
- **Un lot dans un autre** le rejoint : tout le monde est prévenu à la fin du lot extérieur.

## Commencer maintenant, finir plus tard

```js
import { beginBatch, commitBatch } from "jods/batch";

beginBatch(cart);
cart.items.push(apple);
cart.items.push(pear);
commitBatch(); // tout le monde est prévenu
```

Préférez `batch()` : il se termine aussi quand votre code lève une erreur. `isBatchActive()` indique si un lot est ouvert. Un lot jamais terminé ne retient personne : tout le monde est prévenu quand votre code a fini.

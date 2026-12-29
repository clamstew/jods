---
sidebar_position: 5
---

# 🔋 Actualizaciones por lotes

`batch()` retiene las llamadas a los suscriptores del store hasta que vuelve el callback, así que `onUpdate` se ejecuta una vez para varias escrituras. [`history`](./time-travel-debugging) ya registra un paso de deshacer por turno. Para agrupar escrituras de varios turnos en un solo paso de deshacer, usa `history(store, { throttleMs })`.

```js
import { onUpdate, store } from "jods";
import { batch } from "jods/batch";

const user = store({ first: "Pip", last: "Hazel" });
onUpdate(user, () => console.log(user.first, user.last));

batch(user, () => {
  user.first = "Dewey";
  user.last = "Pond";
}); // muestra "Dewey Pond" una vez
```

## ¿Lo necesitas?

A menudo no. Los componentes, `useJods` en un mismo manejador de eventos, `persist` y `sync` ya agrupan varias escrituras. Usa `batch()` cuando:

- un callback de `onUpdate` no deba ver un cambio a medias

Dentro del lote, las lecturas y los valores `computed()` ya están al día.

## Varias escrituras en un turno

Un turno ya es un paso de deshacer, con o sin `batch()`. Aquí `batch()` solo evita que los suscriptores vean un movimiento a medias:

```js
import { history } from "jods/history";

const boardHistory = history(board);

function moveCard(card, from, to) {
  batch(board, () => {
    from.cards.splice(from.cards.indexOf(card), 1);
    to.cards.push(card);
  });
}

boardHistory.undo(); // la tarjeta vuelve a su primera lista
```

## Empezar ahora, terminar después

```js
import { beginBatch, commitBatch } from "jods/batch";

beginBatch(cart);
cart.items.push(apple);
cart.items.push(pear);
commitBatch();
```

Es mejor usar `batch()`: también termina cuando tu código lanza un error. `isBatchActive()` indica si hay un lote abierto.

## Reglas

- **El primer argumento es el propio store,** no un objeto que está dentro. Cualquier otra cosa lanza un `TypeError`.
- **`batch()` devuelve** lo que devuelve tu función.
- **La función no puede ser `async`.** El lote termina en el primer `await`.
- **Si tu función lanza un error,** las escrituras anteriores se quedan, se avisa a los lectores y recibes el error.
- **Un lote dentro de otro** en el mismo store se une a él: se avisa a los lectores cuando termina el de fuera.
- **Cada store tiene su propio lote.** Las escrituras en otro store avisan enseguida.

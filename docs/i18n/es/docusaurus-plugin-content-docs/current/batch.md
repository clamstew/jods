---
sidebar_position: 5
---

# 🔋 Actualizaciones por lotes

Rara vez necesitas esta página. **Varias escrituras ya son una sola actualización:** `onUpdate`, los componentes, deshacer y sync se enteran una sola vez, cuando tu código termina.

`batch()` es para el código que necesita el resultado en la línea siguiente. Cuando termina, todos se han enterado y la página está dibujada:

```js
import { batch } from "jods/batch";

batch(form, () => {
  form.editing = true;
  form.name = "Pip";
});
document.querySelector("input").focus(); // el campo está ahí
```

[`flush()`](./api-reference#flush) después de las escrituras hace lo mismo, y forma parte del propio `jods`.

## Reglas

- **El primer argumento es un store,** no un objeto que está dentro. Cualquier otra cosa lanza un `TypeError`.
- **`batch()` devuelve** lo que devuelve tu función.
- **Si tu función lanza un error,** las escrituras anteriores se quedan, todos se enteran de ellas y recibes el error.
- **Una función `async`** solo cuenta hasta su primer `await`.
- **Un lote dentro de otro** se une a él: todos se enteran cuando termina el de fuera.

## Empezar ahora, terminar después

```js
import { beginBatch, commitBatch } from "jods/batch";

beginBatch(cart);
cart.items.push(apple);
cart.items.push(pear);
commitBatch(); // todos se han enterado
```

Es mejor usar `batch()`: también termina cuando tu código lanza un error. `isBatchActive()` indica si hay un lote abierto. Uno que nunca se cierra no retiene a nadie: se enteran cuando tu código termina.

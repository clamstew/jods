---
sidebar_position: 4
title: Qué pasa cuando escribes
description: De una asignación a la página actualizada, en una sola página
---

# Qué pasa cuando escribes

Escribes en un store como en cualquier objeto. Esta página muestra lo que jods hace después.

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

## Solo se avisa a quien lee

jods anota qué valores lee cada callback, `computed()` o componente. Una escritura avisa solo a quienes leen ese valor.

```js
const user = store({ first: "Pip", last: "Hazel", clicks: 0 });
user.full = computed(() => `${user.first} ${user.last}`);

onUpdate(user, () => console.log(user.full)); // logs "Pip Hazel"

user.clicks++; // nobody runs: the callback does not read clicks
user.first = "Dewey";
user.first = "Ash"; // logs "Ash Hazel" once, when this code is done
```

Lo que se lee puede cambiar de una ejecución a otra. jods actualiza sus notas cada vez.

## Los valores anidados funcionan igual

```js
store.user.address.city = "Oslo"; // tells readers of city
store.user.address = { city: "Oslo" }; // tells readers of anything in address
```

Así que cambia la parte más pequeña posible. Consulta [Qué herramienta usar](./performance-best-practices.md).

## Los valores calculados esperan a que alguien los lea

Un `computed()` se ejecuta cuando algo lo lee, y guarda el resultado hasta que cambia una de sus entradas. Así, la línea siguiente ya tiene el valor correcto.

## Ahora o enseguida

- **El store tiene el valor nuevo al instante,** y cada `computed()` también.
- **Quien escucha se entera una sola vez, cuando tu código termina:** primero `onUpdate`, luego los elementos de la página, luego `history`. Diez escrituras en un clic son una sola actualización. Lo que escribe un callback forma parte de ella.

¿La línea siguiente necesita el resultado, por ejemplo un campo que se acaba de dibujar? Llama antes a [`flush()`](../api-reference.md#flush):

```js
form.editing = true;
flush();
this.querySelector("input").focus();
```

## Objetos que se contienen a sí mismos

Un store puede tener un objeto que se refiere a sí mismo. `diff()` marca la repetición. `json()` la conserva, así que `JSON.stringify()` no puede convertir el resultado en texto.

Consulta también: [Reactividad granular](../fine-grained-reactivity.md) para más detalle.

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
  ├─ store the new value
  ├─ mark every computed() that read user.name as out of date
  ├─ run onUpdate callbacks that read user.name        (now)
  └─ ask components that read user.name to render      (soon, once)
```

## Solo se avisa a quien lee

jods anota qué valores lee cada callback, `computed()` o componente. Una escritura avisa solo a quienes leen ese valor.

```js
const user = store({ first: "Pip", last: "Hazel", clicks: 0 });
user.full = computed(() => `${user.first} ${user.last}`);

onUpdate(user, () => console.log(user.full)); // logs "Pip Hazel"

user.first = "Ash"; // logs "Ash Hazel"
user.clicks++; //      logs nothing: the callback does not read clicks
```

Lo que se lee puede cambiar de una ejecución a otra. jods actualiza sus notas cada vez.

## Los valores anidados funcionan igual

```js
store.user.address.city = "Oslo"; // tells readers of city
store.user.address = { city: "Oslo" }; // tells readers of anything in address
```

Así que cambia la parte más pequeña posible. Consulta [Qué herramienta usar](./performance-best-practices.md).

## Los valores calculados esperan a que alguien los lea

Una escritura solo marca el `computed()` como desactualizado. Se ejecuta de nuevo cuando algo lo lee, y guarda el resultado hasta que cambie una de sus entradas.

## Ahora o enseguida

- `onUpdate` y `history` se enteran de cada escritura al instante. Un callback de `onUpdate` se entera de cualquier cambio dentro de una clave de primer nivel que lee.
- `sync` agrupa las escrituras de unos 100 ms en un solo mensaje.
- Los componentes se renderizan una vez, cuando termina el código actual. Diez escrituras en un clic son un solo render.

Para que `onUpdate` reciba varias escrituras como una sola, usa [`batch`](../batch.md):

```js
batch(user, () => {
  user.first = "Pip";
  user.last = "Oak";
}); // logs "Pip Oak" once
```

## Objetos que se contienen a sí mismos

Un store puede tener un objeto que se refiere a sí mismo. `diff()` marca la repetición. `json()` la conserva, así que `JSON.stringify()` no puede convertir el resultado en texto.

Consulta también: [Reactividad granular](../fine-grained-reactivity.md) para más detalle.

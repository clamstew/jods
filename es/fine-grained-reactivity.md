# 🧬 Reactividad de grano fino

> jods anota qué valores usa cada lector. Cuando cambia un valor, solo se ejecutan sus lectores. No escribes selectores.

```js
import { onUpdate, store } from "jods";

const app = store({ user: { name: "Pip" }, theme: "light", count: 0 });

onUpdate(app, () => console.log("Count:", app.count));
onUpdate(app, () => console.log("Theme:", app.theme));

app.count++; // solo se ejecuta el primero
app.theme = "dark"; // solo se ejecuta el segundo
```

Los dos también se ejecutan una vez al principio. Así sabe jods qué leen.

## Lee solo lo que necesitas {#read-the-store}

Un callback no recibe argumentos. Lee del store, y jods ve qué lee. **Un callback que lo lee todo se ejecuta después de cada cambio:**

```js
// Se ejecuta después de cada cambio del store
onUpdate(app, () => console.log(json(app)));

// Solo se ejecuta cuando cambia count
onUpdate(app, () => console.log(app.count));
```

Usa `json(app)` cuando te interesen todos los cambios, por ejemplo para comparar el estado anterior y el nuevo con `diff()`. Un callback que no lee nada del store también se ejecuta después de cada cambio.

## Quién lee qué

| Lector | Se vuelve a ejecutar cuando |
| --- | --- |
| `render()` en un `JodsElement` | cambia un valor que leyó, una vez para varias escrituras |
| `computed()` | ha cambiado un valor que leyó, y alguien pide el resultado |
| `onUpdate(store, fn)`, `store.subscribe(fn)` | cambia un valor que leyó, o un `computed()` que leyó da otro valor |
| `useJods(store)` en React, sin selector | cambia un valor que leyó |
| `useJods(store)` en Preact | cambia un valor que leyó |

Con `onUpdate`, un callback que lee `app.user.name` no se ejecuta cuando cambia `app.user.age`. Lee cada valor que necesitas. Hasta la 5.x, las dos escrituras lo ejecutaban, porque las dos están debajo de `user`.

En React y en Preact, `useJods(store)` anota cada valor que leyó el componente, también las claves anidadas. Un componente que lee `app.user.name` no se vuelve a renderizar cuando cambia `app.user.age`. `React.memo` no ve un `push()`, porque la lista sigue siendo el mismo objeto: pasa los valores que muestra el hijo.

## Lo que lee puede cambiar

jods vuelve a tomar nota en cada ejecución:

```js
onUpdate(app, () => {
  console.log(app.theme);
  if (app.showDetails) console.log(app.count);
});
```

Mientras `showDetails` es false, un cambio de `count` no ejecuta esto. Cuando es true, sí.

Las listas de claves también cuentan. A `Object.keys(app.user)`, a `"age" in app.user` y a la lectura de una clave que aún no existe se les avisa cuando esa clave se añade o se borra.

**Claves Symbol.** jods no sigue un valor leído bajo una clave Symbol.

- `computed()`, `onUpdate()` y `useJods()` sin selector no siguen estos valores. El estado de jods está pensado como datos simples que se pueden serializar a JSON, y las claves Symbol no se pueden serializar.
- Los objetos anidados siguen las mismas reglas para las claves Symbol.

Hay excepciones.

- `Object.keys()`, `in` y un spread sí notan cuando se añade o se borra una clave Symbol.
- El código que sigue todo el store, por ejemplo con `getState()`, nota cada escritura en una clave Symbol.
- `onUpdate()` y `useJods()` también siguen todo el store cuando lo único que leen es una clave Symbol de primer nivel.
- Un selector de React que devuelve el valor bajo una clave Symbol también vuelve a renderizar cuando ese valor cambia.

Un objeto normal guardado bajo una clave Symbol sigue siendo el objeto original. jods no lo envuelve en un proxy, así que cambiar sus propiedades no actualiza nada.

## Conviene saber

- **Un valor en una variable es una copia.** Después de `const count = app.count`, `count` no cambia nunca. Lee `app.count` donde lo necesites. Un objeto, como `const user = app.user`, sí sigue conectado, hasta que pones otro objeto en su lugar.
- **No cambies lo que lees.** Un callback de `onUpdate` que cambia una clave que también lee se inicia otra vez a sí mismo. Después de un `await`, esto puede seguir sin fin. Para un valor que depende de otros, usa `computed()`.
- **El objeto sigue siendo el mismo.** Después de `app.items.push(1)`, `app.items` es la misma lista. Para notar un cambio así, lee un valor como `app.items.length`.
- **Lee antes de esperar.** Lo que un callback lee más tarde, por ejemplo después de `await` o en un temporizador, no se anota.
- **Un error no detiene a los demás.** Si un callback lanza un error, los demás se ejecutan igual, y después el error llega a la línea que hizo el cambio.
- **`json(store)` en `render()` lo lee todo,** así que el componente se renderiza tras cada cambio. Lee las claves que muestras. [Qué hacer en su lugar](https://jods.run/es/guides/performance-best-practices.md)

## Dejar de escuchar

`onUpdate` y `store.subscribe` devuelven una función que los detiene. Esa función tiene `Symbol.dispose`, así que `using` la detiene al salir del bloque:

```js
import { store } from "jods";

const counter = store({ count: 0 });
{
  using stop = counter.subscribe(() => console.log(counter.count));
  counter.count++;
}
```

También puedes llamar a la función:

```js
const stop = onUpdate(app, () => console.log(app.count));
stop();
```

Los componentes y los hooks lo hacen solos.

Mira también [qué pasa cuando escribes](https://jods.run/es/guides/state-update-flow.md) y [qué herramienta usar en cada caso](https://jods.run/es/guides/performance-best-practices.md).

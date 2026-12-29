# ¿Qué es un sistema dinámico?

> La única idea detrás de jods, en un ejemplo

# 🌀 ¿Qué es un sistema dinámico?

**Tú dices lo que es cierto. Lo demás se deduce.** Esa es la idea de jods, y de su nombre: **J**S**O**N **D**ynamics **S**ystem.

Una hoja de cálculo funciona igual. Escribes un número en una celda, y los totales y el gráfico cambian. Nadie le dice al gráfico que se actualice.

## Tres partes

Primero, tus herramientas:

```js
import { store, computed, onUpdate } from "jods"; // hechos, reglas, reacciones
import { JodsElement } from "jods/element"; // un componente
import { html } from "jods/html"; // lo que muestra
```

**1. Hechos.** Lo que sabes, en un objeto normal:

```js
const stash = store({ acorns: 0, goal: 10 });
```

**2. Reglas.** Lo que se deduce de los hechos:

```js
stash.missing = computed(() => Math.max(0, stash.goal - stash.acorns));
stash.full = computed(() => stash.missing === 0);
```

**3. Reacciones.** Lo que la gente debe ver:

```js
class AcornStash extends JodsElement {
  render() {
    return html`<p>${stash.full ? "Full!" : `${stash.missing} to go`}</p>`;
  }
}
AcornStash.define("acorn-stash");

onUpdate(stash, () => {
  document.title = stash.full ? "Full!" : "Gathering";
});
```

Ahora cambia un hecho:

```js
stash.acorns = 10;
```

`missing` es 0, `full` es true, y el título de la pestaña dice "Full!". Un instante después lo dice también la página. La línea que hizo el cambio no sabe nada de ellos.

## ¿Por qué no hacerlo a mano?

Sin esto, cada cambio debe recordar todo lo que depende de él:

```js
let acorns = 0;
let goal = 10;

function addAcorn() {
  acorns++;
  showMissing();
  showFull();
  setTitle();
}

function setGoal(next) {
  goal = next;
  showMissing();
  showFull(); // forgot setTitle(): the title is now wrong
}
```

La aplicación se complica con cada cosa nueva en la página. Con reglas y reacciones, algo nuevo en la página es solo un lector más, y el código que cambia los hechos se queda como está.

## Lo que ganas

- **Un solo lugar para cada hecho.** No mantienes `full` al día con `acorns`. Se calcula.
- **Menos trabajo para el navegador.** jods anota lo que lee cada regla y cada componente, y solo vuelve a ejecutar esos. En React, `useJods` sigue la misma regla. En Preact, `useJods` sigue ejecutando el componente con cada cambio del store.
- **Deshacer, guardar y sincronizar.** Los hechos son un objeto normal, así que [`history`](https://jods.run/es/time-travel-debugging.md), [`persist`](https://jods.run/es/state-persistence.md) y [`sync`](https://jods.run/es/sync/framework-integration.md) pueden registrar, guardar o enviar los cambios.
- **Menos lugares donde mirar, para ti y para un agente de código.** Para añadir una funcionalidad, cambia un hecho o añade una regla. No hay que buscar todos los lugares que deben enterarse.

## Tres hábitos

1. **Guarda hechos, no resultados.** Si se puede calcular, usa un `computed()`.
2. **Cambia el objeto mismo.** `stash.goal = 5`, no una copia nueva del store.
3. **Reglas sin efectos.** Un `computed()` solo calcula un valor. Guardar, enviar o escribir en la consola va en un manejador de eventos o en `onUpdate`.

## Siguiente paso

- [🔁 Qué ocurre cuando escribes](https://jods.run/es/guides/state-update-flow.md): qué se ejecuta ahora y qué un poco después
- [🧩 Organiza tu estado](https://jods.run/es/guides/complex-state-patterns.md): un store o varios
- [🧱 Web Components](https://jods.run/es/guides/web-components.md): la página como reacción
- [⚖️ Comparación](https://jods.run/es/comparison.md) con Redux, Zustand y otras

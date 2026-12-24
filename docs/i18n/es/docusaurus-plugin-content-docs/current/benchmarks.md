---
sidebar_position: 3
---

# Benchmarks

¿Qué tan rápido es jods junto a Preact, Lit, Valtio y Zustand?

- **En la página,** jods dibuja 1.000 filas más o menos tan rápido como Preact. Los cambios pequeños tardan unos milisegundos más.
- **En el store,** jods es mucho más rápido que Valtio al crear stores y al copiarlos. Valtio es más rápido en los cambios simples.
- **Zustand y Preact signals** son aún más rápidos en los cambios simples. Hacen menos: no siguen lo que cambias dentro de un objeto.
- **En tamaño,** jods es más grande que todos menos Redux Toolkit. [Mira abajo](#size).

La mayoría de las apps nunca nota estas diferencias. Una pantalla muestra una imagen nueva cada 16,7 ms, y los cambios pequeños de abajo tardan menos de la mitad en todas las librerías.

## En la página {#page}

La misma tabla con 1.000 filas, en Chrome. Milisegundos desde el cambio hasta que el navegador ha colocado todo. **Menos es mejor.**

|  | jods | Preact | Lit | Preact + signals | jods, un elemento por fila | A mano |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Dibujar 1.000 filas | 37 | 37 | 40 | 37 | 50 | 33 |
| Añadir 1.000 más | 69 | 49 | 55 | 70 | 70 | 54 |
| Cambiar el texto de una fila | 6,3 | 4,7 | 3,2 | 2,5 | 3,5 | 2,6 |
| Cambiar una de cada diez filas | 23 | 15 | 19 | 17 | 19 | 17 |
| Seleccionar una fila | 3,1 | 2,4 | 1,9 | 6,2 | 3,2 | 0,3 |
| Intercambiar las filas 2 y 999 | 7,3 | 5,0 | 5,4 | 4,4 | 6,7 | 3,3 |
| Invertir el orden | 42 | 35 | 35 | 48 | 47 | 47 |
| Quitar una fila | 7,2 | 4,8 | 5,3 | 3,7 | 6,2 | 3,4 |

"A mano" no usa ninguna librería, solo `document.createElement` y similares. Es el mínimo posible.

**Dónde jods es más lento:** añadir filas a una lista larga tarda cerca de un 40 % más que en Preact, y un cambio pequeño tarda de 1 a 3 ms más.

**Un elemento por fila** ayuda cuando cambian a menudo filas sueltas: solo esa fila se dibuja otra vez. A cambio, crear las filas tarda más.

## En el store {#store}

Solo el estado, sin página, en Node. Veces por segundo. **Más es mejor.**

|  | jods | Valtio | Zustand | Preact signals |
| --- | ---: | ---: | ---: | ---: |
| Crear un store | 210.000 | 2.400 | **300.000** | 270.000 |
| Cambiar un valor | 1,9 M | 2,8 M | 6,0 M | **9,4 M** |
| Cambiar un valor a cuatro niveles | 1,2 M | 1,5 M | 4,5 M | **6,6 M** |
| Cambiar un valor 1.000 veces en un batch | 4.500 | 2.700 | 5.900 | **30.000** |
| Cambiar un valor y copiar el store | **970.000** | 220.000 | 35.000 | 45.000 |
| Cambiar un valor y leer uno calculado | 1,7 M | 540.000 | – | **18 M** |
| Cambiar un valor con 100 suscriptores | 1,1 M | 260.000 | **7,4 M** | 280.000 |

- **Valtio** es el pariente más cercano: en los dos cambias los valores directamente, también en niveles profundos.
- **Zustand y Preact signals** guardan aquí objetos simples. Reemplazas lo que cambió y copias cada nivel por el camino. Preact signals también puede usar un signal por valor, que sería aún más rápido.
- **Copiar** es `json()` en jods y `snapshot()` en Valtio. Los otros dos no tienen nada parecido, así que usan `structuredClone()`.
- **Los valores calculados** de Valtio vienen de su paquete adicional `valtio-reactive`. Zustand no los tiene.
- **Los suscriptores** reciben el aviso al momento en todas las librerías. En la prueba del batch, Valtio avisa una vez al final, que es su comportamiento normal. Zustand no tiene batch y avisa 1.000 veces.

## jods con el tiempo {#versions}

| | 3.4 | 4.0 | 4.4 |
| --- | ---: | ---: | ---: |
| Dibujar 1.000 filas (ms) | 57 | 39 | 37 |
| Cambiar el texto de una fila (ms) | 7,3 | 5,4 | 6,3 |
| Intercambiar las filas 2 y 999 (ms) | 7,3 | 37 | 7,3 |
| Quitar una fila (ms) | 21 | 6,5 | 7,2 |
| Crear un store (por segundo) | 180.000 | 200.000 | 210.000 |
| Cambiar un valor (por segundo) | 1,1 M | 1,7 M | 1,9 M |
| Cambiar un valor a cuatro niveles (por segundo) | 570.000 | 880.000 | 1,2 M |
| Cambiar un valor y copiar el store (por segundo) | 1,2 M | 670.000 | 970.000 |
| Cambiar un valor y leer uno calculado (por segundo) | 2,0 M | 1,4 M | 1,7 M |

La 4.0 dibuja 1.000 filas y quita una fila más rápido, pero intercambiaba filas más despacio. La 4.3.1 lo arregló. Los cambios en el store son más rápidos con cada versión.

## Tamaño {#size}

Lo que importas para crear un store de la forma habitual (2026-12-24), minificado y comprimido con [size-limit](https://github.com/ai/size-limit). En Redux Toolkit es `configureStore` con `createSlice`. `node scripts/sizes/write.mjs` mide de nuevo y actualiza esta tabla.

| Biblioteca | Versión | Importación | Gzip |
| --- | --- | --- | ---: |
| jods | 4.4.0 | `{ store }` | 4,95 kB |
| valtio | 2.3.2 | `{ proxy }` | 964 B |
| zustand | 5.1.0 | `{ createStore }` | 209 B |
| @preact/signals-core | 1.15.0 | `{ signal }` | 1,60 kB |
| @reduxjs/toolkit | 2.17.0 | `{ configureStore, createSlice }` | 8,98 kB |

**Conclusión:** jods es más grande que Zustand, Valtio y Preact Signals, y más pequeño que Redux Toolkit en su uso habitual. Solo `configureStore` son 2,44 kB, menos que jods. La mayor parte de `store` es el código que sigue objetos y arrays anidados, y avisa solo a quienes leen lo que cambió. Valtio también sigue objetos anidados, con mucho menos código.

[Tamaño del bundle](./bundle-size) muestra lo que añade cada función de jods.

## Cómo medimos {#method}

| | |
| --- | --- |
| Fecha | 2026-12-24 |
| Versiones | jods `4.4.0`, Preact `11.3.0`, Lit `3.3.3`, Valtio `2.3.2`, `valtio-reactive` `0.2.0`, Zustand `5.1.1`, `@preact/signals-core` `1.15.0` |
| Máquina | Un servidor en la nube con 4 núcleos a 2,3 GHz |
| Software | Node 22.24.0, Chrome 159 |

- Cada número es el valor central de 7 rondas, cada una en otro orden. Después de cada cambio en la página se comprueba que el resultado es correcto.
- Todo viene de npm, en la versión que la gente instala.
- Los números varían de una ronda a otra. Considera iguales las diferencias de menos de un tercio. Los valores más bajos y más altos están en [`results.json`](https://github.com/clamstew/jods/blob/main/bench/results.json).
- Escribimos estas pruebas nosotros. Si alguna es injusta con una librería, [dínoslo](https://github.com/clamstew/jods/issues).

Ejecútalas tú, en unos 7 minutos:

```bash
git clone https://github.com/clamstew/jods
cd jods
node bench/run.mjs
```

Para saber en qué es buena cada librería, mira la [Comparación](./comparison).

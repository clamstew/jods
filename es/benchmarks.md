# Benchmarks

> ¿Qué tan rápido es jods junto a Preact, Lit, Valtio y Zustand?

- **En la página,** jods dibuja y añade 1.000 filas tan rápido como Preact y Lit. Los cambios pequeños tardan hasta 3 ms más que en la versión más rápida de Preact.
- **En el store,** jods es entre 3 y 5 veces más rápido que Valtio al copiar, con valores calculados y con muchos suscriptores. Valtio es hasta el doble de rápido en los cambios simples.
- **Zustand y Preact signals** son aún más rápidos en los cambios simples. Hacen menos: no siguen lo que cambias dentro de un objeto.
- **En tamaño,** jods es el más grande de todos ellos. La tabla de abajo necesita 10 kB de código con jods, y de 6 a 9 kB con Preact o Lit.

No verás la mayoría de estas diferencias. Una pantalla muestra una imagen nueva cada 16,7 ms. Cambiar, seleccionar, intercambiar o quitar una fila tarda menos de la mitad en todas las librerías.

## En la página {#page}

La misma tabla con 1.000 filas, en Chrome. Milisegundos desde el cambio hasta que el navegador ha colocado todo. **Menos es mejor.**

|  | jods | Preact | Preact, filas con `memo` | Preact con signals | Lit | jods, un elemento por fila | A mano |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Dibujar 1.000 filas | 34 | 32 | 35 | 38 | 34 | 45 | 34 |
| Añadir 1.000 más | 48 | 48 | 50 | 52 | 50 | 63 | 50 |
| Cambiar el texto de una fila | 4,2 | 4,1 | 3,0 | 2,2 | 2,4 | 2,5 | 2,1 |
| Cambiar una de cada diez filas | 15 | 17 | 14 | 14 | 14 | 14 | 16 |
| Seleccionar una fila | 2,5 | 2,1 | 0,7 | 0,8 | 1,5 | 2,2 | 0,2 |
| Intercambiar las filas 2 y 999 | 6,1 | 4,6 | 3,5 | 3,9 | 4,6 | 4,9 | 2,7 |
| Invertir el orden | 35 | 35 | 34 | 37 | 39 | 39 | 39 |
| Quitar una fila | 5,5 | 4,7 | 2,9 | 3,4 | 4,7 | 5,5 | 2,8 |
| Código que se carga, con gzip | 10 kB | 5,8 kB | 7,3 kB | 8,6 kB | 7,1 kB | 10 kB | 0,6 kB |

"A mano" no usa ninguna librería, solo lo que tiene el navegador.

**Dónde jods es más lento:** cuando cambia una fila, jods vuelve a ejecutar el código de todas las filas y escribe solo lo que cambió. Preact sin más hace lo mismo. Con `memo` o signals, Preact ejecuta solo la fila que cambió, o incluso menos. Lit también recorre todas las filas, pero lo hace más rápido.

**Un elemento por fila** hace eso en jods. Cambiar una fila es más rápido, pero dibujar todas las filas es más lento.

## En el store {#store}

Solo el estado, sin página, en Node. Veces por segundo. **Más es mejor.**

|  | jods | Valtio | Zustand | Preact signals |
| --- | ---: | ---: | ---: | ---: |
| Crear un store | 300.000 | 3.500 | **440.000** | **470.000** |
| Crear un store y leer todo lo que contiene | 9.800 | 3.100 | **200.000** | **210.000** |
| Cambiar un valor | 2,2 M | 4,3 M | 9,9 M | **15 M** |
| Cambiar un valor a cuatro niveles | 1,4 M | 2,2 M | **7,9 M** | **8,0 M** |
| Cambiar un valor 1.000 veces en un batch | 6.900 | 4.400 | 9.400 | **33.000** |
| Cambiar un valor y copiar el store | **1,6 M** | 300.000 | – | – |
| Cambiar un valor y leer uno calculado | 2,4 M | 720.000 | – | **30 M** |
| Cambiar un valor con 100 suscriptores | 1,7 M | 360.000 | **9,8 M** | 380.000 |

- **Valtio** es el pariente más cercano: en los dos cambias los valores directamente, también en niveles profundos.
- **Zustand y Preact signals** guardan aquí objetos simples. Reemplazas lo que cambió y copias cada nivel por el camino. Preact signals también puede usar un signal por valor, que sería aún más rápido.
- **Crear:** jods prepara los valores interiores cuando los lees por primera vez, y Valtio los prepara todos de una vez. Por eso la segunda línea es la más justa.
- **Copiar** es `json()` en jods y `snapshot()` en Valtio. Los otros dos no lo necesitan: su estado se reemplaza, nunca se cambia, así que ya es una copia.
- **Los valores calculados** de Valtio vienen de su paquete adicional `valtio-reactive`. Zustand no los tiene.
- **Los suscriptores** reciben el aviso al momento en todas las librerías. A Valtio tuvimos que pedírselo: normalmente avisa un instante después, una vez para todos los cambios. La prueba del batch usa esa forma normal. Zustand no tiene batch y avisa 1.000 veces.

## jods con el tiempo {#versions}

| | 3.4 | 4.0 | 4.4 |
| --- | ---: | ---: | ---: |
| Dibujar 1.000 filas (ms) | 54 | 38 | 34 |
| Añadir 1.000 más (ms) | 73 | 59 | 48 |
| Cambiar el texto de una fila (ms) | 5,5 | 4,7 | 4,2 |
| Intercambiar las filas 2 y 999 (ms) | 6,3 | 36 | 6,1 |
| Invertir el orden (ms) | 25 | 34 | 35 |
| Quitar una fila (ms) | 21 | 5,9 | 5,5 |
| Crear un store y leer todo lo que contiene (por segundo) | 16.000 | 9.500 | 9.800 |
| Cambiar un valor (por segundo) | 1,9 M | 2,6 M | 2,2 M |
| Cambiar un valor a cuatro niveles (por segundo) | 790.000 | 1,4 M | 1,4 M |
| Cambiar un valor y copiar el store (por segundo) | 1,7 M | 1,6 M | 1,6 M |
| Cambiar un valor y leer uno calculado (por segundo) | 2,8 M | 2,4 M | 2,4 M |

Desde la 3.4, jods dibuja 1.000 filas más rápido, quita una fila en una cuarta parte del tiempo y cambia valores profundos casi el doble de rápido. Intercambiar filas era lento en la 4.0, y la 4.3.1 lo arregló. Invertir todo el orden es más lento que antes, y también leer por primera vez un store nuevo entero. Las demás diferencias son demasiado pequeñas para contar.

## Tamaño {#size}

Lo que importas para crear un store de la forma habitual (2026-12-24), minificado y comprimido con [size-limit](https://github.com/ai/size-limit). En Redux Toolkit es `configureStore` con `createSlice`. `node scripts/sizes/write.mjs` mide de nuevo y actualiza esta tabla.

| Biblioteca | Versión | Importación | Gzip |
| --- | --- | --- | ---: |
| jods | 4.7.0 | `{ store }` | 4,48 kB |
| valtio | 2.3.2 | `{ proxy }` | 964 B |
| zustand | 5.1.0 | `{ createStore }` | 209 B |
| @preact/signals-core | 1.15.0 | `{ signal }` | 1,60 kB |
| @reduxjs/toolkit | 2.17.0 | `{ configureStore, createSlice }` | 8,98 kB |

**Conclusión:** jods es más grande que Zustand, Valtio y Preact Signals, y más pequeño que Redux Toolkit en su uso habitual. Solo `configureStore` son 2,44 kB, menos que jods. La mayor parte de `store` es el código que sigue objetos y arrays anidados, y avisa solo a quienes leen lo que cambió. Valtio también sigue objetos anidados, con mucho menos código.

[Tamaño del bundle](https://jods.run/es/bundle-size.md) muestra lo que añade cada función de jods.

## Cómo medimos {#method}

| | |
| --- | --- |
| Fecha | 2026-12-24 |
| Versiones | jods `4.4.0`, Preact `11.3.0`, `@preact/signals` `2.12.0`, Lit `3.3.3`, Valtio `2.3.2`, `valtio-reactive` `0.2.0`, Zustand `5.1.1`, `@preact/signals-core` `1.15.0` |
| Máquina | Un servidor en la nube con 4 núcleos a 2,3 GHz |
| Software | Node 22.24.0, Chrome 159 |

- Cada número es el valor central de 7 rondas, cada una en otro orden. Después de cada cambio en la página se comprueba que el resultado es correcto.
- Todo viene de npm, en la versión que la gente instala.
- Los números varían de una ronda a otra. Considera iguales las diferencias de menos de un tercio. Los valores más bajos y más altos están en [`results.json`](https://github.com/clamstew/jods/blob/main/bench/results.json).
- Escribimos estas pruebas nosotros. Si alguna es injusta con una librería, [dínoslo](https://github.com/clamstew/jods/issues).

Ejecútalas tú, en unos 10 minutos. Necesitas Google Chrome, o pon en `CHROME` la ruta de un Chromium:

```bash
git clone https://github.com/clamstew/jods
cd jods
node bench/run.mjs
```

Para saber en qué es buena cada librería, mira la [Comparación](https://jods.run/es/comparison.md).

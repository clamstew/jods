# Benchmarks

> ¿Qué tan rápido es jods junto a Preact, Lit, Valtio y Zustand?

- **En la página,** jods dibuja 1.000 filas en 44 ms, Lit en 39 ms y Preact en 35 ms. Las rondas de una misma librería difieren más que eso. Preact y Lit son más rápidos en los cambios pequeños: jods tarda hasta 3,4 ms más que el más rápido de ellos, y 7 ms más cuando cambia una de cada diez filas.
- **En el store,** jods es 4,6 veces más rápido que Valtio al copiar, y 3 veces con valores calculados. Valtio es hasta 1,8 veces más rápido en los cambios simples. Con 100 suscriptores en un store, jods es el más lento de los cuatro, y Valtio es unas 12 veces más rápido.
- **Zustand y Preact signals** son aún más rápidos en los cambios simples. Hacen menos: no siguen lo que cambias dentro de un objeto.
- **En tamaño,** jods es el más grande de todos ellos. La tabla de abajo necesita 9,5 kB de código con jods, y de 6 a 9 kB con Preact o Lit.

No verás la mayoría de estas diferencias. Una pantalla muestra una imagen nueva cada 16,7 ms. Cambiar, seleccionar, intercambiar o quitar una fila tarda menos de la mitad en todas las librerías.

## En la página {#page}

La misma tabla con 1.000 filas, en Chrome. Milisegundos desde el cambio hasta que el navegador ha colocado todo. **Menos es mejor.**

|  | jods | Preact | Preact, filas con `memo` | Preact con signals | Lit | jods, un elemento por fila | A mano |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Dibujar 1.000 filas | 44 | 35 | 38 | 38 | 39 | 49 | 35 |
| Añadir 1.000 más | 58 | 50 | 52 | 61 | 54 | 77 | 56 |
| Cambiar el texto de una fila | 6,0 | 4,9 | 3,2 | 2,6 | 3,3 | 3,4 | 2,7 |
| Cambiar una de cada diez filas | 22 | 19 | 18 | 15 | 15 | 18 | 17 |
| Seleccionar una fila | 3,3 | 2,5 | 0,9 | 1,0 | 1,9 | 2,9 | 0,3 |
| Intercambiar las filas 2 y 999 | 6,7 | 5,4 | 4,5 | 5,2 | 5,8 | 6,9 | 3,8 |
| Invertir el orden | 38 | 35 | 37 | 36 | 46 | 49 | 42 |
| Quitar una fila | 7,1 | 4,5 | 3,9 | 3,8 | 5,6 | 5,9 | 3,5 |
| Código que se carga, con gzip | 9,5 kB | 5,8 kB | 7,3 kB | 8,6 kB | 7,1 kB | 9,6 kB | 0,6 kB |

"A mano" no usa ninguna librería, solo lo que tiene el navegador.

**Dónde jods es más lento:** cuando cambia una fila, jods vuelve a ejecutar el código de todas las filas y escribe solo lo que cambió. Preact sin más hace lo mismo. Con `memo` o signals, Preact ejecuta solo la fila que cambió, o incluso menos. Lit también recorre todas las filas, pero lo hace más rápido.

**Un elemento por fila** hace eso en jods. Cambiar una fila es más rápido, pero dibujar filas tarda un 12 % más, y añadirlas un 33 %.

## En el store {#store}

Solo el estado, sin página, en Node. Veces por segundo. **Más es mejor.**

|  | jods | Valtio | Zustand | Preact signals |
| --- | ---: | ---: | ---: | ---: |
| Crear un store | 290.000 | 3.000 | **450.000** | **440.000** |
| Crear un store y leer todo lo que contiene | 9.200 | 2.800 | **200.000** | **200.000** |
| Cambiar un valor | 2,4 M | 4,3 M | **10 M** | **13 M** |
| Cambiar un valor a cuatro niveles | 1,4 M | 2,2 M | **7,5 M** | **7,7 M** |
| Cambiar un valor 1.000 veces en un batch | 6.000 | 4.400 | 9.800 | **34.000** |
| Cambiar un valor y copiar el store | **1,3 M** | 290.000 | – | – |
| Cambiar un valor y leer uno calculado | 2,2 M | 700.000 | – | **29 M** |
| Cambiar un valor con 100 suscriptores | 30.000 | 350.000 | **1,6 M** | 300.000 |

- **Valtio** es el pariente más cercano: en los dos cambias los valores directamente, también en niveles profundos.
- **Zustand y Preact signals** guardan aquí objetos simples. Reemplazas lo que cambió y copias cada nivel por el camino. Preact signals también puede usar un signal por valor, que sería aún más rápido.
- **Crear:** jods prepara los valores interiores cuando los lees por primera vez, y Valtio los prepara todos de una vez. Por eso la segunda línea es la más justa. Ahí, Zustand y Preact signals son unas 20 veces más rápidos que jods.
- **Copiar** es `json()` en jods y `snapshot()` en Valtio. Los otros dos no lo necesitan: su estado se reemplaza, nunca se cambia, así que ya es una copia.
- **Los valores calculados** de Valtio vienen de su paquete adicional `valtio-reactive`. Zustand no los tiene.
- **Los suscriptores** reciben el aviso al momento en todas las librerías. A Valtio tuvimos que pedírselo: normalmente avisa un instante después, una vez para todos los cambios. La prueba del batch usa esa forma normal. Zustand no tiene batch y avisa 1.000 veces.
- **Con 100 suscriptores,** Zustand, Valtio y Preact signals son mucho más rápidos. jods hace más en cada llamada: vuelve a anotar lo que lee cada suscriptor, para llamar después solo a los que afecta un cambio. Valtio y Zustand solo llaman a cada función, y Preact signals solo anota que se leyó el signal. Un cambio con 100 suscriptores tarda unos 0,034 ms en jods.

## jods con el tiempo {#versions}

| | 3.4 | 4.0 | 4.4 | 4.8 |
| --- | ---: | ---: | ---: | ---: |
| Dibujar 1.000 filas (ms) | 48 | 47 | 38 | 44 |
| Añadir 1.000 más (ms) | 67 | 56 | 57 | 58 |
| Cambiar el texto de una fila (ms) | 7,4 | 6,2 | 6,0 | 6,0 |
| Intercambiar las filas 2 y 999 (ms) | 6,9 | 45 | 7,1 | 6,7 |
| Invertir el orden (ms) | 39 | 43 | 46 | 38 |
| Quitar una fila (ms) | 22 | 6,9 | 6,7 | 7,1 |
| Crear un store y leer todo lo que contiene (por segundo) | 14.000 | 9.200 | 9.500 | 9.200 |
| Cambiar un valor (por segundo) | 1,6 M | 2,3 M | 2,3 M | 2,4 M |
| Cambiar un valor a cuatro niveles (por segundo) | 690.000 | 1,5 M | 1,5 M | 1,4 M |
| Cambiar un valor y copiar el store (por segundo) | 1,7 M | 1,6 M | 1,5 M | 1,3 M |
| Cambiar un valor y leer uno calculado (por segundo) | 2,9 M | 2,4 M | 2,3 M | 2,2 M |

Desde la 3.4, jods quita una fila en menos de un tercio del tiempo, cambia valores profundos el doble de rápido y los cambios simples 1,5 veces más rápido. Intercambiar filas era lento en la 4.0, y la 4.3.1 lo arregló. Crear un store y leer todo lo que contiene es un tercio más lento que en la 3.4. Copiar y los valores calculados son entre un 20 y un 25 % más lentos.

En la 3.4, intercambiar filas e invertir el orden solo cambiaba el texto dentro de las filas. Desde la 4.0 se mueven las filas mismas. Por eso, estas dos líneas no comparan el mismo trabajo.

**Cambiar un valor y copiar el store es cerca de un 13 % más lento que en la 4.4,** y dibujar 1.000 filas tarda 44 ms en lugar de 38. Las rondas de una misma versión difieren más que eso, así que esta y las demás diferencias entre las dos pueden ser casualidad.

## Tamaño {#size}

Lo que importas para crear un store de la forma habitual (2026-12-25), minificado y comprimido con [size-limit](https://github.com/ai/size-limit). En Redux Toolkit es `configureStore` con `createSlice`. `node scripts/sizes/write.mjs` mide de nuevo y actualiza esta tabla.

| Biblioteca | Versión | Importación | Gzip |
| --- | --- | --- | ---: |
| jods | 4.10.0 | `{ store }` | 4,48 kB |
| valtio | 2.3.2 | `{ proxy }` | 964 B |
| zustand | 5.1.0 | `{ createStore }` | 209 B |
| @preact/signals-core | 1.15.0 | `{ signal }` | 1,60 kB |
| @reduxjs/toolkit | 2.17.0 | `{ configureStore, createSlice }` | 8,98 kB |

**Conclusión:** jods es más grande que Zustand, Valtio y Preact Signals, y más pequeño que Redux Toolkit en su uso habitual. Solo `configureStore` son 2,44 kB, menos que jods. La mayor parte de `store` es el código que sigue objetos y arrays anidados, y avisa solo a quienes leen lo que cambió. Valtio también sigue objetos anidados, con mucho menos código.

[Tamaño del bundle](https://jods.run/es/bundle-size.md) muestra lo que añade cada función de jods.

## Cómo medimos {#method}

| | |
| --- | --- |
| Fecha | 2026-12-25 |
| Versiones | jods `4.8.0`, `4.4.0`, `4.0.1` y `3.4.0`, Preact `11.3.0`, `@preact/signals` `2.12.0`, Lit `3.3.3`, Valtio `2.3.2`, `valtio-reactive` `0.2.0`, Zustand `5.1.1`, `@preact/signals-core` `1.15.0` |
| Máquina | Un servidor en la nube con 4 núcleos a 2,3 GHz |
| Software | Node 22.24.0, Chrome 159 |

- Cada número es el valor central de 15 rondas, cada una en otro orden. Después de cada cambio en la página se comprueba que el resultado es correcto.
- Todo viene de npm, en la versión que la gente instala. Solo Valtio se queda en la 2.x: npm ya da una alfa de la versión 3, y `valtio-reactive` no funciona con ella.
- Los números varían de una ronda a otra: el valor más alto es a menudo casi el doble del más bajo. Considera iguales las diferencias de menos de un tercio. La máquina estaba más tranquila que la última vez, así que no compares estos números con una versión anterior de esta página. Los valores más bajos y más altos están en [`results.json`](https://github.com/clamstew/jods/blob/main/bench/results.json).
- La fila con 100 suscriptores estuvo mal hasta el 25 de diciembre de 2026. Nuestra prueba añadía 100 veces la misma función, y jods y Zustand guardan una función solo una vez, así que tenían mucho menos que hacer. Ahora cada librería recibe 100 funciones distintas.
- Escribimos estas pruebas nosotros. Si alguna es injusta con una librería, [dínoslo](https://github.com/clamstew/jods/issues).

Ejecútalas tú, en unos 20 minutos. Necesitas Google Chrome, o pon en `CHROME` la ruta de un Chromium:

```bash
git clone https://github.com/clamstew/jods
cd jods
node bench/run.mjs 15
```

Para saber en qué es buena cada librería, mira la [Comparación](https://jods.run/es/comparison.md).

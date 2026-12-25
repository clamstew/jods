# Benchmarks

> ¿Qué tan rápido es jods junto a Preact, Lit, Valtio y Zustand?

- **En la página,** jods dibuja 1.000 filas en 42 ms, y Preact y Lit en 38 ms. Lo contamos como igual. Los cambios pequeños tardan hasta 3 ms más que en la versión más rápida de Preact, y cambiar una de cada diez filas tarda 7 ms más.
- **En el store,** jods es entre 2,5 y 4 veces más rápido que Valtio al copiar y con valores calculados. Valtio es hasta 1,5 veces más rápido en los cambios simples. Con 100 suscriptores en un store, jods es el más lento de los cuatro, y Valtio es unas 10 veces más rápido.
- **Zustand y Preact signals** son aún más rápidos en los cambios simples. Hacen menos: no siguen lo que cambias dentro de un objeto.
- **En tamaño,** jods es el más grande de todos ellos. La tabla de abajo necesita 9,5 kB de código con jods, y de 6 a 9 kB con Preact o Lit.

No verás la mayoría de estas diferencias. Una pantalla muestra una imagen nueva cada 16,7 ms. Cambiar, seleccionar, intercambiar o quitar una fila tarda menos de la mitad en todas las librerías.

## En la página {#page}

La misma tabla con 1.000 filas, en Chrome. Milisegundos desde el cambio hasta que el navegador ha colocado todo. **Menos es mejor.**

|  | jods | Preact | Preact, filas con `memo` | Preact con signals | Lit | jods, un elemento por fila | A mano |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Dibujar 1.000 filas | 42 | 38 | 37 | 37 | 38 | 48 | 38 |
| Añadir 1.000 más | 60 | 54 | 59 | 50 | 63 | 77 | 55 |
| Cambiar el texto de una fila | 5,7 | 4,7 | 3,3 | 2,8 | 3,1 | 3,4 | 2,6 |
| Cambiar una de cada diez filas | 23 | 17 | 16 | 18 | 19 | 16 | 14 |
| Seleccionar una fila | 3,1 | 2,6 | 0,9 | 0,9 | 1,8 | 3,1 | 0,3 |
| Intercambiar las filas 2 y 999 | 7,2 | 5,3 | 4,5 | 4,4 | 5,5 | 6,9 | 3,7 |
| Invertir el orden | 36 | 33 | 40 | 34 | 36 | 44 | 40 |
| Quitar una fila | 6,8 | 4,6 | 4,1 | 3,9 | 5,5 | 6,0 | 3,1 |
| Código que se carga, con gzip | 9,5 kB | 5,8 kB | 7,3 kB | 8,6 kB | 7,1 kB | 9,6 kB | 0,6 kB |

"A mano" no usa ninguna librería, solo lo que tiene el navegador.

**Dónde jods es más lento:** cuando cambia una fila, jods vuelve a ejecutar el código de todas las filas y escribe solo lo que cambió. Preact sin más hace lo mismo. Con `memo` o signals, Preact ejecuta solo la fila que cambió, o incluso menos. Lit también recorre todas las filas, pero lo hace más rápido.

**Un elemento por fila** hace eso en jods. Cambiar una fila es más rápido, pero dibujar y añadir filas tarda entre un 15 y un 30 % más.

## En el store {#store}

Solo el estado, sin página, en Node. Veces por segundo. **Más es mejor.**

|  | jods | Valtio | Zustand | Preact signals |
| --- | ---: | ---: | ---: | ---: |
| Crear un store | 260.000 | 2.900 | **380.000** | **410.000** |
| Crear un store y leer todo lo que contiene | 8.200 | 2.400 | **160.000** | **140.000** |
| Cambiar un valor | 1,9 M | 2,7 M | **8,6 M** | **9,8 M** |
| Cambiar un valor a cuatro niveles | 1,3 M | 1,4 M | **5,7 M** | **5,1 M** |
| Cambiar un valor 1.000 veces en un batch | 4.500 | 3.400 | 9.500 | **25.000** |
| Cambiar un valor y copiar el store | **770.000** | 200.000 | – | – |
| Cambiar un valor y leer uno calculado | 1,5 M | 560.000 | – | **22 M** |
| Cambiar un valor con 100 suscriptores | 29.000 | 280.000 | **960.000** | 180.000 |

- **Valtio** es el pariente más cercano: en los dos cambias los valores directamente, también en niveles profundos.
- **Zustand y Preact signals** guardan aquí objetos simples. Reemplazas lo que cambió y copias cada nivel por el camino. Preact signals también puede usar un signal por valor, que sería aún más rápido.
- **Crear:** jods prepara los valores interiores cuando los lees por primera vez, y Valtio los prepara todos de una vez. Por eso la segunda línea es la más justa.
- **Copiar** es `json()` en jods y `snapshot()` en Valtio. Los otros dos no lo necesitan: su estado se reemplaza, nunca se cambia, así que ya es una copia.
- **Los valores calculados** de Valtio vienen de su paquete adicional `valtio-reactive`. Zustand no los tiene.
- **Los suscriptores** reciben el aviso al momento en todas las librerías. A Valtio tuvimos que pedírselo: normalmente avisa un instante después, una vez para todos los cambios. La prueba del batch usa esa forma normal. Zustand no tiene batch y avisa 1.000 veces.
- **Con 100 suscriptores,** Zustand, Valtio y Preact signals son mucho más rápidos. jods hace más en cada llamada: vuelve a anotar lo que lee cada suscriptor, para llamar después solo a los que afecta un cambio. Valtio y Zustand solo llaman a cada función, y Preact signals solo anota que se leyó el signal. Un cambio con 100 suscriptores tarda unos 0,035 ms en jods.

## jods con el tiempo {#versions}

| | 3.4 | 4.0 | 4.4 | 4.7 |
| --- | ---: | ---: | ---: | ---: |
| Dibujar 1.000 filas (ms) | 51 | 43 | 36 | 42 |
| Añadir 1.000 más (ms) | 75 | 60 | 54 | 60 |
| Cambiar el texto de una fila (ms) | 7,0 | 5,6 | 5,1 | 5,7 |
| Intercambiar las filas 2 y 999 (ms) | 7,2 | 41 | 6,7 | 7,2 |
| Invertir el orden (ms) | 31 | 41 | 42 | 36 |
| Quitar una fila (ms) | 24 | 6,6 | 6,4 | 6,8 |
| Crear un store y leer todo lo que contiene (por segundo) | 10.000 | 7.700 | 7.100 | 8.200 |
| Cambiar un valor (por segundo) | 1,4 M | 2,1 M | 2,1 M | 1,9 M |
| Cambiar un valor a cuatro niveles (por segundo) | 470.000 | 1,1 M | 970.000 | 1,3 M |
| Cambiar un valor y copiar el store (por segundo) | 1,1 M | 980.000 | 1,3 M | 770.000 |
| Cambiar un valor y leer uno calculado (por segundo) | 2,0 M | 1,6 M | 1,6 M | 1,5 M |

Desde la 3.4, jods quita una fila en menos de un tercio del tiempo y cambia valores profundos más del doble de rápido. Intercambiar filas era lento en la 4.0, y la 4.3.1 lo arregló. Un cambio simple es algo más de un tercio más rápido. Cambiar un valor y luego copiar el store, o leer uno calculado, es más lento que antes.

En la 3.4, intercambiar filas e invertir el orden solo cambiaba el texto dentro de las filas. Desde la 4.0 se mueven las filas mismas. Por eso, estas dos líneas no comparan el mismo trabajo.

**Cambiar un valor y copiar el store era más lento en la 4.7.0 que en la 4.4,** y no era casualidad. [La 4.7.1 lo arregló](https://github.com/clamstew/jods/issues/478). Dibujar 1.000 filas tardó 42 ms con la 4.7 y 36 ms con la 4.4, pero las rondas de una misma versión difieren más que eso. Lo mismo vale para las demás diferencias entre estas dos.

## Tamaño {#size}

Lo que importas para crear un store de la forma habitual (2026-12-25), minificado y comprimido con [size-limit](https://github.com/ai/size-limit). En Redux Toolkit es `configureStore` con `createSlice`. `node scripts/sizes/write.mjs` mide de nuevo y actualiza esta tabla.

| Biblioteca | Versión | Importación | Gzip |
| --- | --- | --- | ---: |
| jods | 4.8.0 | `{ store }` | 4,48 kB |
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
| Versiones | jods `4.7.0`, `4.4.0`, `4.0.1` y `3.4.0`, Preact `11.3.0`, `@preact/signals` `2.12.0`, Lit `3.3.3`, Valtio `2.3.2`, `valtio-reactive` `0.2.0`, Zustand `5.1.1`, `@preact/signals-core` `1.15.0` |
| Máquina | Un servidor en la nube con 4 núcleos a 2,3 GHz |
| Software | Node 22.24.0, Chrome 159 |

- Cada número es el valor central de 21 rondas, cada una en otro orden. Después de cada cambio en la página se comprueba que el resultado es correcto.
- Todo viene de npm, en la versión que la gente instala. Solo Valtio se queda en la 2.x: npm ya da una alfa de la versión 3, y `valtio-reactive` no funciona con ella.
- Los números varían de una ronda a otra, y ese día variaron mucho: el valor más alto es a menudo cerca del doble del más bajo. Considera iguales las diferencias de menos de un tercio. Los valores más bajos y más altos están en [`results.json`](https://github.com/clamstew/jods/blob/main/bench/results.json).
- La fila con 100 suscriptores estuvo mal hasta el 25 de diciembre de 2026. Nuestra prueba añadía 100 veces la misma función, y jods y Zustand guardan una función solo una vez, así que tenían mucho menos que hacer. Ahora cada librería recibe 100 funciones distintas, y la prueba comprueba que se llama a todas. Medimos esta fila de nuevo por separado, mientras otros programas funcionaban en la máquina.
- Escribimos estas pruebas nosotros. Si alguna es injusta con una librería, [dínoslo](https://github.com/clamstew/jods/issues).

Ejecútalas tú, en unos 30 minutos. Necesitas Google Chrome, o pon en `CHROME` la ruta de un Chromium:

```bash
git clone https://github.com/clamstew/jods
cd jods
node bench/run.mjs 21
```

Para saber en qué es buena cada librería, mira la [Comparación](https://jods.run/es/comparison.md).

---
sidebar_position: 3
---

# Benchmarks

¿Qué tan rápido es jods junto a Preact, Lit, Valtio y Zustand?

- **En la página,** jods dibuja 1.000 filas en 36 ms, Preact en 37 ms y Lit en 36 ms. A mano tarda 34 ms. En los cambios pequeños, jods tarda como mucho 0,9 ms más que el más rápido de los demás. Cuando cambia una de cada diez filas tarda 1 ms más, y al añadir 1.000 filas, 2 ms más. Invertir el orden tarda 38 ms con jods, y 36 ms con Preact `memo`, Preact signals y Lit.
- **En el store,** medido el 2027-01-01 frente a jods 6.2.6, la 7.0 es más rápida al crear un store, en un batch, al copiar, con valores calculados y con 100 suscriptores. Crear un store y leer todo lo que contiene queda casi igual en las dos versiones, dentro del ruido de una ejecución a otra. Es más lenta en un cambio simple y en un cambio profundo en `bench/store.mjs`: de 3,06 millones a 2,49 millones, y de 1,38 millones a 1,23 millones. En una ejecución aparte de `pnpm bench:runtime`, un cambio superficial pasó de 1,31 millones a 1,44 millones, un cambio profundo de 727.000 a 770.000, y el abanico de 66.000 a 213.000. `store()` pasó de 150.000 a 148.000. Las columnas de Valtio, Zustand y Preact signals de la tabla del store siguen siendo la medición anterior.
- **Zustand y Preact signals** son aún más rápidos en los cambios simples. Hacen menos: no siguen lo que cambias dentro de un objeto.
- **En tamaño y memoria,** la tabla de abajo necesita 7.48 kB de código con jods. Preact y signals necesitan 8.56 kB. Preact solo necesita 5.84 kB y Lit 7.07 kB. Mientras está abierta, jods ocupa 0.7 MB y Lit 0.8 MB, la menor memoria de las librerías.

No verás la mayoría de estas diferencias. Una pantalla muestra una imagen nueva cada 16,7 ms. Cambiar, seleccionar, intercambiar o quitar una fila tarda menos de la mitad en todas las librerías.

## En la página {#page}

La misma tabla con 1.000 filas, en Chrome. Milisegundos desde el cambio hasta que el navegador ha colocado todo. **Menos es mejor.**

Medido el 2027-01-01 con `bench/run.mjs` en `claude/seven` en `e579cf771`, en Chrome 157.0.8103.78, en Linux x64 con 8 vCPU, Node 24.24.0. Esta ejecución usó 2 veces 7 rondas, no 15. Los números son las medianas.

|  | jods | Preact | Preact, filas con `memo` | Preact con signals | Lit | jods, un elemento por fila | A mano |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Dibujar 1.000 filas | 36 | 37 | 39 | 40 | 36 | 40 | 34 |
| Añadir 1.000 más | 53 | 52 | 51 | 54 | 56 | 65 | 49 |
| Cambiar el texto de una fila | 2.6 | 3.4 | 2.3 | 1.7 | 2.1 | 2.0 | 2.0 |
| Cambiar una de cada diez filas | 14 | 13 | 13 | 13 | 13 | 13 | 12 |
| Seleccionar una fila | 0.9 | 2.0 | 0.6 | 0.5 | 0.9 | 0.7 | 0.2 |
| Intercambiar las filas 2 y 999 | 3.2 | 4.0 | 3.1 | 3.6 | 3.7 | 3.0 | 2.7 |
| Invertir el orden | 38 | 37 | 36 | 36 | 36 | 39 | 38 |
| Quitar una fila | 3.2 | 3.8 | 2.9 | 3.1 | 4.1 | 3.5 | 2.6 |
| Memoria de JavaScript con 1.000 filas | 0.7 MB | 1.3 MB | 1.9 MB | 4.0 MB | 0.8 MB | 1.2 MB | 0.2 MB |
| Código que se carga, con gzip | 7.48 kB | 5.84 kB | 7.26 kB | 8.56 kB | 7.07 kB | 7.53 kB | 571 B |

"A mano" no usa ninguna librería, solo lo que tiene el navegador.

**Dónde otros son más rápidos:** cuando cambia una fila, jods vuelve a ejecutar el código de todas las filas y escribe solo lo que cambió. Preact sin más hace lo mismo. Con `memo` o signals, Preact ejecuta solo la fila que cambió, o incluso menos. Lit también recorre todas las filas, pero lo hace más rápido. jods también es más lento cuando cambia una de cada diez filas, cuando se añaden 1.000 filas y cuando se invierte el orden.

**Un elemento por fila** hace eso en jods. Cambiar una fila tarda 2.0 ms en lugar de 2.6 ms. Dibujar 1.000 filas tarda 40 ms en lugar de 36 ms, añadir 1.000 más tarda 65 ms en lugar de 53 ms, y ocupa más memoria.

## Tiempo de ejecución de Web Components {#web-components}

La misma lista en 9 librerías, medida con un runner de Web Components que aún no está en el repositorio. Milisegundos. **Menos es mejor.**

Medido el 2027-01-01 en `claude/seven` en `e579cf771`, en Chrome 157.0.8103.78 sin ventana, en Linux x64 con 8 vCPU, Node 24.24.0. 11 rondas intercaladas, 3 de calentamiento, mediana. Los valores son de la más tranquila de 2 ejecuciones. Lit `3.3.3`, FAST `3.1.4`, Stencil `4.45.8`, Lume Element `0.17.1`, Hybrids `9.2.3`, Atomico `2.2.0`, Web Component Base `6.2.1`.

El layout pone un suelo de unos 8.8 ms bajo cada librería cuando se actualizan 1.000 filas.

| Librería | Crear 1.000 | Actualizar 1.000 | Intercambiar | Vaciar | Actualizar una fila | Quitar una fila |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| jods (`jods/html`) | 16.7 | 9.9 | 2.5 | 1.6 | 2.1 | 2.1 |
| jods (`jods/h`) | 17.6 | 11.4 | 2.5 | 1.5 | 2.3 | 2.8 |
| Lit 3.3.3 | 17.3 | 9.4 | 2.1 | 2.5 | 1.6 | 1.9 |
| FAST 3.1.4 | 18.7 | 8.9 | 1.8 | 2.9 | 1.9 | 5.7 |
| Stencil 4.45.8 | 17.0 | 9.1 | 2.2 | 1.9 | 2.2 | 2.9 |
| Lume Element 0.17.1 | 18.9 | 9.5 | 1.5 | 1.7 | 1.4 | 5.9 |
| Hybrids 9.2.3 | 19.7 | 8.9 | 18.4 | 2.0 | 2.4 | 2.9 |
| Atomico 2.2.0 | 19.8 | 13.5 | 3.6 | 1.9 | 2.9 | 3.4 |
| Web Component Base 6.2.1 | 22.4 | 14.0 | 6.5 | 2.3 | 6.4 | 13.5 |

jods/html es el más rápido al crear filas, y jods es el más rápido al vaciar (jods/h 1.5 ms, jods/html 1.6 ms), queda cerca de los líderes al quitar una fila, y es unos 0.5 a 1 ms más lento en las actualizaciones completas y en los intercambios. Crear: jods/html es el más rápido con 16.7 ms, por delante de Stencil (17.0) y Lit (17.3). Vaciar: gana jods. jods/h tarda 1.5 ms y jods/html 1.6 ms, los más rápidos de los 9. Lume es el siguiente con 1.7, luego Stencil 1.9 y Lit 2.5.

Quitar una fila: jods/html tarda 2.1 ms, solo por detrás de Lit (1.9). Va por delante de Stencil y Hybrids (2.9), FAST (5.7) y Lume (5.9). Actualizar una fila: jods tarda 2.1 ms. Eso es más lento que Lume (1.4), Lit (1.6) y FAST (1.9), pero más rápido que Stencil (2.2) y Hybrids (2.4). Actualizar 1.000: jods tarda 9.9 ms, frente a FAST y Hybrids 8.9, Stencil 9.1, Lit 9.4 y Lume 9.5. Las diferencias caben en unos 1 ms, encima del suelo de layout de 8.8 ms. Intercambiar: jods tarda 2.5 ms, detrás de Lume (1.5), FAST (1.8), Lit (2.1) y Stencil (2.2). Hybrids tarda 18.4 ms. `jods/h` es más lento que `jods/html` al crear, al actualizar 1.000 filas, al actualizar una fila y al quitar una fila.

Esta ejecución no midió Firefox, WebKit, la velocidad del store ni el tamaño de estos paquetes. La tabla de la página de arriba es otra prueba.

## En el store {#store}

Solo el estado, sin página, en Node. Veces por segundo. **Más es mejor.**

Medido el 2027-01-01 con `bench/store.mjs` adaptado a la 7.0, en `claude/seven` en `ac1f113da` más `2a8b56923`, `27d2e7e01` y `e8d079af3`, frente a jods 6.2.6. Node 24.24.0, Linux x64. Los números son la mediana de operaciones por segundo en 7 rondas intercaladas.

|  | 6.2.6 | 7.0 |
| --- | ---: | ---: |
| Crear un store | 146.000 | 152.000 |
| Crear un store y leer todo lo que contiene | 5.468 | 5.636 |
| Cambiar un valor | 3,06 M | 2,49 M |
| Cambiar un valor a cuatro niveles | 1,38 M | 1,23 M |
| Cambiar un valor 1.000 veces en un batch | 5.600 | 7.400 |
| Cambiar un valor y copiar el store | 407.000 | 586.000 |
| Cambiar un valor y leer uno calculado | 1,45 M | 2,23 M |
| Cambiar un valor con 100 suscriptores | 81.000 | 237.000 |

La 7.0 es más rápida al crear un store, en un batch, al copiar, con valores calculados y con 100 suscriptores. Crear un store y leer todo lo que contiene queda casi igual en las dos versiones, dentro del ruido de una ejecución a otra. Es más lenta en un cambio simple y en un cambio profundo en esta microprueba. Una ejecución aparte de `pnpm bench:runtime`: un cambio superficial pasó de 1,31 M a 1,44 M, un cambio profundo de 727.000 a 770.000, el abanico de 66.000 a 213.000, y `store()` de 150.000 a 148.000. Así que los cambios de runtime están a la par o son más rápidos, y `store()` es un poco más lento.

La tabla de abajo conserva la comparación anterior con otras librerías. Solo se actualiza la columna de jods, y solo donde esta ejecución tiene un número de la 7.0. Los números de Valtio, Zustand y Preact signals siguen siendo la medición anterior, así que no leas un ganador en una fila que mezcla las dos.

|  | jods | Valtio | Zustand | Preact signals |
| --- | ---: | ---: | ---: | ---: |
| Crear un store | 152.000 | 2.700 | 340.000 | 370.000 |
| Crear un store y leer todo lo que contiene | 5.636 | 2.300 | 110.000 | 160.000 |
| Cambiar un valor | 2,49 M | 2,7 M | 5,9 M | 11 M |
| Cambiar un valor a cuatro niveles | 1,23 M | 1,6 M | 4,6 M | 4,7 M |
| Cambiar un valor 1.000 veces en un batch | 7.400 | 2.900 | 6.200 | 31.000 |
| Cambiar un valor y copiar el store | 586.000 | 200.000 | - | - |
| Cambiar un valor y leer uno calculado | 2,23 M | 520.000 | - | 26 M |
| Cambiar un valor con 100 suscriptores | 237.000 | 300.000 | 950.000 | 260.000 |

- **Valtio** es el pariente más cercano: en los dos cambias los valores directamente, también en niveles profundos.
- **Zustand y Preact signals** guardan aquí objetos simples. Reemplazas lo que cambió y copias cada nivel por el camino. Preact signals también puede usar un signal por valor, que sería aún más rápido.
- **Crear:** jods prepara los valores interiores en el primer uso del store, y Valtio los prepara todos de una vez. Crear un store y leer todo lo que contiene queda casi igual en la 6.2.6 y en la 7.0, dentro del ruido de una ejecución a otra. Los números de Valtio, Zustand y Preact signals en esa línea siguen siendo la medición anterior.
- **Copiar** es `json()` en jods y `snapshot()` en Valtio. Los otros dos no lo necesitan: su estado se reemplaza, nunca se cambia, así que ya es una copia.
- **Los valores calculados** de Valtio vienen de su paquete adicional `valtio-reactive`. Zustand no los tiene.
- **Los suscriptores** reciben el aviso al momento en todas las librerías. A Valtio tuvimos que pedírselo: normalmente avisa un instante después, una vez para todos los cambios. La prueba del batch usa esa forma normal. Zustand no tiene batch y avisa 1.000 veces.
- **Con 100 suscriptores,** la ejecución de la 7.0 da 237.000, frente a 81.000 de la 6.2.6 en la misma ejecución. Los números de las otras librerías en esa línea son la medición anterior. jods hace más en cada llamada: vuelve a anotar lo que lee cada suscriptor, para llamar después solo a los que afecta un cambio. Valtio y Zustand solo llaman a cada función, y Preact signals solo anota que se leyó el signal.

## jods con el tiempo {#versions}

Las filas de la página de abajo siguen siendo la medición anterior, no la tabla de página de la 7.0 de arriba. Las filas del store añaden la 6.2.6 y la 7.0 de la ejecución del store del 2027-01-01. Una fila sin número de esa ejecución lo dice.

| | 3.4 | 4.0 | 4.10 | 5.0 | 6.2.6 | 7.0 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Dibujar 1.000 filas (ms) | 57 | 41 | 43 | 33 | sin datos de esta ejecución | sin datos de esta ejecución |
| Añadir 1.000 más (ms) | 72 | 60 | 58 | 59 | sin datos de esta ejecución | sin datos de esta ejecución |
| Cambiar el texto de una fila (ms) | 7,3 | 5,7 | 5,3 | 3,9 | sin datos de esta ejecución | sin datos de esta ejecución |
| Seleccionar una fila (ms) | 3,6 | 2,8 | 3,2 | 1,3 | sin datos de esta ejecución | sin datos de esta ejecución |
| Intercambiar las filas 2 y 999 (ms) | 6,6 | 41 | 6,2 | 5,2 | sin datos de esta ejecución | sin datos de esta ejecución |
| Invertir el orden (ms) | 31 | 36 | 38 | 34 | sin datos de esta ejecución | sin datos de esta ejecución |
| Quitar una fila (ms) | 23 | 6,1 | 6,8 | 4,9 | sin datos de esta ejecución | sin datos de esta ejecución |
| Memoria de JavaScript con 1.000 filas | 2,2 MB | 2,3 MB | 2,3 MB | 0,8 MB | sin datos de esta ejecución | sin datos de esta ejecución |
| Crear un store (por segundo) | 220.000 | 170.000 | 270.000 | 230.000 | 146.000 | 152.000 |
| Crear un store y leer todo lo que contiene (por segundo) | 10.000 | 5.900 | 7.800 | 8.700 | 5.468 | 5.636 |
| Cambiar un valor (por segundo) | 1,2 M | 1,9 M | 2,0 M | 2,7 M | 3,06 M | 2,49 M |
| Cambiar un valor a cuatro niveles (por segundo) | 530.000 | 1,1 M | 1,1 M | 1,1 M | 1,38 M | 1,23 M |
| Cambiar un valor 1.000 veces en un batch (por segundo) | 4.300 | 6.200 | 6.800 | 5.200 | 5.600 | 7.400 |
| Cambiar un valor y copiar el store (por segundo) | 1,2 M | 860.000 | 930.000 | 740.000 | 407.000 | 586.000 |
| Cambiar un valor y leer uno calculado (por segundo) | 2,1 M | 1,4 M | 1,8 M | 1,9 M | 1,45 M | 2,23 M |
| Cambiar un valor con 100 suscriptores (por segundo) | 22.000 | 21.000 | 27.000 | 50.000 | 81.000 | 237.000 |

Los números del store de la 6.2.6 y de la 7.0 vienen de una ejecución del 2027-01-01. No son la misma medición que las columnas de la 3.4 a la 5.0.

**La versión 5 tiene un núcleo nuevo.** Comparada con la 4.10, selecciona una fila en menos de la mitad del tiempo, ocupa cerca de un tercio de la memoria de JavaScript y es casi el doble de rápida con 100 suscriptores. Dibujar 1.000 filas, cambiar una y quitar una tardó cerca de una cuarta parte menos, y los cambios simples son 1,4 veces más rápidos.

**Más lento que en la 4.10:** cambiar un valor y copiar el store, un 21 %, y 1.000 cambios en un batch, un 24 %. Medido por separado, cada uno en su propio proceso, fue más: copiar iba más o menos a la mitad de velocidad, y el batch era cerca de un tercio más lento. Crear un store tardó un 13 % más, lo que puede ser casualidad. Copiar era más rápido en la 3.4.

Toma estas diferencias como una tendencia, tanto las buenas como las malas. Las rondas de una misma versión difieren tanto que algunas se parecen a las de la otra versión. Solo al seleccionar una fila fue cada ronda de la versión 5 más rápida que cada una de la 4.10.

Intercambiar filas era lento en la 4.0, y la 4.3.1 lo arregló.

En la 3.4, intercambiar filas e invertir el orden solo cambiaba el texto dentro de las filas. Desde la 4.0 se mueven las filas mismas. Por eso, estas dos líneas no comparan el mismo trabajo.

## Tamaño {#size}

Lo que importas para crear un store de la forma habitual (2027-01-02), minificado y comprimido con [size-limit](https://github.com/ai/size-limit). En Redux Toolkit es `configureStore` con `createSlice`. `node scripts/sizes/write.mjs` mide de nuevo y actualiza esta tabla.

| Biblioteca | Versión | Importación | Gzip |
| --- | --- | --- | ---: |
| jods | 6.3.0 | `{ store }` | 2,52 kB |
| valtio | 2.3.2 | `{ proxy }` | 964 B |
| zustand | 5.1.0 | `{ createStore }` | 209 B |
| @preact/signals-core | 1.15.0 | `{ signal }` | 1,60 kB |
| @reduxjs/toolkit | 2.17.0 | `{ configureStore, createSlice }` | 8,98 kB |

**Conclusión:** jods es más grande que Zustand, Valtio y Preact Signals, y más pequeño que Redux Toolkit en su uso habitual. Solo `configureStore` son 2,44 kB, menos que jods. La mayor parte de `store` es el código que sigue objetos y arrays anidados, y avisa solo a quienes leen lo que cambió. Valtio también sigue objetos anidados, con mucho menos código.

[Tamaño del bundle](./bundle-size) muestra lo que añade cada función de jods.

## Cómo medimos {#method}

| | |
| --- | --- |
| Fecha | 2027-01-01 para las velocidades de página de la 7.0 y las velocidades del store de la 7.0. 2027-01-02 para los tamaños de código de la 7.0. 2026-12-25 para las velocidades anteriores del store |
| Versiones | jods `e579cf771` para las velocidades de página de la 7.0. jods 6.2.6, y `claude/seven` en `ac1f113da` más `2a8b56923`, `27d2e7e01` y `e8d079af3`, para las velocidades del store de la 7.0. jods `5.0.1`, `4.10.0`, `4.0.1` y `3.4.0` para las velocidades anteriores del store. La compilación 7.0 de esta rama para los tamaños de código. Preact `11.3.0`, `@preact/signals` `2.12.0`, Lit `3.3.3`, Valtio `2.3.2`, `valtio-reactive` `0.2.1`, Zustand `5.1.1`, `@preact/signals-core` `1.15.0` |
| Máquina | La ejecución de página de la 7.0: Linux x64 con 8 vCPU. La ejecución del store de la 7.0: Linux x64. La ejecución anterior del store: un servidor en la nube con 4 núcleos a 2,3 GHz |
| Software | La ejecución de página de la 7.0: Node 24.24.0, Chrome 157.0.8103.78. La ejecución del store de la 7.0: Node 24.24.0. La ejecución anterior del store: Node 22.24.0, Chrome 159 |

- Los números de página de la 7.0 son el valor central de 2 veces 7 rondas, no 15. Los números del store de la 7.0 son la mediana de 7 rondas intercaladas, de `bench/store.mjs` adaptado a la 7.0. Los números anteriores del store siguen siendo el valor central de 15 rondas, cada una en otro orden. Después de cada cambio en la página se comprueba que el resultado es correcto.
- Todo viene de npm, en la versión que la gente instala. Solo Valtio se queda en la 2.x: npm ya da una alfa de la versión 3, y `valtio-reactive` no funciona con ella.
- Los números varían de una ronda a otra: el valor más alto es a menudo casi el doble del más bajo. Considera iguales las diferencias de menos de un tercio. La máquina no siempre está igual de tranquila, así que no compares estos números con una versión anterior de esta página. Los valores más bajos y más altos están en [`results.json`](https://github.com/clamstew/jods/blob/main/bench/results.json).
- La memoria es lo que JavaScript retiene después de una limpieza, sin los elementos de la página. Esos ocupan unos 8 MB con todas las librerías.
- La fila con 100 suscriptores estuvo mal hasta el 25 de diciembre de 2026. Nuestra prueba añadía 100 veces la misma función, y jods 4 y Zustand guardan una función solo una vez, así que tenían mucho menos que hacer. Ahora cada librería recibe 100 funciones distintas.
- Escribimos estas pruebas nosotros. Si alguna es injusta con una librería, [dínoslo](https://github.com/clamstew/jods/issues).

Ejecútalas tú, en unos 20 minutos. Necesitas Google Chrome, o pon en `CHROME` la ruta de un Chromium:

```bash
git clone https://github.com/clamstew/jods
cd jods
node bench/run.mjs 15
```

Para saber en qué es buena cada librería, mira la [Comparación](./comparison).

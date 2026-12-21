---
sidebar_position: 3
---

# Benchmarks

Comparaciones reproducibles de rendimiento en ejecución y de tamaño de bundle de **jods** frente a **Valtio** (el par más cercano: proxies profundos mutables), con **Zustand** y **Preact signals** como puntos de referencia más ligeros.

Estas cifras son **medianas de 5 ejecuciones** de `pnpm bench:runtime` en la máquina descrita más abajo (más una pasada de `pnpm bench:size` / `pnpm size`), medidas en la cima de la pila de rendimiento #88→#90→#91→#89→#92. Las correcciones de revisión en #97/#99/#100 (incluida la corrección de notificación solo por computed en lotes) cambian el camino rápido de notificación solo global por corrección. Espera valores más bajos en shallow/fan-out/deep que en las puntas anteriores a esas correcciones; las ganancias de batch/`json()` se mantienen. Las tablas de abajo se actualizan cuando esta punta se vuelve a medir tras rebase sobre main actual. Vuelve a ejecutarlas antes de fiarte en otro host: las microbenchmarks varían.

Para una visión narrativa de competidores, consulta la página de [Comparación](./comparison).

## Cómo ejecutarlas

Desde la raíz del repositorio (requiere `pnpm install`; el tamaño de bundle también necesita `pnpm build`):

```bash
pnpm build   # necesario para el dist de jods en bench:size
pnpm bench   # rendimiento + tamaño de bundle
```

O por separado:

```bash
pnpm bench:runtime   # vitest bench (DEBUG=none / NODE_ENV=production)
pnpm bench:size      # esbuild minify + gzip
```

Hay un flujo opcional de GitHub Actions (`.github/workflows/bench.yml`) activado con `workflow_dispatch`. **No** forma parte de la CI obligatoria.

Las fuentes viven en [`bench/`](https://github.com/clamstew/jods/tree/main/bench) y quedan fuera del paquete npm publicado (`"files": ["dist"]`).

## Entorno (esta ejecución)

| | |
| --- | --- |
| Fecha | 2026-12-18 |
| SO | Ubuntu 24.04.5 LTS (linux 6.12.120+, x64) |
| CPU | Intel Xeon (4 vCPUs) |
| Memoria | ~15.6 GiB |
| Node | v22.24.0 |
| Herramientas | vitest `1.6.1` bench, esbuild `0.21.5`, zlib gzip nivel 9 |
| Versiones de bibliotecas | jods `1.1.6`, valtio `2.3.2`, `valtio-reactive` `0.2.0`, zustand `5.1.0`, `@preact/signals-core` `1.15.0` |
| Agregación | mediana de 5 ejecuciones de `pnpm bench:runtime` (hz) |
| Punta de la pila | `#92` señales anidadas perezosas + versiones por objeto (sobre `#89` / `#91` / `#90` / `#88`), incluidas las correcciones de revisión |

Las benches de ejecución importan jods desde el código fuente con `define` de producción (registro de depuración desactivado). El tamaño de bundle mide jods desde `dist/index.js` ya compilado.

## Advertencias (léelas antes de las tablas)

- **jods frente a Valtio** son el par más justo (proxies profundos mutables + subscribe). Zustand y Preact signals se incluyen como referencias, no como equivalentes intercambiables.
- **Zustand** guarda un objeto plano y actualiza de forma inmutable vía `setState`. Las escrituras profundas pagan el coste de hacer spread; no hay proxy profundo.
- **Preact signals** aquí usan un único `signal(object)` (no un árbol de señales anidadas). Las actualizaciones anidadas reemplazan porciones del objeto. `@preact/signals-core` también expone `batch()` / `computed()`.
- **Las benches de suscriptores** usan notificación **síncrona** cuando es posible (jods siempre; Valtio vía `subscribe(..., true)`). El subscribe **por defecto** de Valtio es asíncrono y coalesce, algo importante para la suite de lotes.
- **Lote (1.000 escrituras):** jods usa `batch(store, fn)` de `jods/batch` (una notificación). Valtio **no** tiene API `batch`; la bench aplica 1.000 mutaciones síncronas con el subscribe asíncrono por defecto (las notificaciones se coalecen después del bucle). Zustand ejecuta 1.000 llamadas a `setState` (sin API de lote). Preact usa `batch()`.
- **Instantáneas:** `json()` de jods y `snapshot()` de Valtio usan ambos compartición estructural / caché. Mutamos antes de cada muestra para que cada operación haga trabajo real. Zustand / Preact clonan con `structuredClone` después de una escritura, para que el trabajo sea comparable a producir un árbol plano (las lecturas crudas de `getState()` / `.value` serían referencias casi gratuitas).
- **Computed (igual a igual):** solo motores memoizados de primera clase: `computed` de jods, `computed` de Preact y `computed` de [`valtio-reactive`](https://github.com/valtiojs/valtio-reactive) (Valtio vanilla no trae computed memoizado integrado). Cada uno se mide **con y sin** un suscriptor raíz, para ver el coste de notificación aparte del coste de recálculo.
- **Derivación manual (techo de referencia):** una lectura de función plana de Valtio y un selector de Zustand se mantienen en una tabla aparte. **No** son motores computed memoizados: trátalos como techos, no como pares.
- **Fan-out:** con el camino de notificación actual, jods supera a Valtio en la fila de 100 suscriptores de esta suite; Zustand sigue liderando entre las bibliotecas de referencia.
- Las ops/seg: cuanto más altas, mejor. Trata las ratios como aproximadas (±RME en la salida cruda de vitest).

## Resultados de ejecución

Operaciones por segundo (hz) de `pnpm bench:runtime`: **mediana de 5 ejecuciones**. El valor más alto de cada fila va en negrita.

### Creación del store (objeto anidado mediano)

| Biblioteca | API | ops/seg (hz) |
| --- | --- | ---: |
| jods | `store(state)` | 155,896 |
| valtio | `proxy(state)` | 3,141 |
| zustand | `createStore(() => state)` | 315,754 |
| preact | `signal(state)` | **324,184** |

**Conclusión:** jods crea aquí un proxy anidado mediano unas **50×** más rápido que Valtio. Zustand / Preact ganan con facilidad: no recorren el árbol instalando proxies.

### Escritura superficial + notificación a suscriptores

| Biblioteca | API | ops/seg (hz) |
| --- | --- | ---: |
| jods | `store.count = n` + `subscribe` | 1,465,042 |
| valtio | `state.count = n` + `subscribe` síncrono | 2,029,762 |
| zustand | `setState({ count })` + `subscribe` | 4,939,485 |
| preact | reemplazar `{ ...value, count }` + `subscribe` | **7,093,004** |

**Conclusión:** **Valtio sigue liderando** entre las bibliotecas con proxy (unas **1.4×** jods aquí). jods supera 1M ops/s tras el trabajo de escritura superficial de #88, pero la notificación + el seguimiento de dependencias aún van detrás de Valtio.

### Escritura anidada profunda

| Biblioteca | API | ops/seg (hz) |
| --- | --- | ---: |
| jods | `store.profile.prefs.nested.meta.version = n` | 785,937 |
| valtio | mutación en la misma ruta + notificación síncrona | 1,223,419 |
| zustand | `setState` anidado inmutable | 3,967,251 |
| preact | reemplazo anidado inmutable | **4,943,812** |

**Conclusión:** **Valtio sigue siendo más rápido** que jods en escrituras profundas con proxy (unas **1.6×**). El caché de proxies hijos (#89) ayudó; las señales anidadas perezosas (#92) aún no cierran la brecha cuando hay un suscriptor de todo el store: la notificación sigue dominando. Las bibliotecas inmutables parecen más rápidas porque no mantienen proxies anidados.

### 1.000 escrituras en un lote

| Biblioteca | API | ops/seg (hz) |
| --- | --- | ---: |
| jods | `batch(store, () => { …1000 escrituras })` | **3,071** |
| valtio | 1000 escrituras, coalesce asíncrono (sin API de lote) | 3,008 |
| zustand | 1000 llamadas a `setState` (sin API de lote) | 8,794 |
| preact | `batch(() => { …1000 escrituras })` | 34,890 |

**Conclusión:** el `batch` de jods queda ahora **más o menos empatado** con el bucle de mutación coalescido de Valtio en esta máquina (después de #90). El `batch` de Preact sigue siendo el más rápido entre estas APIs. jods sigue garantizando una sola notificación síncrona; la de Valtio se aplaza.

### Instantánea / serialización JSON

| Biblioteca | API | ops/seg (hz) |
| --- | --- | ---: |
| jods | `json(store)` después de escribir | **775,431** |
| valtio | `snapshot(state)` después de escribir | 230,549 |
| zustand | `structuredClone(getState())` después de escribir | 26,496 |
| preact | `structuredClone(signal.peek())` después de escribir | 25,813 |

**Conclusión:** **jods gana** aquí (unas **3.4×** Valtio en esta máquina): raíces en caché más compartición estructural por igualdad de referencia, dentro del límite de CI `{ store }` ≤ 5 kB. Trata las instantáneas como de solo lectura.

### Motores computed (igual a igual)

Escritura + lectura computed memoizada. Compara solo motores que cachean y siguen dependencias.

| Biblioteca | API | Suscriptores | ops/seg (hz) |
| --- | --- | ---: | ---: |
| jods | lectura `computed` después de escribir | 1 | 785,199 |
| jods | lectura `computed` después de escribir | 0 | 951,897 |
| preact | lectura `computed` después de escribir | 1 | 6,883,839 |
| preact | lectura `computed` después de escribir | 0 | **9,631,709** |
| valtio-reactive | lectura `computed` después de escribir | 1 | 443,899 |
| valtio-reactive | lectura `computed` después de escribir | 0 | 422,163 |

**Conclusión:** frente a motores computed reales (no funciones manuales), jods va por delante de `valtio-reactive` (unas **2.3×** sin suscriptores aquí) después de #91, y sigue muy por detrás de Preact. Con **un suscriptor**, el coste de notificación aún importa, pero queda mucho más cerca del caso sin suscriptores que en compilaciones anteriores.

### Derivación manual (no es igual a igual; techo de referencia)

| Biblioteca | API | ops/seg (hz) |
| --- | --- | ---: |
| valtio | función manual después de escribir | 1,996,903 |
| zustand | selector después de `setState` | **6,770,385** |

**Conclusión:** estos **no** son motores computed memoizados. Quédate con ellos solo como techo / referencia de selector.

### Fan-out de suscriptores (100 suscriptores)

| Biblioteca | API | ops/seg (hz) |
| --- | --- | ---: |
| jods | escritura + 100 suscriptores | 1,148,325 |
| valtio | escritura + 100 suscriptores síncronos | 311,928 |
| zustand | `setState` + 100 suscriptores | **4,979,041** |
| preact | escritura + 100 suscriptores | 328,366 |

**Conclusión:** entre pares con proxy, **jods supera a Valtio** en fan-out. Zustand sigue liderando la fila entre las bibliotecas de referencia.

## Tamaño de bundle

Medido con el **mismo** método para cada biblioteca (`bench/bundle-size.mjs`):

1. Una entrada ESM mínima que importa solo el símbolo store/create.
2. `esbuild --bundle --minify --format=esm --platform=browser`.
3. `zlib.gzipSync(buffer, { level: 9 })`.

jods se empaqueta desde `dist/index.js`. Los competidores usan las entradas de su paquete vanilla / núcleo (`valtio/vanilla`, `zustand/vanilla`, `@preact/signals-core`).

| Biblioteca | Importación | Minificado | Gzip |
| --- | --- | ---: | ---: |
| jods | `{ store }` | 11.22 kB | 4.63 kB |
| valtio | `{ proxy }` | 2.05 kB | **1.01 kB** |
| zustand | `{ createStore }` | 340 B | **260 B** |
| @preact/signals-core | `{ signal }` | 4.55 kB | 1.64 kB |

`pnpm size` (size-limit) mide la misma importación jods `{ store }` frente al límite de CI de **5 kB** (subido en main vía #126). La tabla de arriba es el método entre bibliotecas de `bench:size`. Vuelve a ejecutar `pnpm size` / `pnpm bench:size` en esta punta para el recuento exacto de bytes después del rebase y las correcciones de revisión.

**Conclusión:** en el tamaño mínimo de importación del núcleo, **Valtio, Zustand y Preact signals siguen siendo más pequeños** que jods. El árbol `{ store }` de jods arrastra un runtime reactivo más grande (señales, suscripción, helpers de lote, `json` con compartición estructural, etc.) y se mantiene bajo el límite de CI de gzip ≤ 5 kB.

## Resumen destacado

| Área | Ganador (esta ejecución) | Nota honesta |
| --- | --- | --- |
| **Creación** de proxy anidado | **jods** sobre Valtio | Zustand/Preact más rápidos (sin setup de proxy profundo) |
| **Escrituras** superficiales / profundas | **Valtio** (frente a jods) | jods supera 1M en superficial; en profundo aún queda corto de Valtio |
| **Lote** de 1.000 escrituras | **jods ≈ Valtio** / Preact `batch` | #90 hizo a jods competitivo con el coalesce de Valtio |
| **Instantánea** | **jods** (~3.4× Valtio) | Caché + compartición estructural en rutas sucias; tratar como solo lectura |
| **Computed (igual a igual)** | Preact; jods > valtio-reactive | #91 cerró la mayor parte de la brecha antigua frente a valtio-reactive |
| **Fan-out** (100 suscriptores) | Zustand; **jods sobre Valtio** | Victoria de par con proxy para jods; Zustand sigue siendo el más rápido en conjunto |
| **Tamaño gzip del núcleo** | Zustand / Valtio | `{ store }` mínimo de jods más grande (≤ 5 kB CI) |

Las victorias medidas más claras de jods frente a Valtio en esta suite son **crear** un store proxy anidado mediano, **`json()` después de escribir**, **computed** (igual a igual frente a `valtio-reactive`) y el **fan-out de 100 suscriptores**. Prefiere estas benches como un mapa de compromisos (suscriptores con seguimiento de dependencias, semántica de lote, tamaño), no como una afirmación de que jods sea más rápido en todos los casos.

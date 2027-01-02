# Migración a 2.0

> Cambios incompatibles en las rutas de importación y nuevas funciones de jods 2.0

# Migración a jods 2.0

:::note

Esta página trata de una versión antigua. Para actualizar una aplicación hoy, consulta [Actualizar a la versión 7](https://jods.run/es/upgrading.md). Guardar y compartir están en `jods/live`: [Guardar y compartir](https://jods.run/es/guides/save-and-share.md).

:::

jods **2.0.0** es una versión incompatible respecto a **1.1.6**. Las APIs opcionales salieron de la entrada principal `jods` hacia importaciones por subruta, de modo que las apps típicas solo pagan por lo que usan. El comportamiento de `history`, `persist` y `sync` permanece igual. Solo cambiaron las rutas de importación.

## Cambios en las rutas de importación

| Antes (1.x) | Después (2.0) |
| --- | --- |
| `import { history } from "jods"` | `import { history } from "jods/history"` |
| `import { persist, getPersisted, clearPersisted, … } from "jods"` | `import { persist, getPersisted, clearPersisted, … } from "jods/persist"` |
| `import { createIndexedDBStorage, createAPIStorage, … } from "jods"` (o mediante persist) | `import { … } from "jods/persist/adapters"` |
| `import { sync, patch, … } from "jods"` | `import { sync, patch, … } from "jods/sync"` |

### Ejemplos

```ts
// Antes
import { store, history, persist, sync } from "jods";
import { createIndexedDBStorage } from "jods"; // o desde las reexportaciones de persist

// Después
import { store } from "jods";
import { history } from "jods/history";
import { persist } from "jods/persist";
import { createIndexedDBStorage } from "jods/persist/adapters";
import { sync } from "jods/sync";
```

Siguen en la entrada principal: `store`, `onUpdate`, `computed` / `isComputed`, `json`, `diff` y los tipos de núcleo relacionados. Los helpers de lote viven en `jods/batch`.

Las entradas de frameworks (`jods/react`, `jods/preact`, `jods/remix`) y `jods/zod` ya eran independientes y se mantienen así.

## Novedades en 2.0

### `jods/stream`

Streaming unidireccional de eventos (NDJSON / transportes personalizados). No forma parte de la entrada principal:

```ts
import { store } from "jods";
import { stream } from "jods/stream";
```

Consulta [Streaming](https://jods.run/es/streaming.md).

### Advertencias de serialización en desarrollo

En desarrollo, `store()` advierte (sin lanzar una excepción) cuando se asignan valores que no se pueden serializar a JSON: funciones (excepto `computed()`), `Map` / `Set` / `Date`, símbolos, `BigInt`, `undefined`, `NaN` / `Infinity` y referencias circulares. Las compilaciones de producción eliminan estas comprobaciones.

## Tamaño del bundle

Sacar las APIs opcionales de la entrada principal reduce aproximadamente a la mitad el bundle principal completo:

| Entrada | ~1.1.6 | 2.0 |
| --- | ---: | ---: |
| `jods` principal completo (gzip) | ~11.4 kB | ~5.7-5.8 kB |
| `jods/history` | (en la principal) | ~2.2 kB |
| `jods/persist` | (en la principal) | ~2.4 kB |
| `jods/persist/adapters` | (en la principal / entrada rota) | ~1.4 kB |
| `jods/sync` | (en la principal) | ~3.2 kB |
| `jods/stream` | (no en 1.1.6) | ~1.9 kB |

Si solo usas `store` / `computed` / `json`, obtienes la entrada principal más pequeña de forma automática tras actualizar. Corrige las importaciones de las APIs opcionales que uses.

# Migration vers 2.0

> Changements incompatibles des chemins d'import et nouvelles fonctionnalités de jods 2.0

# Migration vers jods 2.0

:::note

Cette page concerne une ancienne version. Pour mettre à jour une application aujourd'hui, voir [Passer à la version 7](https://jods.run/fr/upgrading.md). Enregistrer et partager sont dans `jods/live` : [Enregistrer et partager](https://jods.run/fr/guides/save-and-share.md).

:::

jods **2.0.0** est une version incompatible par rapport à **1.1.6**. Les API optionnelles sont sorties de l'entrée principale `jods` vers des imports par sous-chemin, afin que les apps typiques ne paient que ce qu'elles utilisent. Le comportement de `history`, `persist` et `sync` reste le même. Seuls les chemins d'import ont changé.

## Changements des chemins d'import

| Avant (1.x) | Après (2.0) |
| --- | --- |
| `import { history } from "jods"` | `import { history } from "jods/history"` |
| `import { persist, getPersisted, clearPersisted, … } from "jods"` | `import { persist, getPersisted, clearPersisted, … } from "jods/persist"` |
| `import { createIndexedDBStorage, createAPIStorage, … } from "jods"` (ou via persist) | `import { … } from "jods/persist/adapters"` |
| `import { sync, patch, … } from "jods"` | `import { sync, patch, … } from "jods/sync"` |

### Exemples

```ts
// Avant
import { store, history, persist, sync } from "jods";
import { createIndexedDBStorage } from "jods"; // ou depuis les réexports de persist

// Après
import { store } from "jods";
import { history } from "jods/history";
import { persist } from "jods/persist";
import { createIndexedDBStorage } from "jods/persist/adapters";
import { sync } from "jods/sync";
```

Restent sur l'entrée principale : `store`, `onUpdate`, `computed` / `isComputed`, `json`, `diff` et les types de cœur associés. Les helpers de lot vivent sur `jods/batch`.

Les entrées de frameworks (`jods/react`, `jods/preact`, `jods/remix`) et `jods/zod` étaient déjà séparées et le restent.

## Nouveautés de la 2.0

### `jods/stream`

Streaming d'événements unidirectionnel (NDJSON / transports personnalisés). Ne fait pas partie de l'entrée principale :

```ts
import { store } from "jods";
import { stream } from "jods/stream";
```

Voir [Streaming](https://jods.run/fr/streaming.md).

### Avertissements de sérialisation en développement

En développement, `store()` avertit (sans lever d'exception) lorsque des valeurs non sérialisables en JSON sont assignées : fonctions (sauf `computed()`), `Map` / `Set` / `Date`, symboles, `BigInt`, `undefined`, `NaN` / `Infinity` et références circulaires. Les builds de production retirent ces vérifications.

## Taille du bundle

Sortir les API optionnelles de l'entrée principale divise à peu près par deux le bundle principal complet :

| Entrée | ~1.1.6 | 2.0 |
| --- | ---: | ---: |
| `jods` principal complet (gzip) | ~11.4 kB | ~5.7-5.8 kB |
| `jods/history` | (dans la principale) | ~2.2 kB |
| `jods/persist` | (dans la principale) | ~2.4 kB |
| `jods/persist/adapters` | (dans la principale / entrée cassée) | ~1.4 kB |
| `jods/sync` | (dans la principale) | ~3.2 kB |
| `jods/stream` | (absent de 1.1.6) | ~1.9 kB |

Si vous n'utilisez que `store` / `computed` / `json`, vous obtenez automatiquement l'entrée principale plus petite après la mise à niveau. Corrigez les imports des API optionnelles que vous utilisez.

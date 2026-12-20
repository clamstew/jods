---
sidebar_position: 3
---

# Benchmarks

Comparaisons reproductibles de runtime et de taille de bundle de **jods** face à **Valtio** (le pair le plus proche : proxies profonds mutables), avec **Zustand** et **Preact signals** comme points de référence plus légers.

Ces chiffres sont des **médianes de 5 exécutions** de `pnpm bench:runtime` sur la machine décrite ci-dessous (plus une passe `pnpm bench:size` / `pnpm size`), mesurés au sommet de la pile de performance #88→#90→#91→#89→#92. Les correctifs de revue sur #97/#99/#100 (dont le correctif de notification computed-only en lot) échangent le chemin rapide de notification globale seule contre la correction. Attendez des valeurs plus basses en shallow/fan-out/deep que sur les pointes antérieures à ces correctifs ; les gains de batch/`json()` restent. Les tableaux ci-dessous sont actualisés quand cette pointe est remesurée après rebase sur main actuel. Relancez-les avant de vous y fier sur un autre hôte : les microbenchmarks varient.

Pour une vue narrative des concurrents, voir la page [Comparaison](./comparison).

## Comment les lancer

Depuis la racine du dépôt (nécessite `pnpm install` ; la taille de bundle nécessite aussi `pnpm build`) :

```bash
pnpm build   # nécessaire pour le dist de jods dans bench:size
pnpm bench   # runtime + taille de bundle
```

Ou séparément :

```bash
pnpm bench:runtime   # vitest bench (DEBUG=none / NODE_ENV=production)
pnpm bench:size      # esbuild minify + gzip
```

Il existe un workflow GitHub Actions optionnel (`.github/workflows/bench.yml`) déclenché par `workflow_dispatch`. Il **ne** fait **pas** partie de la CI obligatoire.

Les sources vivent dans [`bench/`](https://github.com/clamstew/jods/tree/main/bench) et sont exclues du paquet npm publié (`"files": ["dist"]`).

## Environnement (cette exécution)

| | |
| --- | --- |
| Date | 2026-12-18 |
| OS | Ubuntu 24.04.5 LTS (linux 6.12.120+, x64) |
| CPU | Intel Xeon (4 vCPUs) |
| Mémoire | ~15.6 GiB |
| Node | v22.24.0 |
| Outils | vitest `1.6.1` bench, esbuild `0.21.5`, zlib gzip niveau 9 |
| Versions des bibliothèques | jods `1.1.6`, valtio `2.3.2`, `valtio-reactive` `0.2.0`, zustand `5.1.0`, `@preact/signals-core` `1.15.0` |
| Agrégation | médiane de 5 exécutions `pnpm bench:runtime` (hz) |
| Pointe de la pile | `#92` signaux imbriqués paresseux + versions par objet (sur `#89` / `#91` / `#90` / `#88`), correctifs de revue inclus |

Les benches runtime importent jods depuis les sources avec le `define` de production (journalisation de débogage désactivée). La taille de bundle mesure jods depuis `dist/index.js` déjà compilé.

## Mises en garde (à lire avant les tableaux)

- **jods face à Valtio** forment le couple le plus juste (proxies profonds mutables + subscribe). Zustand et Preact signals sont inclus comme références, pas comme équivalents interchangeables.
- **Zustand** stocke un objet simple et met à jour de façon immuable via `setState`. Les écritures profondes paient le coût du spread ; il n'y a pas de proxy profond.
- **Preact signals** ici utilisent un seul `signal(object)` (pas un arbre de signaux imbriqués). Les mises à jour imbriquées remplacent des tranches d'objet. `@preact/signals-core` expose aussi `batch()` / `computed()`.
- **Les benches d'abonnés** utilisent une notification **synchrone** quand c'est possible (jods toujours ; Valtio via `subscribe(..., true)`). Le subscribe **par défaut** de Valtio est asynchrone et coalesce, ce qui compte pour la suite de lots.
- **Lot (1 000 écritures) :** jods utilise `batch(store, fn)` depuis `jods/batch` (une notification). Valtio n'a **pas** d'API `batch` ; la bench applique 1 000 mutations synchrones avec le subscribe asynchrone par défaut (les notifications coalescent après la boucle). Zustand lance 1 000 appels `setState` (pas d'API de lot). Preact utilise `batch()`.
- **Instantanés :** `json()` de jods et `snapshot()` de Valtio utilisent tous deux le partage structurel / le cache. Nous mutons avant chaque échantillon pour que chaque opération fasse un vrai travail. Zustand / Preact clonent avec `structuredClone` après une écriture, afin que le travail soit comparable à la production d'un arbre simple (les lectures brutes de `getState()` / `.value` seraient des lectures de référence quasi gratuites).
- **Computed (à égalité) :** uniquement les moteurs mémoïsés de premier rang : `computed` de jods, `computed` de Preact, et `computed` de [`valtio-reactive`](https://github.com/valtiojs/valtio-reactive) (Valtio vanilla n'a pas de computed mémoïsé intégré). Chacun est mesuré **avec et sans** un abonné racine, pour voir le coût de notification séparément du coût de recalcul.
- **Dérivation manuelle (plafond de référence) :** une lecture de fonction simple Valtio et un sélecteur Zustand sont gardés dans un tableau à part. Ce **ne** sont **pas** des moteurs computed mémoïsés : traitez-les comme des plafonds, pas comme des pairs.
- **Fan-out :** avec le chemin de notification actuel, jods bat Valtio sur la ligne des 100 abonnés dans cette suite ; Zustand mène encore parmi les bibliothèques de référence.
- Les ops/s : plus c'est haut, mieux c'est. Traitez les ratios comme approximatifs (±RME dans la sortie brute de vitest).

## Résultats runtime

Opérations par seconde (hz) de `pnpm bench:runtime` : **médiane de 5 exécutions**. La valeur la plus haute de chaque ligne est en gras.

### Création du store (objet imbriqué moyen)

| Bibliothèque | API | ops/s (hz) |
| --- | --- | ---: |
| jods | `store(state)` | 155,896 |
| valtio | `proxy(state)` | 3,141 |
| zustand | `createStore(() => state)` | 315,754 |
| preact | `signal(state)` | **324,184** |

**À retenir :** jods crée ici un proxy imbriqué moyen environ **50×** plus vite que Valtio. Zustand / Preact gagnent facilement : ils ne parcourent pas l'arbre pour installer des proxies.

### Écriture superficielle + notification d'abonné

| Bibliothèque | API | ops/s (hz) |
| --- | --- | ---: |
| jods | `store.count = n` + `subscribe` | 1,465,042 |
| valtio | `state.count = n` + `subscribe` synchrone | 2,029,762 |
| zustand | `setState({ count })` + `subscribe` | 4,939,485 |
| preact | remplacer `{ ...value, count }` + `subscribe` | **7,093,004** |

**À retenir :** **Valtio mène encore** parmi les bibliothèques à proxy (environ **1.4×** jods ici). jods dépasse 1M ops/s après le travail d'écriture superficielle de #88, mais la notification + le suivi des dépendances restent derrière Valtio.

### Écriture imbriquée profonde

| Bibliothèque | API | ops/s (hz) |
| --- | --- | ---: |
| jods | `store.profile.prefs.nested.meta.version = n` | 785,937 |
| valtio | mutation sur le même chemin + notification synchrone | 1,223,419 |
| zustand | `setState` imbriqué immuable | 3,967,251 |
| preact | remplacement imbriqué immuable | **4,943,812** |

**À retenir :** **Valtio reste plus rapide** que jods sur les écritures profondes par proxy (environ **1.6×**). Le cache des proxies enfants (#89) a aidé ; les signaux imbriqués paresseux (#92) ne ferment pas encore l'écart quand un abonné de tout le store est présent : la notification domine encore. Les bibliothèques immuables paraissent plus rapides parce qu'elles ne maintiennent pas de proxies imbriqués.

### 1 000 écritures dans un lot

| Bibliothèque | API | ops/s (hz) |
| --- | --- | ---: |
| jods | `batch(store, () => { …1000 écritures })` | **3,071** |
| valtio | 1000 écritures, coalesce asynchrone (pas d'API de lot) | 3,008 |
| zustand | 1000 appels `setState` (pas d'API de lot) | 8,794 |
| preact | `batch(() => { …1000 écritures })` | 34,890 |

**À retenir :** le `batch` de jods est désormais **à peu près à égalité** avec la boucle de mutation coalescée de Valtio sur cette machine (après #90). Le `batch` de Preact reste le plus rapide parmi ces API. jods garantit encore une seule notification synchrone ; celle de Valtio est reportée.

### Instantané / sérialisation JSON

| Bibliothèque | API | ops/s (hz) |
| --- | --- | ---: |
| jods | `json(store)` après écriture | **775,431** |
| valtio | `snapshot(state)` après écriture | 230,549 |
| zustand | `structuredClone(getState())` après écriture | 26,496 |
| preact | `structuredClone(signal.peek())` après écriture | 25,813 |

**À retenir :** **jods gagne** ici (environ **3.4×** Valtio sur cette machine) : racines en cache plus partage structurel par égalité de référence, sous la limite CI `{ store }` ≤ 5 kB. Traitez les instantanés comme en lecture seule.

### Moteurs computed (à égalité)

Écriture + lecture computed mémoïsée. Comparez uniquement les moteurs qui mettent en cache et suivent les dépendances.

| Bibliothèque | API | Abonnés | ops/s (hz) |
| --- | --- | ---: | ---: |
| jods | lecture `computed` après écriture | 1 | 785,199 |
| jods | lecture `computed` après écriture | 0 | 951,897 |
| preact | lecture `computed` après écriture | 1 | 6,883,839 |
| preact | lecture `computed` après écriture | 0 | **9,631,709** |
| valtio-reactive | lecture `computed` après écriture | 1 | 443,899 |
| valtio-reactive | lecture `computed` après écriture | 0 | 422,163 |

**À retenir :** face à de vrais moteurs computed (pas des fonctions manuelles), jods est devant `valtio-reactive` (environ **2.3×** sans abonnés ici) après #91, et reste loin derrière Preact. Avec **un abonné**, le surcoût de notification compte encore, mais il est beaucoup plus proche du cas sans abonné que dans les anciennes builds.

### Dérivation manuelle (pas à égalité ; plafond de référence)

| Bibliothèque | API | ops/s (hz) |
| --- | --- | ---: |
| valtio | fonction manuelle après écriture | 1,996,903 |
| zustand | sélecteur après `setState` | **6,770,385** |

**À retenir :** ce **ne** sont **pas** des moteurs computed mémoïsés. Gardez-les seulement comme plafond / référence de sélecteur.

### Fan-out d'abonnés (100 abonnés)

| Bibliothèque | API | ops/s (hz) |
| --- | --- | ---: |
| jods | écriture + 100 abonnés | 1,148,325 |
| valtio | écriture + 100 abonnés synchrones | 311,928 |
| zustand | `setState` + 100 abonnés | **4,979,041** |
| preact | écriture + 100 abonnés | 328,366 |

**À retenir :** parmi les pairs à proxy, **jods bat Valtio** sur le fan-out. Zustand mène encore la ligne parmi les bibliothèques de référence.

## Taille de bundle

Mesurée avec la **même** méthode pour chaque bibliothèque (`bench/bundle-size.mjs`) :

1. Une petite entrée ESM qui n'importe que le symbole store/create.
2. `esbuild --bundle --minify --format=esm --platform=browser`.
3. `zlib.gzipSync(buffer, { level: 9 })`.

jods est bundlé depuis `dist/index.js`. Les concurrents utilisent les entrées de leur paquet vanilla / cœur (`valtio/vanilla`, `zustand/vanilla`, `@preact/signals-core`).

| Bibliothèque | Import | Minifié | Gzip |
| --- | --- | ---: | ---: |
| jods | `{ store }` | 10.26 kB | 4.03 kB |
| valtio | `{ proxy }` | 2.05 kB | **1.01 kB** |
| zustand | `{ createStore }` | 340 B | **260 B** |
| @preact/signals-core | `{ signal }` | 4.55 kB | 1.64 kB |

`pnpm size` (size-limit) mesure le même import jods `{ store }` face à la limite CI de **5 kB** (relevée sur main via #126). Le tableau ci-dessus est la méthode inter-bibliothèques de `bench:size`. Relancez `pnpm size` / `pnpm bench:size` sur cette pointe pour le décompte exact d'octets après rebase et correctifs de revue.

**À retenir :** sur la taille minimale d'import du cœur, **Valtio, Zustand et Preact signals restent plus petits** que jods. L'arbre `{ store }` de jods tire un runtime réactif plus grand (signaux, abonnement, helpers de lot, `json` à partage structurel, etc.), et reste sous la limite CI gzip ≤ 5 kB.

## Résumé phare

| Domaine | Gagnant (cette exécution) | Note honnête |
| --- | --- | --- |
| **Création** de proxy imbriqué | **jods** sur Valtio | Zustand/Preact plus rapides (pas d'installation de proxy profond) |
| **Écritures** superficielles / profondes | **Valtio** (face à jods) | jods dépasse 1M en superficiel ; le profond reste en deçà de Valtio |
| **Lot** de 1 000 écritures | **jods ≈ Valtio** / Preact `batch` | #90 a rendu jods compétitif avec le coalesce de Valtio |
| **Instantané** | **jods** (~3.4× Valtio) | Cache + partage structurel sur les chemins sales ; à traiter en lecture seule |
| **Computed (à égalité)** | Preact ; jods > valtio-reactive | #91 a fermé l'essentiel de l'ancien écart face à valtio-reactive |
| **Fan-out** (100 abonnés) | Zustand ; **jods sur Valtio** | Victoire de pair à proxy pour jods ; Zustand reste le plus rapide au global |
| **Taille gzip du cœur** | Zustand / Valtio | `{ store }` minimal de jods plus grand (≤ 5 kB CI) |

Les victoires mesurées les plus nettes de jods face à Valtio dans cette suite sont la **création** d'un store proxy imbriqué moyen, **`json()` après écriture**, **computed** (à égalité face à `valtio-reactive`) et le **fan-out à 100 abonnés**. Préférez ces benches comme une carte des compromis (abonnés au suivi de dépendances, sémantique de lot, taille), plutôt que comme une affirmation que jods serait plus rapide partout.

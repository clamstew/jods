# Intégration de Zod avec jods

> jods fournit une intégration légère avec [Zod](https://github.com/colinhacks/zod), la bibliothèque de validation de schémas pensée d'abord pour TypeScript. Cela vous permet de valider les données de votre store avec des schémas puissants.

## Installation

Pour utiliser Zod avec jods, vous devez installer Zod comme dépendance :

```bash
npm install zod
# ou
yarn add zod
# ou
pnpm add zod
```

### Versions de Zod prises en charge

Ce paquet est développé et testé avec **Zod 4**. `jods` déclare une dépendance peer optionnelle de **`zod >= 3.0.0`**.

`j` / `jod` transmettent via l'export `z` de Zod. Préférez importer le `z` propre à Zod pour les API que jods ne réexporte pas.

Différences notables de Zod 4 qui concernent les schémas utilisés avec jods :

- Le `.deepPartial()` d'objet a été retiré ; utilisez `z.deepPartial(schema)` (Zod 4.6+) ou les alternatives recommandées par Zod.
- Certains helpers de chaîne sont préférés comme API de premier niveau (`z.email()`, `z.uuid()`, …). Les formes de méthode comme `z.string().email()` fonctionnent encore mais sont dépréciées dans Zod 4.
- Les API de personnalisation des erreurs ont été unifiées sous `error` (voir le [guide de migration vers Zod 4](https://zod.dev/v4/changelog)).
- Zod 4 fournit des points d'entrée doubles `.d.ts` / `.d.cts`. Avec TypeScript `moduleResolution: "bundler"`, `"node16"` ou `"nodenext"`, `import { z } from "zod"` se type-check proprement. La résolution classique `"node"` peut peiner avec les exports typés de Zod 4 ; préférez un `moduleResolution` moderne dans les apps, ou importez via `j`/`jod` de jods / le chemin runtime `getZ()`.

## Utilisation de base

Il existe deux façons d'utiliser Zod avec jods :

### 1. Import Zod standard

La façon la plus directe et **recommandée pour une fonctionnalité complète** consiste à importer le `z` de Zod directement :

```typescript
import { json, store } from "jods";
import { z } from "zod";

// Définissez votre schéma avec Zod
const TodoSchema = z.object({
  id: z.string(),
  title: z.string().min(3),
  completed: z.boolean().default(false),
});

// Créer un store
const todoStore = store({
  id: "1",
  title: "Learn jods",
  completed: false,
});

// Valider les données lorsque c'est nécessaire
function validateTodo() {
  const todoData = json(todoStore);
  return TodoSchema.parse(todoData);
}
```

### 2. Utiliser les alias j/jod (sous-ensemble sélectionné)

jods fournit les exports `j` et `jod`, qui sont des alias d'un **sous-ensemble sélectionné** de l'API `z` de Zod. C'est une fonctionnalité ludique qui rend le nom jods plus cohérent (j/jod est à jods ce que z est à zod). Ces alias donnent un accès pratique aux fonctionnalités Zod les plus courantes directement via jods.

```typescript
import { store } from "jods";
// Mis à jour : importer j/jod depuis jods/zod
import { j } from "jods/zod";
// OU
import { jod } from "jods/zod";
import { z } from "zod"; // Vous devez toujours installer et importer Zod !

// Définir le schéma avec j (accède à un sous-ensemble de l'API z de Zod)
const TodoSchema = j.object({
  id: j.string(),
  title: j.string().min(3), // .min() est un exemple de méthode exposée
  completed: j.boolean().default(false),
});

// OU en utilisant jod
const TodoSchemaJod = jod.object({
  id: jod.string(),
  title: jod.string().min(3),
  completed: jod.boolean().default(false),
});

// Le reste de votre code reste identique
const todoStore = store({
  id: "1",
  title: "Learn jods",
  completed: false,
});
```

**Important** :

- Les exports `j` et `jod` sont des proxies qui transmettent vers le `z` de Zod lorsque Zod est installé et que la méthode/propriété accédée fait partie de l'ensemble exposé.
- Vous **devez toujours installer Zod séparément** comme dépendance (`pnpm install zod`).
- **Pour les fonctionnalités Zod avancées ou moins courantes non exposées par `j`/`jod`, vous devez importer et utiliser `z` directement depuis Zod.**
- Si vous tentez d'accéder à une méthode ou propriété Zod via `j` ou `jod` qui ne fait pas partie de l'ensemble sélectionné, jods lèvera une erreur. Ce message d'erreur listera toutes les propriétés/méthodes disponibles via l'alias et vous orientera vers l'usage direct de Zod pour la fonctionnalité demandée.

Cette approche aide à garder l'enveloppe jods légère et ciblée, à réduire la maintenance et à encourager l'usage direct de Zod lorsque toute sa puissance est nécessaire.

## Avec l'intégration Remix

L'intégration Remix de jods fonctionne sans accroc avec les schémas Zod. Vous pouvez utiliser Zod directement ou les alias `j`/`jod` (en tenant compte de l'API sélectionnée) lorsque vous définissez des schémas pour `defineStore`.

```typescript
import { defineStore } from "jods/remix";
import { z } from "zod";
// Ou utilisez les alias (chemin d'import mis à jour)
import { j, jod } from "jods/zod";

// Définir le schéma avec Zod
const todoSchema = z.object({
  id: z.string(),
  title: z.string().min(3),
  completed: z.boolean().default(false),
});

// Créer un store avec validation de schéma
const todoStore = defineStore({
  name: "todos",
  schema: todoSchema, // Utiliser le schéma Zod pour la validation
  defaults: {
    id: "",
    title: "",
    completed: false,
  },
  handlers: {
    create: ({ form }) => {
      // Les données renvoyées seront validées contre le schéma
      return {
        id: crypto.randomUUID(),
        title: form.get("title"),
        completed: false,
      };
    },
  },
});
```

## Fonctionnement

Les exports `j` et `jod` de jods sont conçus pour offrir un accès pratique, bien que limité, à l'API de Zod :

1.  Ils cherchent Zod dans votre environnement.
2.  Si Zod est disponible et que vous accédez à une méthode ou propriété **exposée** (par exemple `j.string()`, `j.object()`, `j.optional()`), ils transmettent l'appel au `z` de Zod.
3.  Si Zod est disponible mais que vous tentez d'accéder à une méthode ou propriété **non exposée** via l'alias `j`/`jod`, une erreur est levée. Le message d'erreur listera les fonctionnalités disponibles et recommandera d'utiliser Zod directement.
4.  Si Zod **n'est pas disponible** :
    - Accéder à une méthode **exposée** produit un avertissement dans la console et un objet de repli chaînable (où les appels chaînés autorisés suivants utilisent aussi ce comportement de repli).
    - Tenter d'accéder à une méthode ou propriété **non exposée** lève une erreur immédiatement.

Cette implémentation garantit que :

- Vous obtenez un accès facile aux fonctionnalités Zod courantes via `j`/`jod`.
- Vous recevez des messages d'erreur clairs si Zod manque ou si vous tentez d'utiliser une fonctionnalité non exposée via l'alias.
- Vous êtes orienté vers l'usage direct de Zod (`import { z } from 'zod';`) pour toute la gamme des capacités de Zod et pour toute fonctionnalité qui ne fait pas partie de l'API sélectionnée `j`/`jod`.

## Inférence de types

La puissante inférence de types de Zod fonctionne aussi avec les alias `j` et `jod`, à condition d'utiliser des méthodes et propriétés exposées. Comme `j` et `jod` proxient de vrais objets Zod (lorsque Zod est présent), et exposent de façon critique la propriété `_def`, l'inférence de types avec `z.infer` devrait fonctionner comme prévu pour les schémas construits avec `j` ou `jod`.

```typescript
import { j } from "jods/zod";

const UserSchema = j.object({
  id: j.string(),
  name: j.string(),
  email: j.string().email(),
  role: j.enum(["user", "admin"]),
});

// Inférer le type à partir du schéma
type User = z.infer<typeof UserSchema>;
// Équivalent à :
// type User = {
//   id: string;
//   name: string;
//   email: string;
//   role: 'user' | 'admin';
// };
```

## Notes importantes

- `j` et `jod` donnent accès à un **sous-ensemble sélectionné** de l'API `z` de Zod.
- **Pour la fonctionnalité complète de Zod, utilisez toujours l'export principal `z` de Zod directement.**
- Vous devez installer Zod comme dépendance : `npm install zod`.
- Si Zod n'est pas installé, `j`/`jod` émettront des avertissements pour les méthodes autorisées et renverront des objets de repli ; des erreurs seront levées pour les méthodes non autorisées.
- Si Zod est installé, tenter d'utiliser une fonctionnalité Zod non exposée via `j`/`jod` produira une erreur vous orientant vers `z` directement. Le message d'erreur listera l'API exposée.
- Cette fonctionnalité est surtout un hommage ludique à la convention de nommage de Zod, et fournit une enveloppe pratique mais volontairement limitée.

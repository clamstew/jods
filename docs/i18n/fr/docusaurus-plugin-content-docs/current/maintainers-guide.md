---
sidebar_position: 6
---

# Guide du mainteneur

Ce guide recense tous les endroits à mettre à jour lors de l'ajout d'une nouvelle fonctionnalité à jods.

## Liste de contrôle pour ajouter de nouvelles fonctionnalités

Quand vous ajoutez une nouvelle fonctionnalité à jods, veillez à mettre à jour tous ces composants :

### 1. Implémentation cœur

- [ ] Ajouter l'implémentation de la fonctionnalité dans `src/`
- [ ] Exporter la fonctionnalité dans `src/index.ts`
- [ ] Ajouter les définitions de types de la fonctionnalité

### 2. Tests

- [ ] Ajouter des tests unitaires dans `src/__tests__/`
- [ ] Mettre à jour les tests existants si la fonctionnalité change le comportement actuel

### 3. Documentation

- [ ] Mettre à jour README.md :

  - Ajouter la fonctionnalité à la section « Features »
  - Ajouter la fonctionnalité à la section « API »
  - Ajouter un exemple si c'est pertinent
  - Mettre à jour la section Roadmap si la fonctionnalité y figurait

- [ ] Mettre à jour ou créer des pages de documentation :
  - Ajouter une page de documentation dédiée pour les fonctionnalités importantes
  - Mettre à jour la page de référence de l'API
  - Ajouter des exemples montrant la fonctionnalité en action

### 4. Exemples

- [ ] Ajouter un fichier d'exemple dans le répertoire `examples/`
- [ ] S'assurer que l'exemple est bien commenté et montre les bonnes pratiques

### 5. Intégration de frameworks

Si la fonctionnalité interagit avec des frameworks :

- [ ] Mettre à jour l'intégration React dans `src/frameworks/react/`
- [ ] Mettre à jour l'intégration Preact dans `src/frameworks/preact/`
- [ ] Ajouter des exemples montrant l'intégration de frameworks

## Pièges courants

- Quand vous ajoutez un nouvel export, assurez-vous qu'il est inclus à la fois dans les builds ESM et CJS
- N'oubliez pas de mettre à jour les types et interfaces TypeScript
- Gardez la taille du bundle minimale ; évaluez si la fonctionnalité doit vivre dans le cœur ou dans un module séparé

## Mises à jour du site de documentation

Après des changements locaux dans la documentation :

1. Lancez le serveur de développement pour tester en local :

   ```bash
   pnpm run docs:dev
   ```

2. Les builds de production (`pnpm run docs:build`) régénèrent `llms.txt` et `llms-full.txt` via `docusaurus-plugin-llms`, y compris une carte compacte d'imports de l'API publique à partir des exports du paquet. Pas d'édition manuelle de ces fichiers.

3. La GitHub Action déploiera automatiquement la documentation mise à jour quand les changements sont poussés sur la branche main.

## Montée de version / Releases

Les releases sont automatisées avec Changesets. **Ne** modifiez **pas** à la main la version de `package.json` et ne publiez pas en local pour une release normale.

1. Sur chaque PR visible pour les utilisateurs, ajoutez un changeset : `pnpm changeset` (patch / minor / major).
2. Après le merge vers `main`, le workflow **Release** ouvre ou met à jour une PR **Version Packages** (changelog + montée de version).
3. Fusionnez la PR Version Packages. La CI lance lint, tests, `pnpm build` de production (avec `vite.strip-debug.js`) et `pnpm size`, puis `changeset publish` vers npm et crée une GitHub Release/tag.
4. Suivez ensuite la liste [After a release](https://github.com/clamstew/jods/blob/main/AGENTS.md#after-a-release) de `AGENTS.md` : les applications d'exemple, les vérifications formelles, les benchmarks et la documentation.

**Configuration unique (npm + GitHub) :**

- Préférez [npm trusted publishing](https://docs.npmjs.com/trusted-publishers) : sur npmjs.com → paquet `jods` → Access → Trusted Publisher → GitHub Actions, avec le dépôt `clamstew/jods` et le nom de workflow `release.yml`.
- Ou ajoutez un `NPM_TOKEN` d'automatisation classique comme secret du dépôt (repli).
- GitHub → Settings → Actions → General → Workflow permissions : autorisez la lecture et l'écriture (pour que l'action puisse ouvrir la PR Version Packages et créer des releases).

# Règle d'implémentation de fonctionnalités jods

Vous aidez à ajouter une nouvelle fonctionnalité à jods (JSON Dynamics System), une bibliothèque d'état réactive minimale. Quand vous implémentez une nouvelle fonctionnalité :

## Mises à jour requises

1. Ajouter l'implémentation cœur dans le répertoire src/
2. Exporter la fonctionnalité depuis src/index.ts
3. Ajouter les types et interfaces TypeScript
4. Ajouter des tests dans src/**tests**/
5. Mettre à jour README.md :
   - Section Features
   - Section API
   - Exemples (si applicable)
   - Mettre à jour la roadmap
6. Ajouter de la documentation :
   - Créer une page markdown dédiée pour les fonctionnalités importantes
   - Mettre à jour la référence de l'API
7. Ajouter des exemples dans le répertoire examples/
8. Pour l'intégration de frameworks :
   - Mettre à jour src/frameworks/ (si applicable)

## Directives de style

- Gardez la fonctionnalité cœur petite et ciblée
- Conservez zéro dépendance
- Suivez les motifs existants de réactivité
- Assurez-vous que les types sont complets
- Les exemples doivent être bien commentés
- Les tests doivent couvrir les cas limites

Suivez la maintainers-guide.md existante pour tous les détails.

---
sidebar_position: 6
---

# Guide du mainteneur

Comment travailler sur jods. Trois fichiers du dépôt disent tout, cette page ne fait donc que les indiquer :

- [CONTRIBUTING.md](https://github.com/clamstew/jods/blob/main/CONTRIBUTING.md) : comment proposer, tester et relire un changement
- [AGENTS.md](https://github.com/clamstew/jods/blob/main/AGENTS.md) : les dossiers, les commandes, et les listes à suivre pour une nouvelle fonctionnalité et [après une version](https://github.com/clamstew/jods/blob/main/AGENTS.md#after-a-release)
- [CONSTITUTION.md](https://github.com/clamstew/jods/blob/main/CONSTITUTION.md) : à quoi sert jods, et ce qui passe en premier

## Versions

Personne ne change la version à la main. [Changesets](https://github.com/changesets/changesets) s'en charge :

1. Un pull request qui change le paquet ajoute un changeset avec `pnpm changeset`.
2. Après le merge, le workflow **Release** ouvre un pull request **Version Packages**.
3. Quand le mainteneur le fusionne, la CI teste, compile et publie sur npm.

npm fait confiance au fichier `release.yml` du workflow grâce au [trusted publishing](https://docs.npmjs.com/trusted-publishers), et le secret `NPM_TOKEN` sert de solution de repli. Dans les réglages GitHub, les workflows ont besoin des droits de lecture et d'écriture.

## Site de la documentation

```bash
pnpm docs:dev   # regardez-le pendant que vous écrivez
pnpm docs:build # la même vérification que dans la CI
```

La compilation écrit aussi `llms.txt` et `llms-full.txt`. Un merge dans `main` met le site en ligne.

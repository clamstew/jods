---
sidebar_position: 6
---

# Maintainer's Guide

How to work on jods itself. Three files in the repository say it all, so this page only points to them:

- [CONTRIBUTING.md](https://github.com/clamstew/jods/blob/main/CONTRIBUTING.md): how to propose, test and review a change
- [AGENTS.md](https://github.com/clamstew/jods/blob/main/AGENTS.md): the folders, the commands, and the checklists for a new feature and [after a release](https://github.com/clamstew/jods/blob/main/AGENTS.md#after-a-release)
- [CONSTITUTION.md](https://github.com/clamstew/jods/blob/main/CONSTITUTION.md): what jods is for, and what comes first

## Releases

Nobody changes the version by hand. [Changesets](https://github.com/changesets/changesets) does it:

1. A pull request that changes the package adds a changeset with `pnpm changeset`.
2. After the merge, the **Release** workflow opens a **Version Packages** pull request.
3. When the maintainer merges that one, CI tests, builds and publishes to npm.

npm trusts the workflow file `release.yml` through [trusted publishing](https://docs.npmjs.com/trusted-publishers), and falls back to the secret `NPM_TOKEN`. In the GitHub settings, workflows need read and write access.

## Docs site

```bash
pnpm docs:dev   # look at it while you write
pnpm docs:build # the same check as in CI
```

The build also writes `llms.txt` and `llms-full.txt`. A merge to `main` puts the site online.

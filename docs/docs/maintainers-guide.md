---
sidebar_position: 6
---

# Maintainer's Guide

This guide outlines all the places that need to be updated when adding a new feature to jods.

## Checklist for Adding New Features

When adding a new feature to jods, make sure to update all of these components:

### 1. Core Implementation

- [ ] Add the feature implementation in `src/`
- [ ] Export the feature in `src/index.ts`
- [ ] Add type definitions for the feature

### 2. Testing

- [ ] Add unit tests in `src/__tests__/`
- [ ] Update existing tests if the feature changes current behavior

### 3. Documentation

- [ ] Update the README.md:

  - Add the feature to the "Features" section
  - Add the feature to the "API" section
  - Add an example if appropriate
  - Update the Roadmap section if the feature was listed there

- [ ] Update or create documentation pages:
  - Add a dedicated documentation page for significant features
  - Update the API reference page
  - Add examples showing the feature in action

### 4. Examples

- [ ] Add an example file in the `examples/` directory
- [ ] Ensure the example is well-commented and shows best practices

### 5. Framework Integration

If the feature interacts with frameworks:

- [ ] Update React integration in `src/frameworks/react/`
- [ ] Update Preact integration in `src/frameworks/preact/`
- [ ] Add examples showing framework integration

## Common Gotchas

- When adding a new export, make sure it's included in both ESM and CJS builds
- Don't forget to update TypeScript types and interfaces
- Keep the bundle size minimal - consider whether the feature should be in the core or a separate module

## Documentation Site Updates

After making local changes to the documentation:

1. Run the development server to test locally:

   ```bash
   pnpm run docs:dev
   ```

2. Production builds (`pnpm run docs:build`) regenerate `llms.txt` and `llms-full.txt` via `docusaurus-plugin-llms`, including a compact public-API import map from package exports. No hand-editing of those files.

3. The GitHub Action will automatically deploy the updated docs when changes are pushed to the main branch.

## Version Bumping / Releases

Releases are automated with Changesets - do **not** hand-edit `package.json` version or publish locally for normal releases.

1. On each user-facing PR, add a changeset: `pnpm changeset` (patch / minor / major).
2. After merge to `main`, the **Release** workflow opens or updates a **Version Packages** PR (changelog + version bump).
3. Merge the Version Packages PR. CI runs lint, tests, production `pnpm build` (with `vite.strip-debug.js`), and `pnpm size`, then `changeset publish` to npm and creates a GitHub Release/tag.

4. Then go through [After a release](https://github.com/clamstew/jods/blob/main/AGENTS.md#after-a-release) in `AGENTS.md`: the sample apps, the formal checks, the benchmarks and the docs.

**One-time setup (npm + GitHub):**

- Prefer [npm trusted publishing](https://docs.npmjs.com/trusted-publishers): on npmjs.com → package `jods` → Access → Trusted Publisher → GitHub Actions, with repository `clamstew/jods` and workflow filename `release.yml`.
- Or add a classic automation `NPM_TOKEN` as a repository secret (fallback).
- GitHub → Settings → Actions → General → Workflow permissions: allow read and write (so the action can open the Version Packages PR and create releases).

# jods Feature Implementation Rule

You're helping add a new feature to jods (JSON Dynamics System), a minimal reactive state library. When implementing a new feature:

## Required Updates

1. Add core implementation in src/ directory
2. Export the feature from src/index.ts
3. Add TypeScript types & interfaces
4. Add tests in src/**tests**/
5. Update README.md:
   - Features section
   - API section
   - Examples (if applicable)
   - Update roadmap
6. Add documentation:
   - Create dedicated markdown page for significant features
   - Update API reference
7. Add examples in examples/ directory
8. For framework integration:
   - Update src/frameworks/ (if applicable)

## Style Guidelines

- Keep core functionality small and focused
- Maintain zero dependencies
- Follow existing patterns for reactivity
- Make sure types are comprehensive
- Examples should be well-commented
- Tests should cover edge cases

Follow the existing maintainers-guide.md for complete details.

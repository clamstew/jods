# 🤝 Contributing to jods

Thank you for your interest in contributing to jods! This document provides guidelines and instructions for contributing.

## 📜 Code of Conduct

By participating in this project, you agree to maintain a respectful and inclusive environment for everyone.

## 🌟 How to Contribute

We love your input! We want to make contributing to jods as easy and transparent as possible, whether it's:

- [Reporting a bug](https://github.com/clamstew/jods/issues/new?assignees=&labels=bug&projects=&template=bug_report.md&title=%5BBUG%5D+) 🐛
- [Discussing the current state of the code](https://github.com/clamstew/jods/issues/new?assignees=&labels=discussion&projects=&template=code_discussion.md&title=%5BDISCUSSION%5D+) 💬
- [Submitting a fix](https://github.com/clamstew/jods/issues/new?assignees=&labels=fix&projects=&template=submit_fix.md&title=%5BFIX%5D+) 🛠️
- [Proposing new features](https://github.com/clamstew/jods/issues/new?assignees=&labels=enhancement&projects=&template=feature_request.md&title=%5BFEATURE%5D+) ✨
- Becoming a maintainer 👨‍💻

We use GitHub to host code, to track issues and feature requests, as well as accept pull requests.

### 🐛 Reporting Bugs

If you find a bug 🐛, please create an issue with:

1. 📝 A clear title and description
2. 🔄 Steps to reproduce the bug
3. ✨ Expected behavior
4. ❌ Actual behavior
5. 🖥️ Any relevant information about your environment

### 💡 Suggesting Enhancements

We welcome suggestions for enhancements ✨. Please create an issue with:

1. 📝 A clear title and description
2. 📋 As much detail as possible about the proposed enhancement
3. 💭 Any relevant examples or use cases

### 🔄 Pull Requests

Clay merges pull requests. Do not merge, approve, or change repository settings unless Clay asks.

1. 🍴 Fork the repository (or branch from `main` if you have write access)
2. 🌿 Create a new branch for your feature or bugfix
3. ✏️ Make your changes — **one PR per concern**, linked to its issue (`Closes #N` or `Part of #N`)
4. 🧪 Add or update tests as needed
   - Write unit tests for new functionality and for every new scenario a bug fix covers
   - Update existing tests if modifying behavior
   - Tests should check behavior (and built `dist` when relevant), not source or bundle text
   - Run `pnpm test` (and `pnpm test:slow` when CI may have skipped slow tests) to verify
5. 📝 **Add a changeset** when you change published package behavior or APIs:
   ```bash
   pnpm changeset
   ```
   Choose patch / minor / major and summarize the user-facing change. Docs-only, CI-only, or internal chore PRs can skip this. CI posts a non-blocking reminder comment when a changeset looks missing.
6. 📚 Update documentation
   - Add/update relevant docs in the Docusaurus site under `/docs`
   - Include code examples and explanations
   - Run `pnpm docs:dev` to preview changes locally
   - Docs must not describe behavior that only exists in an unmerged PR unless this PR is stacked on that PR (or the body states the merge order)
7. 🚀 Submit a pull request using the template

#### Stacking related PRs

Related PRs form a **linear stack**:

- Each PR’s GitHub base is the branch of the PR below it
- The PR body says `Stacked on #<parent>` and lists the merge order (bottom → top)
- Do not open duplicate fixes on two bases; land once on `main` and rebase other stacks, unless there is a recorded reason to port
- **Follow-ups to a merged PR** go in a **new PR from current `main`**. Do not push to a merged PR or its branch
- After a stack parent merges, retarget children to `main` (or the next unmerged parent) and re-run checks

#### Required checks before review

For the **current head SHA**:

1. `pnpm lint`, `pnpm type-check`, `pnpm build`, `pnpm check:debug-stripped`
2. Full test suite, including slow memory-leak tests (`pnpm test:slow`) when the size step caused CI to skip them
3. `pnpm size` — record `{ store }` gzip size and the change from the PR’s base; do not raise a configured size limit to make a check pass
4. Changeset when required (see above)
5. Docs build (`pnpm docs:build`) for docs-only or docs-touching PRs; browser check when homepage or rendering behavior changes

Sample-app verification for library behavior changes belongs in [jods-full-stack-apps](https://github.com/clamstew/jods-full-stack-apps) (type-check, build, browser behavior against the jods version those apps pin).

#### 📋 Pull Request Guidelines

- 🎯 Keep your changes focused and related to a single issue
- 📐 Follow the existing code style
- ✅ Include tests if applicable
- 📝 Include a changeset for publishable changes (see above)
- 📚 Update documentation as needed
- 💬 Provide a clear description of the changes, stacking, and check results in your PR

#### Review

1. Reviews name the **head SHA** they covered
2. Separate **blocking** findings from **follow-ups**
3. After new commits, earlier reviews apply only to the old SHA. Fix-only commits need a re-check of those fixes; broader behavior changes need a full review again

**Blocking** (fix before merge):

- Behavior bug or regression (including a repro from review)
- Failing lint, type-check, build, or tests
- `{ store }` gzip over the project size boundary (see `.size-limit.json` / maintainer guidance)
- Missing regression tests for the bug the PR fixes or a new scenario it introduces
- Missing changeset when required
- Docs that are wrong for the behavior that will be on `main` after the proposed merge order
- Merge conflicts with the PR’s base, or with a PR earlier in the proposed merge order

**Follow-up** (may merge; track in an issue or later PR):

- Changelog / JSDoc / docs wording that is not wrong
- Extra tests for cases the PR does not change
- Style, naming, and optional polish
- Size growth under the blocking boundary — flag the numbers

A finding with a reproduction that shows wrong behavior is blocking even if another reviewer called it minor.

### 📦 Releases (maintainers)

Releases are automated with [Changesets](https://github.com/changesets/changesets):

1. Merge PRs that include files under `.changeset/`.
2. The **Release** workflow (`.github/workflows/release.yml`) opens or updates a **Version Packages** PR.
3. Merging that PR runs the production build (`NODE_ENV=production` + `vite.strip-debug.js`), then `changeset publish --provenance` to npm, and creates a GitHub Release/tag.

Publishing uses **npm trusted publishing (OIDC)** when configured on npmjs.com for this repo’s `release.yml`. Optionally set an `NPM_TOKEN` repository secret as a fallback. See the setup checklist in the PR that introduced Changesets (or ask the maintainer).

## 🚀 Development Setup

```bash
# Clone the repository
git clone https://github.com/yourusername/jods.git
cd jods

# Install dependencies
pnpm install

# Run tests
pnpm test
```

## 📄 License

By contributing to jods, you agree that your contributions will be licensed under the project's [MIT License](/LICENSE).

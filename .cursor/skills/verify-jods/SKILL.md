---
name: verify-jods
description: "Verify built jods dist/ bundles in real Chromium via Playwright. Use for browser regressions of element, html/h/list, sync, persist/local, and html/hydrate."
disable-model-invocation: true
---

# Verify jods (real Chromium)

Drive the **built** `dist/*.js` bundles in headless Chromium. Do not treat jsdom/Vitest alone as proof for Custom Elements upgrade order, Shadow DOM, BroadcastChannel multitab, localStorage coexistence, focus/caret, or SSR hydrate.

## Preconditions

1. Working tree at the commit under test.
2. Built bundles: `pnpm build` (must refresh `dist/` before any browser run).
3. Chromium for Playwright once per machine: `pnpm exec playwright install chromium` (CI uses `--with-deps`).
4. Read the matching file under [`references/features/`](references/features/) before claiming coverage.

## Commands

```bash
# Full suite (starts a local static server, Chromium only)
pnpm build && pnpm test:browser

# One spec
pnpm exec playwright test --config playwright.browser.config.ts tests/browser/element-lifecycle.spec.ts

# Keep the HTML report when debugging
pnpm exec playwright test --config playwright.browser.config.ts --reporter=list,html
```

`playwright.browser.config.ts` starts `tests/browser/serve.mjs`, which serves the repo root with `application/javascript` for `.js` so ESM `import` from `/dist/*.js` works. Teardown is Playwright's `webServer` stop (no orphan ports when the run ends).

## Workflow

1. **Build** with `pnpm build`. Confirm the entries you need exist under `dist/` (`element.js`, `html.js`, `html-hydrate.js`, `h.js`, `list.js`, `sync.js`, `persist-local.js`, `context.js`, `index.js`, plus shared chunks like `engine.js`).
2. **Pick scope.** Targeted change: run the matching `tests/browser/*.spec.ts`. Broad regression: walk [`references/features/README.md`](references/features/README.md) top to bottom, then `pnpm test:browser`.
3. **Inspect failures.** Read the Playwright list output, screenshot/trace on retry, and the page console. Any `pageerror` or `console.error` fails the test. Re-run the single failing file. Do not "fix" by swapping to jsdom.
4. **Tear down.** Let Playwright exit so `webServer` stops. Remove leftover `test-results/` / `playwright-report/` if you generated them locally (gitignored).

## Import map (exact public paths)

Browser fixtures map package exports to built files (see `package.json` `exports`):

| Import | Built file |
| --- | --- |
| `jods` | `/dist/index.js` |
| `jods/element` | `/dist/element.js` |
| `jods/html` | `/dist/html.js` |
| `jods/html/hydrate` | `/dist/html-hydrate.js` |
| `jods/h` | `/dist/h.js` |
| `jods/list` | `/dist/list.js` |
| `jods/sync` | `/dist/sync.js` |
| `jods/persist/local` | `/dist/persist-local.js` |
| `jods/context` | `/dist/context.js` |

Serve the **repo root** so relative chunk imports inside `dist/` (`./engine.js`, hashed chunks) resolve.

## Proof bar

- Evidence must load **built** `dist/` over HTTP in Chromium, not source under `src/` and not Vitest/jsdom alone.
- Record the action and the stable DOM / store outcome in the same run.
- When a path is out of scope, name it under "not checked".

## Feature map

Behavior inventory: [`references/features/`](references/features/). Sweep order and conventions live in that README.

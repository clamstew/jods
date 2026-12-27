# jods browser feature map

Regression checklist for real-Chromium verification of built `dist/` bundles. Agents use this map to pick specs and evidence. Humans use it as the sweep order.

## Baseline

- Run `pnpm build` so `dist/` matches the commit under test.
- Prefer `pnpm test:browser` (or a single `tests/browser/*.spec.ts`) over ad-hoc scripts.
- Import only public entry paths from `package.json` `exports` (see `SKILL.md` import map).
- jsdom proofs in `src/__tests__/` do not replace this suite for Shadow DOM, Custom Elements upgrade timing, BroadcastChannel, real `localStorage`, focus/caret, or hydrate-before-JS input.

## Proof and skip reporting

- For a fix, cover every reachable success / remount / coexistence path the change can affect in the matching feature file.
- When a path is unreachable here (framework peers, IndexedDB adapters, React/Preact hooks), name it and point at the closest Chromium path that remains.

## Full sweep (top to bottom)

1. [element-lifecycle](element-lifecycle.md): Custom Elements upgrade, `JodsElement` lifecycle, `ancestor`, `jods/context`, forms.
2. [html-and-h](html-and-h.md): `jods/html`, `jods/h`, `jods/list` keyed updates, focus/caret, node identity.
3. [sync-multitab](sync-multitab.md): `jods/sync` over `BroadcastChannel`, two real pages.
4. [persist-storage](persist-storage.md): `jods/persist/local` with sync coexistence, reload.
5. [hydrate-ssr](hydrate-ssr.md): `jods/html/hydrate` adopting SSR markup without clobbering live input.

Matching Playwright files:

| Feature | Spec |
| --- | --- |
| element-lifecycle | `tests/browser/element-lifecycle.spec.ts` |
| html-and-h | `tests/browser/html-h-list.spec.ts` |
| sync-multitab + persist-storage | `tests/browser/sync-multitab.spec.ts` |
| hydrate-ssr | `tests/browser/hydrate.spec.ts` |

## Entry contract

Every feature file uses the same four H2s:

1. `What exists`
2. `How to drive it in a real browser`
3. `Key invariants`
4. `What jsdom hides`

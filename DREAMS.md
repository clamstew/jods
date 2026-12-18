# Jods Dreams Log

Running log of ideas, scratch-branch experiments, measurements, and dead ends from the daily jods dream runs.
This file lives ONLY on the `cursor/dreams` scratch branch — never merge it to `main`.

---

## 2026-12-18 — Automatic Fine-Grained Read Tracking + `useSyncExternalStore` for `useJods` (`jods/react`)

- **Direction:** React integration efficiency, concurrency safety, and AI-agent ergonomics (without touching `{ store }` core or changing the public API).
- **Scratch branch:** `cursor/dream-fine-grained-react` (commit `c02340c3ee0e5869188ee03b2b9c60084e18a00d`, off `main` @ `08e30b4`).
- **GitHub issue:** #132 (https://github.com/clamstew/jods/issues/132)
- **Why:**
  - On `main`, `useJods(store)` registers a global whole-store subscriber via `useState` + `useEffect`. Every component calling `useJods(store)` re-renders on every mutation to any key in the store, can miss mutations between render and effect mount, can tear in React 18/19 concurrent mode, and has no `getServerSnapshot`.
  - Automatic read-tracking Proxy during render + `useSyncExternalStore` gives Valtio-style zero-selector fine-grained rendering with zero external dependencies (`proxy-compare` not needed), zero selector boilerplate/footguns for AI agents, and 0 B added to core.
- **Measurements:**
  - **Render count (50 sibling components subscribed to 1 store, 100 updates to 1 key):**
    - Before (`main`): **5,000** total sibling renders (100 per untouched sibling).
    - After (`cursor/dream-fine-grained-react`): **100** total sibling renders (**0** per untouched sibling) — **~50× fewer renders**.
  - **Bundle size (`pnpm size`, gzip):**
    - `{ store }`: 3,979 → 3,979 B (**0 B Δ**)
    - `full main`: 5,337 → 5,337 B (**0 B Δ**)
    - `jods/react`: 7,313 → 8,020 B (**+707 B**, limit 12 kB)
    - `jods/preact`: 7,271 → 7,271 B (0 B Δ)
  - **Checks:** `pnpm test:fast:quiet` 478 passed (5 skipped), 11/11 new fine-grained tests passed, `type-check`, `lint`, `build`, `size` all green.
- **Caveats / learnings:**
  - **In-place nested writes:** jods mutates nested objects in place (no parent cloning), so `Object.is(prevChild, nextChild)` cannot short-circuit nested subtree checks. The prototype caches leaf values at render time and walks tracked nested paths on notify.
  - **Whole-object handoff:** reading `state.user` without reading its nested fields on the proxy won't track in-place mutations to `user.name` (same class of caveat as Valtio).
  - **Zero-read fallback:** if nothing is read during render, falls back to re-rendering on any store change so updates are never missed.
  - **Dead code spotted:** `(store as any)._reactContext = true` in `useJods.ts` is unused in core (still present in Remix integration).
  - **Follow-up:** `tracking.ts` could be shared with `jods/preact` (`useJodsPreact.ts`), and `tracking.ts` itself may be trimmable below +707 B gzip.

---

## Backlog of Future Dream Ideas (Not Yet Tested)

- **ESM-clean `jods/react` without `require("react")`:** Check whether `src/utils/reactUtils.ts`'s `require("react")` causes issues in pure-ESM / Vite / browser-native ESM builds, and whether direct ESM peer imports shrink `jods/react` too.
- **`jods/preact` fine-grained tracking:** Reuse `tracking.ts` in `useJodsPreact.ts` (and check Preact Signals interop).
- **AI-agent ergonomics audit:** Test how well frontier models write jods apps cold from the README / `AGENTS.md` + types, and find any recurring mistakes in `store`, `computed`, `batch`, `subscribe`, or `jods/element` that the API or TypeScript types could prevent.
- **Computed DX & TypeScript ergonomics:** Investigate whether `computed()` can feel even more like plain JS getters (`get fullName() { return ... }`) inside `store({ ... })` without breaking serialization/proxy semantics or growing core past the 4–5 kB boundary.
- **Zero-allocation `subscribe` / `effect` ergonomics:** Explore whether a minimal `watch(() => ...)` or `effect(() => ...)` helper (or `Symbol.dispose` #85) makes multi-store reactions cleaner than manual `store.subscribe()`.

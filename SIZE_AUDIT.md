# jods bundle size audit (scratch)

Branch: `cursor/size-audit`  
Base: `main` @ audit start  
Method: `pnpm build` then `pnpm exec size-limit --json` (gzip). Also recorded published `dist/*.js` gzip9/brotli.

**No PR.** Prototypes live on this scratch branch for Clay to inspect.

## Baseline (`main`)

| Entry | gzip (size-limit) | Budget |
| --- | ---: | ---: |
| `{ store }` from main | 3997 | 4000 |
| full main | 5346 | 6500 |
| history | 2458 | 4000 |
| persist | 2641 | 5000 |
| persist/adapters | 1423 | 3000 |
| sync | 3391 | 5000 |
| stream | 1917 | 4000 |
| react | 8347 | 12000 |
| preact | 7348 | 10000 |

Published artifact gzip9 (not remundled): `index.js` 6662, `remix.js` **19142**, `core-*.js` (History) 2289, `zod.js` 1941.

### Important build fact

Vite **skips Terser for ESM lib output** (`if (config.build.lib && format === "es") return null`). CJS is minified; ESM is not. `size-limit` remundles with esbuild, so the budget metric hides most of the published-ESM tax. CDN / unbundled ESM consumers pay it.

---

## Ranked ideas (measured)

Deltas are **size-limit gzip bytes** unless noted as **dist gzip9** (published file). Negative = smaller. Isolation runs unless marked cumulative.

| Rank | Idea | Files | Measured Δ | Risk | Conflicts with perf stack? |
| ---: | --- | --- | --- | --- | --- |
| 1 | **`build.target` / `esbuild.target`: `es2022`** (native class fields; kills `__publicField` helpers). `es2020` wins most of the `?.`/`??` savings but **still downlevels class fields**. | `vite.config.ts` | store **-18**; history **-92**; persist **-42**; adapters **-75**; stream **-58**; react **-160**; preact **-77** | Low. Align with #87 (`es2020`) — prefer upgrading that PR to **es2022**. | No (build-only). Coordinates with #87. |
| 2 | **`minify: "esbuild"`** instead of terser | `vite.config.ts` | size-limit ≈ **0** on store; **dist gzip9** index **-1150**, remix **-3464**, sync **-547**, persist **-811** | Low. Fixes Vite’s ESM-terser skip. | No |
| 3 | **Externalize `@remix-run/react`, `@remix-run/node`, `zod`** | `vite.config.ts` | size-limit entries **0** (remix/zod not budgeted); **dist gzip9** remix **-14859** (19142→4283 alone) | Low–med. Peers must be installed by remix apps (already true). | No |
| 4 | **Remove `diff` `backRef` test special-cases** | `src/core/diff.ts` | full main **-74**; history **-80**; sync **-71**; react **-83**; preact **-73**; store **0**. Circular-ref tests still pass. | Low | No |
| 5 | **History debug: `NODE_ENV` gate + strip whole `if (debug){debug.*}`** | `src/core/history/core.ts`, `vite.strip-debug.js` | history about **-60** alone; with es2022 stacks into larger history/react wins | Low. Keeps `HistoryOptions.debug` API. | No |
| 6 | **Empty `Symbol()` descriptions** | `computed-value.ts`, `computed.ts`, `persist/security.ts`, `persist/utils.ts` | store **-19**; persist **-33**; react **-35**; preact **-33** | Very low | No |
| 7 | **Shorten zod allowlist error / missing-zod warn** | `src/utils/zod.ts` (+ tests) | size-limit **0**; **dist gzip9** zod **-159…-370** depending on stack | Low. Changes thrown/warn **string text** (tests updated). | No |
| 8 | **Rename internal `__isProxy`/`__raw` → `_p`/`_r`** | `proxy.ts`, `traps/helpers.ts` | store **-9**; full main **-9** | Med. Undocumented internal props; break if anyone poked them. | Soft — perf stack touches proxy/helpers (#94 already edits `helpers.ts`) |
| 9 | **Share `setState_impl` notify with `notifySubscribersForProxySet`** | `src/core/store/state.ts` | store **-40**; full main **-34**; react **-36** (store tests passed) | Med. Behavior must stay identical under multi-key notify / gen dedupe. | **YES — #94 shallow-write already rewrites `state.ts` + `subscription.ts`** |
| 10 | **Unify nested `makeReactiveImpl` with root traps** | `proxy.ts`, `traps/*` | Not shipped. Exploration: ~0.9 kB raw lookalike, gzip already fails to collapse; small extract made store **worse (~+14)**. Real unify = notify/proxy rewrite. | High | **YES — defer until after #94→#90→#91→#89→#92** |

### Did not pan out

| Idea | Result | Notes |
| --- | --- | --- |
| Post-build **Terser** on ESM | size-limit store **+60**; dist gzip9 index **-2348** | Great for published ESM, **hurts** size-limit remundle (double-minify). Prefer `minify: "esbuild"`. |
| `Reflect` / `Object.is` local aliases | store **+2** | Gzip already compresses repeats; import tax > win. |
| `WeakSet`/`WeakMap` instead of `__isProxy` | store **+6** | Correctness OK; more code than short string props. |
| Regex-only empty-`if` cleanup without AST if-removal | **0** until whole-`IfStatement` strip landed | |
| `target: "esnext"` | history win like es2022 but **remix dist +2978** | Stick to **es2022**. |

---

## Cumulative stack on this branch (safe vs perf)

Applied together (no core notify/proxy rewrite):

1. `target: "es2022"` + `esbuild.target: "es2022"`
2. `minify: "esbuild"`
3. External remix/zod peers
4. Empty Symbol descriptions
5. Diff `backRef` special-case removal
6. History `NODE_ENV` debug gating
7. strip-debug removes whole debug-only `if`s
8. Short `_p`/`_r` proxy markers
9. Shorter zod strings

### Final `pnpm size` vs baseline

| Entry | Baseline | Final | Δ |
| --- | ---: | ---: | ---: |
| `{ store }` | 3997 | **3951** | **-46** |
| full main | 5346 | **5234** | **-112** |
| history | 2458 | **2238** | **-220** |
| persist | 2641 | **2564** | **-77** |
| persist/adapters | 1423 | **1348** | **-75** |
| sync | 3391 | **3309** | **-82** |
| stream | 1917 | **1856** | **-61** |
| react | 8347 | **8030** | **-317** |
| preact | 7348 | **7150** | **-198** |
| **Sum of entry Δ** | | | **-1188** |

Published dist gzip9 highlights: index **-1182**, remix **-15483**, zod **-370**, History `core-*` **-548**.

Verification on this branch: `pnpm test` (436), `tsc -p tsconfig.build.json --noEmit`, `eslint`, `pnpm check:debug-stripped`, all size budgets green.

---

## After the perf stack lands

Apply **#9 setState→shared notify** (−40 store) on top of #94’s subscription/state changes — do **not** merge the prototype from this branch as-is.

Revisit **nested/root proxy unify** only if the perf PRs don’t already collapse those paths; a dedicated size pass then is more honest than fighting #89/#92.

---

## Suggested landing order (when Clay wants PRs)

1. Build: `es2022` target + `minify: "esbuild"` (+ bump #87 from es2020 → es2022).
2. Externalize remix/zod in `rollupOptions.external`.
3. Diff special-case removal + empty Symbols + zod string trim + strip-debug if-guard removal + History NODE_ENV gate.
4. Optional: `_p`/`_r` after #94’s `helpers.ts` settles.
5. Post-perf: setState shared notify; then consider proxy unify.

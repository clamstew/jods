# jods `{ store }` → 3.0 kB gzip investigation

Branch: `cursor/size-3kb`  
Base: `main` + size-audit low-risk stack (counted as **already taken**)  
Method: `pnpm build:js` then `pnpm exec size-limit` (gzip).  
**No PR. Do not merge. Do not publish.**

## Verdict

**3.0 kB is reachable without rewriting the reactivity model**, but **not** while keeping `store.batch` / `beginBatch` / `commitBatch` in the default `{ store }` graph.

| Configuration | `{ store }` gzip | Notes |
| --- | ---: | --- |
| Current `main` | 3979 | Before size-audit wins |
| Size-audit low-risk on `main` (baseline for *new* work) | **3951** | es2022, esbuild minify, externals, Symbols, etc. |
| Perf stack top (`cursor/lazy-object-signals-5811`) | 3985 | ≈ main; size-audit build on top ≈ 3991 |
| **Batch removed alone** (on size-audit) | **3004** | Hits the goal line (± a few bytes) |
| Size-audit + share setState notify + **no batch** (this branch) | **2955** | Under 3.0 kB |
| Keep batch + Clay cuts (no begin/commit, no settable computed, no `toJSON`, trackDep, lazy nested init) | **3528** | Still ~0.5 kB over |
| Reflect-only `getOwnPropertyDescriptor` (risky) | 3482 | Fails proxy descriptor tests |

**Lowest size actually reached on this branch: 2955 B gzip** for `{ store }`.

Without moving batch out of core, the honest floor from further micro-opts + Clay-optional API trims is about **3.5 kB**, not 3.0 kB.

---

## Bundle breakdown (`{ store }`, source metafile)

Dominant modules after size-audit (bytes in minified output):

| Module | ~bytes | Role |
| --- | ---: | --- |
| `proxy.ts` | 1880 | Nested `makeReactiveImpl` (array mutators, nested traps) |
| `batch.ts` | 1570 | `store.batch` / begin / commit + deferral flush |
| `subscription.ts` | 1200 | subscribe + shared notify |
| `traps/get.ts` | 1100–1200 | getState/setState/subscribe/toJSON + dep tracking |
| `traps/set.ts` | 880 | root sets, settable computed, batch branches |
| `state.ts` | 300–900 | getState / setState (shrinks when notify is shared) |
| `signal.ts` | 520 | signals + **notification deferral** (batch-only) |
| `core.ts` | 700 | store construction + batch `defineProperties` |

`diff` / `json` / `computed()` are **not** pulled into `{ store }`. Zod stays out of core.

---

## Ranked ideas (measured)

Deltas are **size-limit gzip** for `{ store }` unless noted. Negative = smaller.  
Size-audit low-risk wins (−46 store) are **excluded** (already taken).

| Rank | Idea | Δ store | Other entries | Risk | Perf stack conflict? | Clay? |
| ---: | --- | ---: | --- | --- | --- | --- |
| 1 | **Remove `store.batch` / begin / commit from default `{ store }` graph** (keep as docs recipe or `jods/batch` subpath) | **≈ −947** alone (3951→3004); **−996** with share-notify (→2955) | full/react/preact shrink similarly | **High API** — batch is documented | Soft: perf #97/#90 optimize batch; removing batch avoids conflict but drops those gains for store-only apps | **Yes — required for 3.0 kB** |
| 2 | Share `setState_impl` notify via multi-key `notifySubscribersForProxySet` | **−55** | full −~50 | Med — multi-key / gen dedupe must match | **Yes — apply after #94** (same files) | No if behavior identical |
| 3 | Drop `beginBatch` / `commitBatch`; keep `store.batch` only | **−152** (on top of #2) | — | Med API | Soft | **Yes** |
| 4 | Drop settable computed (`.set`) from core → docs recipe | **−116** (with #3) | — | Med API / history edge | Soft — perf still has settable paths | **Yes** |
| 5 | Drop `store.toJSON` (enumerable snapshot via keys still works) | **−31** | — | Low–med API | No | **Yes** (minor) |
| 6 | Dedupe get-trap dep tracking (`trackDep`) | **−25** | — | Low | Soft (#94 touches get) | No |
| 7 | Skip eager nested signal init (aligns with #101 lazy signals) | **−21** | — | Low | **Helps / overlaps #101** | No |
| 8 | Drop prototype-method passthrough in get trap | **−19** | — | Low (rare) | No | Maybe |
| 9 | Reflect-only `getOwnPropertyDescriptor` | **−67** | — | **High** — breaks descriptor tests / `Object.assign` reactivity | Soft | **Yes — not recommended** |
| 10 | Unify nested/root proxy traps | not shipped | — | High | **Defer until after perf stack** (same as size-audit) | Maybe later |
| 11 | Empty Symbol / es2022 / esbuild minify / … | (size-audit) | — | Low | No | Separate PR |

### Ideas that did not pan out

| Idea | Result | Notes |
| --- | --- | --- |
| Remove `getStateWithComputedUnwrapped_impl` | **0** | Already tree-shaken from `{ store }` |
| Strip debug imports after `strip-debug` | **0** | Production already no-op / stripped |
| `arrayMutatorMethods` as `Set` | **+2** | Worse gzip |
| Remove array-mutator special case | **−125** ceiling | Breaks array nested notify — not viable without a replacement |
| Local aliases for `Reflect` / `Object.is` | (prior audit) **+2** | |
| Unify nested/root traps via small extract | (prior audit) **worse** | Needs real rewrite after perf stack |

---

## Actionable now vs Clay decision

### Actionable now (API-safe / low risk)

After the size-audit PR lands:

1. **Share setState notify** (−55) — wait for / layer on **#94**.
2. **Lazy nested signal init** (−21) — free if **#101** lands; otherwise small isolated PR.
3. **`trackDep` dedupe** (−25) — fine after get-trap churn settles.
4. Prototype-method passthrough removal (−19) if tests agree.

These sum to roughly **−100** on store → ~3850, **not** 3000.

### Needs Clay decision

1. **`store.batch` out of default `{ store }`** — only path that actually hits **3.0 kB**. Options:
   - Docs recipe only (apps that need batch copy a snippet / import a future `jods/batch`).
   - Subpath `jods/batch` that installs batch onto stores (side-effect or wrapper).
   - Keep batch in core and **accept ~3.5–4.0 kB** for `{ store }`.
2. Drop **`beginBatch` / `commitBatch`** (keep `store.batch`) — partial win (−152), still not enough alone.
3. Drop **settable computed** from core (−116) — rare; history restoration still allows replacing computed defs.
4. Drop **`toJSON`** (−31) — minor.
5. Reflect-only gOPD — **reject** unless Clay accepts descriptor semantics change.

### Perf stack notes

- Measure candidates against **main** and **`cursor/lazy-object-signals-5811`**.
- Perf stack does **not** shrink `{ store }` by itself (~3985 vs main 3979).
- Do **not** land notify/proxy size prototypes that fight #94–#101; rebase size follow-ups after that stack.
- Removing batch **discards** the value of #97/#90 for consumers who only import `{ store }` — those apps would opt into batch via a subpath/recipe instead.

---

## This branch’s prototype

Implements for measurement:

- Size-audit low-risk stack (rebase onto current `main`)
- Shared setState → `notifySubscribersForProxySet` (multi-key)
- **`store.batch` / begin / commit removed from the store constructor and traps**
- Signal deferral reduced to stubs (so `computed` still builds)

`src/core/batch.ts` remains in the tree but is **unreachable** from `{ store }` (tree-shaken). Restoring batch is a Clay product decision, not a size accident.

Verification focus: non-batch store tests; batch tests are expected to fail on this prototype.

---

## Recommendation

1. Land size-audit low-risk PR (already planned).
2. Land perf stack.
3. Clay picks one:
   - **A.** Target 3.0 kB → move batch (and optionally settable computed / begin+commit) out of default `{ store }`.
   - **B.** Keep batch in core → stop at ~3.5–3.9 kB and spend effort on docs/DX instead of chasing 3.0.
4. Only then revisit nested/root proxy unify for incremental bytes.

# five: how small can the same jods be?

**Idea.** The store has no signals. Each read is written down as object, key and value. After a write, whoever read from that object compares, and runs again only if a value is different now. `src/core/store/engine.ts` is the whole store, with `computed` and `batch`.

**In it.** The public API of `store`, `jods/element` and `jods/html` 4.5. `src/record/index.ts` is new: undo and sync on one record of changes. Not typed yet (`@ts-nocheck`).

**Run** (in `experiments/lab`; `v/jods45/src` is a copy of `src` of 4.5.0)

- `node lab.mjs size jods45,jods`, `node lab.mjs time jods45,jods,preact,preact-memo`
- `node store-fuzz.mjs ../../src 5000`, `node record-fuzz.mjs ../../src 3000`, `node lab.mjs check jods`
- `python3 cuts.py`: what each feature costs; `node addon.mjs v/jods45/src,../../src`: what each optional part adds
- `node scale.mjs jods45,jods`, `node leak.mjs jods45,jods`

**Branch `claude/moon-five-rows`** adds rows of a plain `.map()` that draw alone.

**Missing.** Types. `jods/json` that keeps unchanged parts. `jods/persist`, `jods/history` and `jods/sync` of 4.5 are not moved over. Reading order of subscribers that write is different.

# map-rows: rows of a plain `.map()` draw alone (prototype on the 4.5 core)

**Idea.** An element with no declared store no longer subscribes to what it reads. It writes down object, key and value of each read, and compares them after a write. In `render()`, `.map()` on a store's list (also after `filter`, `slice`, `toSorted`, `concat`) keeps one such list per row. If only reads of some rows changed, only these rows are drawn. If anything read around the rows changed, everything is drawn, as in 4.5. No new API.

**Run**

```bash
cd experiments/lab
mkdir -p v/jods45/src && git archive claude/moon-lab src | tar x -C v/jods45      # 4.5.0, to compare
node lab.mjs size jods45,jods && node lab.mjs time jods45,jods,preact-memo
PROGRAMS=300 node lab.mjs rows jods45,jods     # 30 ways to write a list, random changes, against a full draw
cd ../.. && npx vitest run
```

Rules that keep it safe are in `src/element/index.ts` (`_check`, `stale`, `fields`, `mapRows`) and `src/html/index.ts` (`_g`). Results and open traps: see the issue comment and RESULTS.md on `claude/moon-lab`.

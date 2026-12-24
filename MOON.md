# rowfn: rows draw alone when their function is defined outside render()

**Idea.** On the small core of `claude/moon-five`. A function that is the same object as in the last drawing cannot see variables of this drawing. So `rows.map(line)` with `line` outside of `render()` draws only the rows whose data changed. `rows.map((row) => ...)` inside `render()` makes a new function each time and is drawn in full, as always.

```js
const line = (row) => html`<li key=${row.id}>${row.label}</li>`;
render() { return html`<ul>${s.rows.map(line)}</ul>`; }
```

**Run** (in `experiments/lab`, after `bash setup.sh`): `PROGRAMS=300 node lab.mjs rows jods`, `cd check && node build.mjs && node el.mjs && node rowfn.mjs`, `node lab.mjs time jods,jods-row,preact-signals`

**Limits.** Works after `filter()`, not after `toSorted()` or `[...rows]`: those are drawn in full. The first change after the first drawing draws everything. A row function that changes a variable outside itself, or reads one without `update()`, can show an old value.

**The hint.** The development build calls the row functions once more after each drawing. When a row would look different for the same data, a warning names the element and the function. It finds counters, headers, duplicates, a variable, a `Map`, the language and the time. It does not find a total that a row function collects without showing it. A row function with side effects runs them twice there.

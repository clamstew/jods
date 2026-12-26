// Random programs on the small store: the same steps on plain data, a watcher must always have the newest, undo and redo must bring back each state
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { writeFileSync } from "node:fs";
const D = "/tmp/claude-0/s/136392346579/scratchpad/dream", { buildSync } = createRequire("/tmp/jods-bench/package.json")("esbuild");
buildSync({ stdin: { contents: `export * from "${D}/critic/full-keys-on/lib/index.ts"; export { history } from "${D}/critic/full-keys-on/lib/history.ts"`, resolveDir: D }, bundle: true, format: "esm", outfile: "/tmp/claude-0/s/136392346579/scratchpad/dream/critic/fuzz-full-keys-on.gen.mjs" });
const { store, json, watch, computed, history } = await import("/tmp/claude-0/s/136392346579/scratchpad/dream/critic/fuzz-full-keys-on.gen.mjs");
const rnd = (seed) => () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const J = (x) => JSON.stringify(x); let runs = 0, bad = 0;
for (let seed = 1; seed <= +(process.argv[2] || 3000); seed++) {
  const r = rnd(seed), pick = (n) => Math.floor(r() * n); let id = 0; const row = () => ({ id: ++id, n: pick(5), tags: ["a", "b"].slice(pick(3)), sub: { x: pick(3) } });
  const start = { items: Array.from({ length: pick(5) }, row), one: { a: 1, deep: { b: 2 } }, text: "" };
  const plain = structuredClone(start), s = store(structuredClone(start)), h = history(s, { maxEntries: 1000 }); const past = [J(plain)]; let at = 0, shown, dirty = 0;
  const sum = computed(() => s.items.reduce((n, i) => n + i.n + i.sub.x, 0)); const psum = () => plain.items.reduce((n, i) => n + i.n + i.sub.x, 0);
  const w = { on: new Set(), run: () => (dirty = 1) }; const draw = () => { dirty = 0; shown = watch(w, () => J(s) + sum()); }; draw(); const log = []; let cur = plain;
  for (let i = 0; i < 25; i++) {
    const k = pick(16), a = pick(6), b = pick(6), v = pick(9); let step;
    const both = (f, name) => { log.push(name + a + "," + b + "," + v); const x = structuredClone(row()); const was = id; step = 1; id = was; f(s, structuredClone(x)); f(cur, structuredClone(x)); };
    if (k === 0) both((o, x) => o.items.push(x), "push"); else if (k === 1) both((o) => o.items.splice(a, b % 3), "splice"); else if (k === 2) both((o, x) => o.items.splice(a, 0, x), "insert");
    else if (k === 3) both((o) => { o.items = o.items.filter((i) => i.n !== v % 5); }, "filter"); else if (k === 4) both((o) => { if (o.items[a]) o.items[a].n = v; }, "n"); else if (k === 5) both((o) => { if (o.items[a]) o.items[a].sub.x++; }, "sub");
    else if (k === 6) both((o) => o.items.reverse(), "reverse"); else if (k === 7) both((o) => o.items.sort((p, q) => p.n - q.n), "sort"); else if (k === 8) both((o) => { o.text += v; }, "text"); else if (k === 9) both((o) => { delete o.one.a; }, "delete");
    else if (k === 10) both((o) => { o.one = { a: v, deep: { b: v } }; }, "one"); else if (k === 11) both((o) => { if (o.items[a] && o.items[b] && a !== b) [o.items[a], o.items[b]] = [o.items[b], o.items[a]]; }, "swap"); else if (k === 12) both((o) => { if (o.items[a]) o.items[a].tags.push("t" + v); }, "tag");
    else if (k === 13 && at > 0) { h.undo(); at--; cur = JSON.parse(past[at]); log.push("undo"); } else if (k === 14 && at < past.length - 1) { h.redo(); at++; cur = JSON.parse(past[at]); log.push("redo"); } else if (k === 15) both((o) => { o.items.length = Math.min(o.items.length, a); }, "length");
    if (dirty) draw();
    if (step) { void h.canUndo; const now = J(cur); if (now !== past[at]) { past.length = at + 1; past.push(now); at++; } }
    const want = J(cur) + cur.items.reduce((n, i) => n + i.n + i.sub.x, 0);
    if (shown !== want || J(json(s)) !== J(cur) || h.canUndo !== at > 0 || h.canRedo !== at < past.length - 1) { bad++; if (bad < 4) console.log(seed, log.join(" "), "\n  shown", shown, "\n  want ", want, h.canUndo, at > 0, h.canRedo, at < past.length - 1); break; }
  }
  h.destroy(); runs++;
}
console.log(`${runs} programs, ${bad} wrong`);

// Conformance of a reactive core with LazyCore.tla.
//
// TLC enumerates the model's state graph; this script drives a real core
// through every transition and compares, after every user call: which
// effects ran, in which order, with which values; which computed functions
// were evaluated, in which order; and the value a direct read returned.
//
// The default engine is @preact/signals-core, which the spec is modelled
// on.  A future jods core plugs in with a module that exports
//   { signal(v) -> { get(), peek(), set(v) }, computed(fn) -> { get(), peek() },
//     effect(fn) -> dispose, batch(fn) }
// (as its default export) and
//   node replay-core.mjs --engine ./that-module.mjs [--order fifo] [--ignore-evals]
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { stateGraph, edgeCover, canon } from "./graph.mjs";

const arg = (name) => { const i = process.argv.indexOf(name); return i < 0 ? null : process.argv[i + 1]; };
async function loadEngine() {
  const file = arg("--engine");
  if (file) return (await import(pathToFileURL(path.resolve(file)).href)).default;
  const p = createRequire(import.meta.url)("@preact/signals-core"); // a devDependency of the repository
  return {
    signal: (v) => { const s = p.signal(v); return { get: () => s.value, peek: () => s.peek(), set: (x) => { s.value = x; } }; },
    computed: (fn) => { const c = p.computed(fn); return { get: () => c.value, peek: () => c.peek() }; },
    effect: (fn) => p.effect(fn),
    batch: (fn) => p.batch(fn),
  };
}
const E = await loadEngine();

// The graph of LazyCore.tla, built on the engine under test
function world(c) {
  let log = [], evald = [], rd = [];
  const has = (e) => c.Effects.includes(e);
  const src = { a: E.signal(0), b: E.signal(0), s: E.signal(0) };
  const o = E.signal(0);
  const comp = {};
  comp.c1 = E.computed(() => { const v = src.s.get() === 1 ? src.a.get() : src.b.get(); evald.push("c1"); return v; });
  comp.c2 = E.computed(() => { const v = comp.c1.get() + src.a.get(); evald.push("c2"); return v; });
  comp.c3 = E.computed(() => { const v = comp.c1.get() > 0 ? 1 : 0; evald.push("c3"); return v; });
  const dispose = {}, dead = {};
  const kill = (e) => { dead[e] = true; dispose[e](); };
  if (has("e1")) dispose.e1 = E.effect(() => {
    const v = comp.c2.get();
    log.push(["e1", v]);
    if (c.KillAt > 0 && v >= c.KillAt && has("e2") && !dead.e2) kill("e2");
  });
  if (has("e2")) dispose.e2 = E.effect(() => { log.push(["e2", comp.c3.get()]); });
  if (has("e3")) dispose.e3 = E.effect(() => {
    log.push(["e3", o.get()]);
    if (c.Feedback && src.a.peek() >= 2) src.s.set(0);
  });
  return {
    clear() { log = []; evald = []; rd = []; },
    batch: (fn) => E.batch(fn),
    step([kind, x, v]) {
      this.clear();
      if (kind === "Set") E.batch(() => { src[x].set(v); if (x !== "s") o.set(src.a.peek() * 10 + src.b.peek()); });
      else if (kind === "Read") rd = [comp[x].peek()];
      else if (kind === "Dispose") kill(x);
      else throw new Error("unknown action " + kind);
    },
    view: () => (lax ? { log, rd } : { log, evald, rd }),
  };
}
// Mid-flush states have no counterpart in synchronous JS
const busy = (m) => m.depth === 0 && (m.cur.length > 0 || m.queue.length > 0);
// --ignore-evals compares what effects and callers saw, not how often computeds were evaluated
const lax = process.argv.includes("--ignore-evals");
const modelView = (st) => (busy(st.m) ? null : lax ? { log: st.m.log, rd: st.m.rd } : { log: st.m.log, evald: st.m.evald, rd: st.m.rd });

function replay(constants) {
  const g = stateGraph("LazyCore", constants);
  const walks = edgeCover(g);
  let steps = 0, edges = 0, divergence = null;
  for (const out of g.edges.values()) edges += out.length;
  for (const walk of walks) {
    const w = world(constants);
    const acts = [];
    let i = 0, closed = null;
    const check = (st) => {
      const want = modelView(st);
      if (want === null || divergence) return;
      const got = canon(w.view());
      if (got !== canon(want)) divergence = `after ${acts.join(" ")}\n  model ${canon(want)}\n  code  ${got}`;
    };
    const run = () => {
      while (i < walk.length && !divergence) {
        const st = g.nodes.get(walk[i++]);
        const kind = st.act[0];
        acts.push(st.act.join(":"));
        steps++;
        if (kind === "Begin") {
          w.clear();
          closed = null;
          w.batch(() => { check(st); run(); });
          if (closed) { check(closed); closed = null; }
        } else if (kind === "End") { w.clear(); closed = st; return; }
        else if (kind === "Flush") check(st);
        else { w.step(st.act); check(st); }
      }
    };
    check(g.nodes.get(g.init));
    run();
    if (divergence) break;
  }
  return { divergence, states: g.nodes.size, edges, steps };
}

const order = arg("--order") || "preact";
const base = { Effects: ["e1", "e2", "e3"], MaxVal: 2, MaxOps: 4, MaxDepth: 1, KillAt: 3, Feedback: true, Order: order, Mut: "none" };
const CONFIGS = [
  ["everything",        base],
  ["nested batches",    { ...base, MaxOps: 4, MaxDepth: 2, KillAt: 0, Feedback: false }],
  ["no batches, 5 ops", { ...base, MaxOps: 5, MaxDepth: 0, MaxVal: 1, KillAt: 2 }],
];
const WRONG = ["noOutdated", "trustCache", "noRetrack", "zombie", "noCutoff", "noParentBump", "eager"]
  .map((Mut) => [Mut, { ...base, MaxOps: 3, Mut }]);

let failed = false;
const t0 = Date.now();
for (const [label, constants] of CONFIGS) {
  const t = Date.now();
  const r = replay(constants);
  console.log(`${r.divergence ? "DIVERGED" : "ok      "} ${label.padEnd(18)} ${r.states} states, ${r.edges} transitions, ${r.steps} JS steps, ${((Date.now() - t) / 1000).toFixed(1)} s`);
  if (r.divergence) { failed = true; console.log("  " + r.divergence.split("\n").join("\n  ")); }
}
if (process.argv.includes("--self-test")) {
  for (const [label, constants] of WRONG) {
    const r = replay(constants);
    console.log(`${r.divergence ? "caught  " : "MISSED  "} wrong model: ${label}`);
    if (!r.divergence) failed = true;
    else console.log("  " + r.divergence.split("\n").join("\n  "));
  }
}
console.log(`replay-core (${arg("--engine") || "@preact/signals-core"}, order ${order}): ${failed ? "FAILED" : "passed"} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(failed ? 1 : 0);

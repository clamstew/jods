// Not a model: every order of a few steps, on the real sync() itself (#373).
// Two peers, or two peers and a server that passes changes on, share a list of
// cards. One deletes a card while the other one edits it. In every end state
// all sides must be equal, and no card may have only some of its fields.
//
// `known` lists what is not so today, by name. The script fails when a case
// gets worse, and also when it gets better: then take it off the list.
//
//   node every-order.mjs             JODS_DIST=/path/to/dist selects the build
//   JODS_DIST_B=/path/to/dist        another version of jods for peer B
import path from "node:path";
import { pathToFileURL } from "node:url";
import { HERE } from "./tlc.mjs";

const DIST = process.env.JODS_DIST || path.resolve(HERE, "../../../dist");
const load = async (dist) => {
  const file = (f) => import(pathToFileURL(path.resolve(dist, f)).href);
  return { store: (await file("index.js")).store, sync: (await file("sync.js")).sync };
};
const jods = await load(DIST);
const jodsOf = { A: jods, S: jods, B: process.env.JODS_DIST_B ? await load(process.env.JODS_DIST_B) : jods };

let timers = [], timerId = 0, owner = null;
globalThis.setTimeout = (fn, ms) => { if (ms > 100) return 0; timers.push({ id: ++timerId, fn, owner }); return timerId; };
globalThis.clearTimeout = (id) => { timers = timers.filter((t) => t.id !== id); };
const as = (who, fn) => { const prev = owner; owner = who; try { return fn(); } finally { owner = prev; } };

const START = { cards: { c: { title: "t", col: "todo" }, d: { title: "x", col: "done" } } };
// Each side has its own fields. An edit does nothing when the card is gone.
const edit = (change) => (s) => { if (s.cards.c) change(s.cards.c); };
const OPS = {
  deleteA: ["A", (s) => { delete s.cards.c; }],
  deleteB: ["B", (s) => { delete s.cards.c; }],
  titleA: ["A", edit((c) => { c.title = "a"; })],
  titleA2: ["A", edit((c) => { c.title = "a2"; })],
  colB: ["B", edit((c) => { c.col = "b"; })],
  tagB: ["B", edit((c) => { c.tag = 1; })],
};
const LINKS = { direct: ["AB", "BA"], server: ["AS", "BS", "SA", "SB"] };

function world(kind, throttle) {
  timers = [];
  const stores = {}, wire = {}, sockets = {}, log = [];
  for (const [from, to] of LINKS[kind]) {
    stores[from] ??= jodsOf[from].store(structuredClone(START));
    wire[from + to] = [];
    sockets[from + to] = { readyState: 1, onmessage: null, send(m) { wire[from + to].push(m); log.push([from + to, JSON.parse(m).changes]); } };
  }
  for (const link of LINKS[kind]) as(link, () => jodsOf[link[0]].sync(sockets[link], stores[link[0]], { throttle }));
  while (timers.length) { const t = timers.shift(); as(t.owner, t.fn); } // sync() starts one
  return {
    stores, wire, log,
    op(name) { const [who, change] = OPS[name]; as(who, () => change(stores[who])); },
    deliver([from, to]) { const data = wire[from + to].shift(); log.push([`got ${from}${to}`, JSON.parse(data).changes]); as(to + from, () => sockets[to + from].onmessage({ data })); },
    timer(who) { const [t] = timers.splice(timers.findIndex((x) => x.owner === who), 1); as(who, t.fn); },
  };
}
const sorted = (o) => (o && typeof o === "object" ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, sorted(o[k])])) : o);

// Runs every order. A state is left out only when the stores, the timers and
// everything sent and received so far are the same: that decides what comes next.
function explore(ops, kind, throttle) {
  const seen = new Set(), stack = [[]], bad = [];
  let ends = 0;
  while (stack.length) {
    const steps = stack.pop(), w = world(kind, throttle), left = new Set(ops);
    for (const [step, x] of steps) { w[step](x); if (step === "op") left.delete(x); }
    const waiting = [...new Set(timers.map((t) => t.owner))].sort();
    const stores = Object.values(w.stores).map((s) => sorted(JSON.parse(JSON.stringify(s))));
    const next = [...[...left].map((o) => ["op", o]), ...Object.keys(w.wire).filter((k) => w.wire[k].length).map((k) => ["deliver", k]), ...waiting.map((t) => ["timer", t])];
    if (!next.length) {
      ends++;
      const texts = stores.map((s) => JSON.stringify(s.cards.c ?? null));
      const half = stores.some((s) => s.cards.c && !("title" in s.cards.c && "col" in s.cards.c));
      if (half || new Set(texts).size > 1) bad.push(`${steps.map((s) => s[1]).join(" ")}  =>  ${texts.join("  ")}`);
      continue;
    }
    const key = JSON.stringify([stores, waiting, [...left], w.log]);
    if (seen.has(key)) continue;
    seen.add(key);
    for (const n of next) stack.push([...steps, n]);
  }
  return { states: seen.size, ends, bad: bad.sort((a, b) => a.length - b.length) };
}

const CASES = [["deleteA", "colB"], ["deleteA", "tagB"], ["deleteA", "titleA", "colB"], ["deleteA", "deleteB", "colB"], ["deleteB", "titleA", "titleA2"]];
// #373: a change to a deleted card brings back half of it. PR #398 fixes all of them.
const known = new Set(CASES.map((ops) => ops.join(" ")));
let failed = 0;
for (const [kind, throttle] of [["direct", 0], ["direct", 100], ["server", 0]])
  for (const ops of CASES) {
    const name = ops.join(" "), r = explore(ops, kind, throttle), ok = !!r.bad.length === known.has(name);
    if (!ok) failed++;
    console.log(`${ok ? "ok " : "BAD"} ${kind} throttle ${String(throttle).padEnd(3)} ${name.padEnd(24)} ${r.states} states, ${r.bad.length} of ${r.ends} ends wrong${known.has(name) ? " (known, #373)" : ""}`);
    if (r.bad.length && !ok) console.log(`      ${r.bad[0]}`);
  }
console.log(`every-order: ${failed ? `${failed} unexpected` : "passed"}`);
process.exit(failed ? 1 : 0);

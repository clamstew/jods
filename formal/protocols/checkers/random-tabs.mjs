// Not a model: random programs for two and three tabs with jods/persist/local, on the
// real build. PersistTabs.tla has numbers under fixed keys; here are lists, objects,
// deleted keys, another order of keys, and a storage that is cleared or cut off.
//
//   settled  Each step is saved and has reached every tab before the next one.
//   own      Steps overlap, but no two tabs change the same place: a list, an item
//            of a list, or a key. Items also get their keys in another order.
//   any      Steps overlap anywhere, so the last save may win.
//
// After `settled` and `own`, every tab must hold what a plain object holds after the same
// steps. After `any`, all tabs and the storage must be equal, and no item may be made
// out of two, and no id may be there twice. KNOWN has what is not so today; the script
// also fails when that is gone, unless SEED or RUNS picks another sample.
//
// A green run does NOT say that nothing is lost. When two tabs change the same place before
// both have saved, one change is lost, also when both add an item to one list. That is how
// it is meant. Each save runs whole here, but real tabs have no lock: two saves at the same
// moment can lose a change in any place.
//
//   node random-tabs.mjs             SEED=1 RUNS=1200 (of each kind), JODS_DIST=/path/to/dist
//   node random-tabs.mjs --self-test also builds local.ts with faults that must be found
import path from "node:path";
import { pathToFileURL } from "node:url";
import { HERE } from "./tlc.mjs";
import { canon } from "./graph.mjs";

const DIST = process.env.JODS_DIST || path.resolve(HERE, "../../../dist");
const load = (file) => import(pathToFileURL(path.join(DIST, file)).href);
const { store } = await load("index.js"), { batch } = await load("batch.js");
const SEED = Number(process.env.SEED || 1), RUNS = Number(process.env.RUNS || 1200);

// ---- The browser: a clock, timers, and one localStorage with its events ----
let now, count, queue, disk, tabs, tab; // tab: the one that runs
const at = (time, owner, fn) => { const e = { time, n: ++count, owner, fn }; queue.add(e); return e; };
const as = (t, fn) => { const before = tab; tab = t; try { return fn(); } finally { tab = before; } };
const data = (text) => { try { return Object(JSON.parse(text)); } catch { return {}; } };
const put = (text, from) => {
  if (text === disk) return;
  disk = text;
  for (const t of tabs) if (t !== from) at((t.heard = Math.max(now + t.delay, t.heard)), t, () => t.on.storage?.({ key: "k", type: "storage" }));
};
const browser = {
  setTimeout: (fn, ms) => at(now + ms, tab, fn),
  clearTimeout: (e) => queue.delete(e),
  addEventListener: (type, fn) => { tab.on[type] = fn; },
  removeEventListener: (type) => { delete tab.on[type]; },
};
const storage = {
  getItem: (k) => { if (k !== "k") return null; for (const x in data(disk)) tab.stored.add(x); return disk; },
  setItem: (k, text) => { if (k !== "k") return; for (const x in data(text)) tab.stored.add(x); put(text, tab); },
};

// ---- Steps. Each one works on a store and on a plain object ----
const NEVER = "a deleted key stays in a tab that never saw it stored";
// local.ts compares texts, so `todo` looks changed by the other tab, and a change in `done` is a conflict
const ORDER = "a change in `board` is lost after the keys of an item there got another order";
const LAST = "after changes at the same time, not what one tab would have: a change may be lost";
const KNOWN = [LAST, NEVER, ORDER];
const item = (id) => ({ id, name: `${id}:0`, note: `${id}:0`, p: 0, q: 0 });
const start = () => ({ list: ["a", "b", "c"].map(item), board: { todo: ["d", "e"].map(item), done: [item("f")] }, user: { x: 0, y: 0, z: 0 }, x: 0, y: 0, z: 0, next: 1 });
const LISTS = [(s) => s.list, (s) => s.board.todo, (s) => s.board.done];
const cut = (l, i) => l.splice(i % l.length, 1)[0];
const ITEM = { // one item of a list. Every value but 0 starts with the id of its item
  name: (x, v) => { x.name = `${x.id}:${v}`; },
  note: (x, v) => { x.note = `${x.id}:${v}`; },
  pair: (x, v) => { x.p = x.q = `${x.id}:${v}`; },
  flag: (x, v) => { if (x.flag) delete x.flag; else x.flag = `${x.id}:${v}`; },
};
const LIST = { // a list as a whole
  push: (l, v) => { l.push(item(`n${v}`)); },
  insert: (l, v, i) => { l.splice(i, 0, item(`n${v}`)); },
  remove: (l, v, i) => { cut(l, i); },
  move: (l, v, i) => { if (l.length > 1) l.unshift(cut(l, i)); },
  order: (l, v, i) => { if (l.length) { const { id, ...rest } = l[i % l.length]; l[i % l.length] = { ...rest, id }; } },
};
const KEY = { // a key of the store, or of the object `user`
  set: (o, k, v) => { o[k] = v; },
  drop: (o, k) => { delete o[k]; },
};
const STORAGE = { // what the storage holds next, not through jods
  clear: () => null,
  cut: (i) => disk && disk.slice(0, 1 + i * 9),
  other: (i) => ["null", "[]", "3", ""][i % 4],
};
const TAB = { // stop() and persist() again, and a page that is hidden, which saves at once
  restart: (t) => { t.stop(); t.open(); },
  hide: (t) => { t.on.visibilitychange(); },
};

function program(kind, seed) {
  let a = seed * 7919 + kind.length;
  const rnd = (n) => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return (a >>> 10) % n; };
  const pick = (o) => { const k = Object.keys(o); return k[rnd(k.length)]; };
  const size = 2 + (rnd(3) === 0), owner = {}, whole = LISTS.map(() => rnd(2));
  const span = [60, 150, 400, 1000][rnd(4)], steps = [];
  for (let v = 1, n = 3 + rnd(10); v <= n; v++) {
    const i = rnd(5), l = rnd(3), sort = rnd(10);
    let what, place, run;
    if (sort < 2 && kind === "any") { what = "add with next++"; run = (s) => s.list.push(item(`m${s.next++}`)); }
    else if (sort === 9) what = pick(kind === "settled" ? { ...STORAGE, ...TAB } : TAB);
    else if (sort < 3) {
      const f = pick(KEY), k = "xyz"[rnd(3)], inner = rnd(2);
      what = `${f} ${inner ? "user." : ""}${k}`; place = what.slice(f.length);
      run = (s) => KEY[f](inner ? s.user : s, k, v);
      if (!inner && f === "drop") run.drops = k;
    } else if (sort < 6 && (kind !== "own" || whole[l])) {
      const f = pick(LIST);
      what = `${f} ${"list todo done".split(" ")[l]} ${i}`; place = `l${l}`;
      run = (s) => LIST[f](LISTS[l](s), v, i);
    } else {
      const f = pick(ITEM);
      what = `${f} ${"list todo done".split(" ")[l]} ${i}`; place = `l${l}` + (whole[l] ? "" : ` ${i}`);
      // In lists that several tabs own, `i` is the place. In others it only picks one.
      run = (s) => { const at = LISTS[l](s), x = at[kind === "own" && !whole[l] ? i : i % at.length]; if (x) ITEM[f](x, v); };
    }
    const who = kind === "own" ? (owner[place] ??= rnd(size)) : rnd(size);
    steps.push({ time: kind === "settled" ? v * 700 : rnd(span), who, what, run });
  }
  steps.sort((x, y) => x.time - y.time);
  return { kind, seed, steps, stored: rnd(3) > 0, tabs: Array.from({ length: size }, () => ({ ms: rnd(3) ? 100 : 0, delay: [0, 5, 30, 150][rnd(4)] })) };
}

// Runs a program. Returns what is wrong at the end: { "a name": "details" }
function play(persist, p) {
  now = count = 0; queue = new Set(); disk = p.stored ? JSON.stringify(start()) : null;
  const want = start(), wrong = {};
  const order = p.kind === "own" && p.steps.some((x) => /^order (todo|done)/.test(x.what));
  // unsure: a key that a tab holds, but never saw in the storage. It stays when another tab
  // deletes it, on purpose: that tab may have an older version of the app without this key.
  const unsure = new Set();
  tabs = p.tabs.map((t) => ({ ...t, on: {}, heard: 0, stored: new Set(), s: store(start()) }));
  for (const t of tabs) t.open = () => {
    t.stored.clear();
    t.stop = as(t, () => persist(t.s, "k", { debounceMs: t.ms, onError: (e) => { wrong["an error"] = String(e); } }));
    const old = data(disk);
    if (old.user) for (const k in t.s) if (!(k in old) || (k === "user" && Object.keys(t.s.user).some((x) => !(x in old.user)))) unsure.add(k);
  };
  for (const t of tabs) t.open();
  for (const { time, who, what, run } of p.steps) at(time, tabs[who], () => {
    if (TAB[what]) TAB[what](tab);
    else if (STORAGE[what]) put(STORAGE[what](p.seed % 5), tab);
    else {
      if (run.drops) for (const t of tabs) if (t !== tab && !t.stored.has(run.drops)) unsure.add(run.drops);
      // The two writes of these steps belong together: with `debounceMs: 0`, a save between
      // them can take what another tab changed. Others are batched in half of the programs.
      if (/^(pair|add)/.test(what) || p.seed % 2) batch(tab.s, () => run(tab.s)); else run(tab.s);
      run(want);
    }
  });
  for (let n = 0; queue.size; n++) {
    let next; for (const e of queue) if (!next || e.time < next.time || (e.time === next.time && e.n < next.n)) next = e;
    if (n > 3000) return { "the tabs never come to rest": `${n} steps` };
    queue.delete(next); now = next.time; as(next.owner, next.fn);
  }
  const ends = tabs.map((t) => canon(t.s));
  if (p.kind === "any") {
    if (new Set([...ends, disk ? canon(JSON.parse(disk)) : ends[0]]).size > 1) wrong[unsure.size ? NEVER : "tabs or storage differ"] = ends.join("\n       ");
    else if (ends[0] !== canon(want)) wrong[LAST] = ends[0];
    for (const { s } of tabs) {
      const all = LISTS.flatMap((l) => [...l(s)]);
      for (const x of all) if (x?.p !== x?.q || Object.values(x || [1]).some((v) => v && !`${v}:`.startsWith(`${x?.id}:`))) wrong["an item is made out of two"] = JSON.stringify(x);
      if (new Set(all.map((x) => x?.id)).size < all.length) wrong["an id is there twice"] = all.map((x) => x?.id).join(" ");
    }
  } else for (const t of tabs) for (const k of new Set([...Object.keys(want), ...Object.keys(t.s)])) if (canon(t.s[k]) !== canon(want[k]))
    wrong[unsure.has(k) ? NEVER : order && k === "board" ? ORDER : "a tab does not have the last change"] = `tab ${tabs.indexOf(t)}: ${k} is ${canon(t.s[k])}, not ${canon(want[k])}`;
  return wrong;
}

// Leaves out every step that is not needed for the same thing to go wrong
function shorter(persist, p, name) {
  for (let i = p.steps.length; i--; ) { const q = { ...p, steps: p.steps.filter((_, j) => j !== i) }; if (name in play(persist, q)) p = q; }
  return p;
}
function show(persist, p, name) {
  p = shorter(persist, p, name);
  console.log(`       ${p.kind}, seed ${p.seed}, ${p.stored ? "start values stored" : "nothing stored"}, saves after ${p.tabs.map((t) => t.ms)} ms, events after ${p.tabs.map((t) => t.delay)} ms`);
  console.log(`       ${p.steps.map((s) => `${s.time} ms tab ${s.who}: ${s.what}`).join("; ")}\n       ${play(persist, p)[name]}`);
}
// Runs the programs, with `once` only until something is wrong that is not known
function check(persist, once) {
  const found = new Map();
  for (let i = 0; i < RUNS; i++) for (const kind of ["settled", "own", "any"]) {
    const p = program(kind, SEED + i);
    for (const name in play(persist, p)) {
      found.set(name, [...(found.get(name) || []), p]);
      if (once && !KNOWN.includes(name)) return { name, p, n: i + 1 };
    }
  }
  return once ? null : found;
}

// The real local.ts with one line changed back to a mistake that it once had, or could have
const FAULTS = [
  ["a deleted key comes back after the storage was cleared", "} else out = seen;", "} else out = last;"],
  ["the keys of an item keep the order of the other tab", 'put(seen, k, parse("", out[k]), true);', 'seen = { ...seen, [k]: parse("", out[k]) };'],
  ["a stored value that a tab has already is not noted", "last = { ...last, ...out };", "for (const k in out) if (text(out[k]) != text(seen[k])) last = { ...last, [k]: 1 };"],
  ["nothing inside a key is merged", "if (inside > 1 ||", "if (1 ||"],
  ["fields of one item are merged", "if (inside > 1 ||", "if ("],
  ["two tabs that count ids both keep their item", "1 + ids(seen, out) + ids(seen, store) - ids(seen, out, store) - ids(seen)", "1"],
];
async function faulty(line, mistake) {
  const { build } = await import("vite");
  const entry = path.resolve(HERE, "../../../src/persist/local.ts");
  const change = (code, id) => {
    if (id !== entry) return;
    if (code.split(line).length !== 2) throw new Error(`not once in local.ts any more, so change FAULTS: ${line}`);
    return code.replace(line, () => mistake);
  };
  const [{ output }] = await build({ configFile: false, logLevel: "error", plugins: [{ name: "fault", enforce: "pre", transform: change }], build: { write: false, lib: { entry, formats: ["es"] } } });
  return (await import(`data:text/javascript,${encodeURIComponent(output[0].code)}`)).persist;
}

const t0 = Date.now();
const { persist } = await load("persist-local.js");
const wrongBuilds = [];
if (process.argv.includes("--self-test")) for (const [name, line, mistake] of FAULTS) wrongBuilds.push([name, await faulty(line, mistake)]);
Object.assign(globalThis, browser);
globalThis.window = globalThis; // without it this would be a server, and there nothing is saved
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });

let failed = false;
const found = check(persist);
for (const name of KNOWN) if (!found.has(name)) found.set(name, []);
for (const [name, all] of found) {
  const news = !KNOWN.includes(name) || !all.length;
  failed ||= news && (all.length > 0 || !(process.env.SEED || process.env.RUNS));
  console.log(`${!news ? "known " : all.length ? "NEW   " : "GONE  "} ${name}: ${all.length} of ${3 * RUNS} programs`);
  if (news && all.length) show(persist, all[0], name);
}
for (const [name, wrong] of wrongBuilds) {
  const r = check(wrong, true);
  failed ||= !r;
  console.log(`${r ? "caught" : "MISSED"} ${name}${r ? `: ${r.name}` : ""}`);
  if (r) show(wrong, r.p, r.name);
}
console.log(`random-tabs: ${3 * RUNS} programs, ${failed ? "UNEXPECTED" : "as expected"}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(failed ? 1 : 0);

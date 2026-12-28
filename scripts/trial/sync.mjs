// node scripts/trial/sync.mjs [dist] [seconds] [setting ...]: do all sides have the same data in the end?
// Random programs with stores that follow each other through jods/live. A setting is a few words with + between them:
//   bus     2 or 3 sides, everybody hears everybody      server  a server with its own store, up to 5 pages that come and go
//   tabs    tabs of one browser, saved() in one localStorage
//   free    everybody changes everything. In the end everybody has what all changes give when they are made in their order,
//           worked out by a second implementation below     own  everybody has a part of its own: no change of it may be lost
//   any     messages arrive in any order                 break   connections break while messages are on their way
//   slow    changes are collected for long               chain   some pages are connected through other pages
//   restart the server writes to a file, falls over at any moment, and starts with the file
//   close   pages save too, are closed with changes that nobody heard of, and opened again
//   secret  some objects have a key that `check` refuses: nobody may ever send it
//   junk    spoiled messages arrive too: nothing may break, and in the end everybody still has the same data
// SEED=123 starts with that program. SHOW=1 prints the first one that is not right. SYNC=sync takes today's jods/sync (bus only).
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const [, , dist = "dist", seconds = 5, ...chosen] = process.argv, today = process.env.SYNC === "sync", at = (f) => pathToFileURL(resolve(dist, f)).href;
const settings = chosen.length ? chosen : ["bus+own+any", "bus+free+any+break", "bus+free+any+slow", "server+free+any+chain", "server+own+restart+any", "server+free+restart+close+any+chain", "server+own+restart+close+any", "tabs", "bus+free+any+break+secret", "server+free+restart+any+secret", "bus+free+any+junk", "server+free+restart+any+junk"];

// Timers that a program runs by hand, in any order, and a clock of its own
const timers = new Map(), later = globalThis.setTimeout; let ids = 0, clock = 0, me;
globalThis.setTimeout = (fn) => { const tab = me; timers.set(++ids, () => as(tab, fn)); return ids; };
globalThis.clearTimeout = (id) => timers.delete(id);
console.debug = console.warn = () => {};
// One localStorage for all tabs. me: the tab that runs now
let disk, tabs = [], wrote; const as = (tab, fn) => { const was = me; me = tab; try { return fn(); } finally { me = was; } };
globalThis.localStorage = { getItem: () => disk, setItem(_, text) { disk = text; wrote.push(text); for (const t of tabs) if (t !== me) t.news++; } };
globalThis.addEventListener = (type, fn) => type === "storage" && me.on.add(fn);
globalThis.removeEventListener = (type, fn) => me.on.delete(fn);
const { store, json } = await import(at("index.js")), { sync } = await import(at(today ? "sync.js" : "live.js")), { saved } = today ? {} : await import(at("live-saved.js"));

let seed, id, gone, hidden, spoiled;
const check = (path) => !path.includes("hidden"), without = (v) => (hidden ? JSON.parse(JSON.stringify(v, (k, x) => (k === "hidden" ? undefined : x))) : v);
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const int = (n) => Math.floor(rnd() * n), pick = (l) => l[int(l.length)], coin = (p = 0.5) => rnd() < p;
const tick = async () => { for (let i = 0; i < 6; i++) await null; };
const text = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x)); // the order of keys does not count

const start = () => ({ n: 0, text: "a", user: { name: "Pip", tags: ["a"], address: { city: "Oak" } }, map: { a: { v: 1 }, b: { v: 2, in: { x: 1 } } }, list: [1, 2, 3].map((id) => ({ id, t: "t" + id, done: false })), plain: [1, 2, 3], grid: [[0, 0], [0, 0]], nest: [{ id: "x", subs: [{ id: 1, n: 1 }, { id: 2, n: 2 }] }] });
const value = (deep = 2) => pick([() => int(5), () => "w" + int(9), () => coin(), () => null, () => (deep ? { v: value(deep - 1), w: int(3) } : 0), () => (deep ? [value(deep - 1), int(3)] : 1), () => (deep ? [{ id: ++id, n: value(deep - 1) }] : 2)])();
const listOp = (l, item, full) => {
  const n = l.length, i = int(n + 1), j = int(Math.max(n, 1));
  const ops = [() => l.push(item()), () => l.push(item()), () => l.unshift(item()), () => l.splice(i, 0, item(), item()), () => n && l.splice(j, 1), () => n && l.splice(j, 1), () => { if (n) l.splice(int(n), 0, l.splice(j, 1)[0]); }, () => { if (n > 1) { const a = l[0], b = l[j]; l[0] = b; l[j] = a; } }];
  if (full) ops.push(() => l.reverse(), () => l.sort((a, b) => (String(a.t) < String(b.t) ? 1 : -1)), () => (l.length = 0));
  pick(ops)();
};
const secret = (p) => (hidden && coin(p) ? { hidden: "secret" + int(9) } : {});
/** One change somewhere in `s` */
const change = (s) => {
  const row = (l) => { const r = l?.length && pick([...l]); return r && typeof r === "object" ? r : 0; }, key = () => pick(Object.keys(s.map).sort()) ?? "z";
  const item = () => ({ id: ++id, t: "t" + int(9), done: false, ...(coin(0.2) ? { subs: [{ id: 1, n: 0, ...secret(0.5) }] } : {}), ...secret(0.5) });
  const ops = [
    () => s.n++, () => (s.text = "x" + int(9)), () => s.user && (s.user.name = "n" + int(9)), () => s.user?.address && (s.user.address.city = "c" + int(9)), () => s.user?.tags?.push && listOp(s.user.tags, () => "t" + int(9)),
    () => s.map && (s.map["k" + int(4)] = { v: int(9) }), () => s.map && delete s.map[key()], () => { const x = s.map?.[key()]; if (x && typeof x === "object") x.v = value(1); },
    () => s.list?.push && listOp(s.list, item, coin(0.3)), () => s.list?.push && listOp(s.list, item), () => { const r = row(s.list); if (r) r.done = !r.done; }, () => { const r = row(s.list); if (r) r.t = "t" + int(9); }, () => { const r = row(s.list); if (r) { r.x = value(1); if (coin(0.2)) delete r.x; } },
    () => { if (s.list?.length) { const i = int(s.list.length); s.list[i] = { id: s.list[i]?.id ?? ++id, t: "new" + int(9) }; } },
    () => s.plain?.push && listOp(s.plain, () => int(9), true), () => { if (s.plain?.length) s.plain[int(s.plain.length)] = int(9); }, () => { const r = s.grid?.[int(2)]; if (r?.length) r[int(2)] = int(9); },
    () => { const r = row(s.nest); if (r?.subs?.push) listOp(r.subs, () => ({ id: ++id, n: int(9) })); }, () => { const r = row(s.nest), q = r && row(r.subs); if (q) q.n = int(99); }, () => s.nest?.push && listOp(s.nest, () => ({ id: "x" + ++id, subs: [{ id: 1, n: 1 }] })),
    () => (s["free" + int(3)] = value()), () => delete s["free" + int(3)],
    // a row is removed, and comes back later with its id, as after undo
    () => { if (s.list?.length) gone = JSON.stringify(s.list.splice(int(s.list.length), 1)[0]); }, () => { const x = gone && JSON.parse(gone); if (x?.id && s.list?.push && !s.list.some((y) => y?.id === x.id)) s.list.splice(int(s.list.length + 1), 0, x); },
    ...(hidden ? [() => Object.assign(pick([s, s.user, row(s.list)]) || {}, secret(1)), () => (s["free" + int(3)] = { in: [secret(1), { v: 1, ...secret(1) }] }), () => (s.user = { name: "new", ...secret(1), address: secret(1) })] : []),
    // whole parts are replaced, a list gets an item without an id, an item gets another id
    ...(coin(0.15) ? [() => (s.list = coin() ? [] : [item(), item()]), () => (s.map = {}), () => (s.user = { name: "new", tags: [], address: { city: "x" } }), () => delete s[pick(["user", "map", "list", "plain"])], () => (s.list = (s.list || []).filter((x) => x && !x.done)), () => s.list?.push && s.list.push(coin() ? { t: "no id" } : 5), () => { const r = row(s.list); if (r) r.id = ++id; }] : []),
  ];
  try { pick(ops)(); } catch (e) { if (!spoiled) throw e; } // it may meet nonsense that it was sent
};

/** What must come out: all changes of all messages, made one after the other in their order. It shares no code with jods/live */
const inOrder = (first, messages) => {
  const isObj = (x) => x && typeof x === "object", ops = new Map();
  const node = (v) => {
    if (!isObj(v)) return { v };
    if (!Array.isArray(v)) return { o: new Map(Object.entries(v).map(([k, x]) => [k, node(x)])) };
    const all = v.map((x) => x?.id);
    if (all.every((x) => x != null) && new Set(all).size === all.length) return { m: new Map(v.map((x, i) => [x.id, { n: node(x), at: [i, JSON.stringify([x.id])] }])) };
    return { l: v.map(node) };
  };
  const plain = (n) => n.o ? Object.fromEntries([...n.o].map(([k, x]) => [k, plain(x)])) : n.l ? n.l.map(plain) : n.m ? [...n.m.values()].sort((a, b) => a.at[0] - b.at[0] || (a.at[1] < b.at[1] ? -1 : 1)).map((x) => plain(x.n)) : n.v;
  for (const m of messages) for (const op of JSON.parse(m).ops) ops.set(JSON.stringify(op.slice(0, 3)), op);
  const root = node(first);
  for (const [, , path, value, position] of [...ops.values()].sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1))) {
    let at = root; const last = path.at(-1);
    for (const s of path.slice(0, -1)) at = Array.isArray(s) ? at?.m?.get(s[0])?.n : typeof s === "number" ? at?.l?.[s] : at?.o?.get(s);
    if (Array.isArray(last)) {
      const l = at?.m;
      if (!l) continue;
      if (last[1] === 0) { if (l.has(last[0])) l.get(last[0]).at[0] = value; }
      else if (value === undefined) l.delete(last[0]);
      else l.set(last[0], { n: node(value), at: [position, JSON.stringify([last[0]])] });
    } else if (typeof last === "number") { if (at?.l && last < at.l.length) at.l[last] = node(value); }
    else if (at?.o) value === undefined ? at.o.delete(last) : at.o.set(last, node(value));
  }
  return plain(root);
};

/** The same message with something wrong in it, or no message at all */
const junk = () => pick([null, 0, -1, 5, "", "x", "9", true, 1e300, [], {}, [1], [[7]], [7, 0], { id: 1 }, ["__proto__"], ["list", [1]], [{ id: 1 }, { id: 1 }], [{ id: 1 }, { id: 2 }]]);
const spoil = (t) => {
  const m = JSON.parse(t), i = int(m.ops.length), op = m.ops[i];
  if (!op || coin(0.1)) return pick([() => "x", () => JSON.stringify(junk()), () => JSON.stringify({ hi: 1, ops: junk() })])();
  pick([() => (op[0] = junk()), () => (op[2] = junk()), () => (op[2][int(op[2].length + 1)] = junk()), () => op[2].splice(int(op[2].length), 1), () => (op[3] = junk()), () => op.splice(3), () => (op[4] = int(9)), () => (m.ops[i] = junk())])();
  op[1] = "junk" + ++spoiled; // two changes with one number and one name would be different ones for everybody
  return JSON.stringify(m);
};
const timer = () => { const all = [...timers.keys()]; if (!all.length) return false; const id = pick(all), fn = timers.get(id); timers.delete(id); fn(); return true; };
/** Lets everything arrive */
const quiet = async (deliver, waits) => { for (let i = 0; i < 6000; i++) { await tick(); if (!deliver() && !timer()) { await tick(); if (!timers.size && !waits()) return; } } throw Error("never quiet"); };
const compare = (sides, want) => { for (const [name, got] of sides) if (text(got) !== want) return { side: name, got: text(got), want }; };

const bus = async (has) => {
  const n = 2 + int(2), first = start(), queues = new Map(), log = [], errors = [];
  if (has.own) for (let i = 0; i < 3; i++) first["p" + i] = start();
  const sides = Array.from({ length: n }, (_, i) => {
    const on = { message: new Set(), open: new Set(), close: new Set(), error: new Set() }, side = { i, on, s: store(structuredClone(first)) };
    side.link = { readyState: 1, send(t) { if (side.link.readyState !== 1) throw Error("closed"); log.push(t); for (const o of sides) if (o !== side && o.link.readyState === 1) { const k = i + ">" + o.i; (queues.get(k) || queues.set(k, []).get(k)).push(t); } }, addEventListener: (t, f) => on[t]?.add(f), removeEventListener: (t, f) => on[t]?.delete(f) };
    return side;
  });
  for (const s of sides) sync(s.link, s.s, { throttleMs: 1, onError: (e) => errors.push(e), ...(has.secret && { check }) });
  const deliver = () => { const full = [...queues].filter(([, q]) => q.length); if (!full.length) return false; const [k, q] = pick(full), t = q.splice(has.any ? int(q.length) : 0, 1)[0]; const hear = (data) => sides[+k.split(">")[1]].on.message.forEach((f) => f({ data })); if (has.junk && coin(0.2)) hear(spoil(t)); hear(t); return true; };
  const down = (s) => { s.link.readyState = 3; for (const [k, q] of queues) if (k.endsWith(">" + s.i)) q.length = 0; s.on.close.forEach((f) => f({})); };
  const open = (s) => { s.link.readyState = 1; s.on.open.forEach((f) => f({})); };
  const calm = () => quiet(deliver, () => [...queues.values()].some((q) => q.length));
  await calm();
  for (let k = 4 + int(14); k--; ) {
    const s = pick(sides);
    for (let c = 1 + int(3); c--; ) change(has.own ? s.s["p" + s.i] : s.s);
    if (coin(0.7)) await tick();
    if (has.break && coin(0.15)) { const o = pick(sides); o.link.readyState === 1 ? down(o) : open(o); }
    for (let q = int(has.slow ? 2 : 4); q--; ) { coin(has.slow ? 0.05 : 0.3) ? timer() : deliver(); if (coin()) await tick(); }
  }
  for (const s of sides) if (s.link.readyState !== 1) open(s);
  await calm();
  if (has.junk) { has.junk = false; for (const s of sides) { down(s); open(s); } await calm(); return compare(sides.map((o) => ["side " + o.i, json(o.s)]), text(json(sides[0].s))); }
  if (errors.length) throw errors[0];
  if (log.some((t) => t.includes("secret"))) return { sent: log.find((t) => t.includes("secret")) };
  if (has.own) { for (const w of sides) { const bad = compare(sides.map((o) => ["side " + o.i, json(o.s)["p" + w.i]]), text(json(w.s)["p" + w.i])); if (bad) return bad; } return; }
  return compare(sides.map((o) => ["side " + o.i, without(json(o.s))]), text(today ? json(sides[0].s) : inOrder(first, log)));
};

const server = async (has) => {
  const log = [], pipes = new Set(), errors = [], pages = [], truth = {}, data = start(), files = [];
  if (has.own) for (let i = 0; i < 6; i++) (data["p" + i] = start()), (truth["p" + i] = start());
  const file = (lines) => ({ readyState: 1, send(t) { if (JSON.parse(t).hi) lines.length = 0; lines.push(t); }, addEventListener(type, hear) { if (type === "message") for (const data of [...lines]) hear({ data }); }, removeEventListener() {} });
  const pipe = () => { // the two ends of a connection
    const ends = [0, 1].map(() => ({ on: { message: new Set(), open: new Set() }, inbox: [], readyState: 1 }));
    ends.forEach((e, i) => { const o = ends[1 - i]; e.link = { get readyState() { return e.readyState; }, send(t) { if (e.readyState !== 1) throw Error("closed"); if (o.readyState === 1) o.inbox.push(t); }, addEventListener: (t, f) => e.on[t]?.add(f), removeEventListener: (t, f) => e.on[t]?.delete(f) }; });
    pipes.add(ends);
    return ends;
  };
  const join = (s, link, more = {}) => sync(link, s, { throttleMs: 1, onError: (e) => errors.push(e), ...(has.secret && { check }), ...more });
  const boot = (more = {}) => { const it = { s: store({ ...structuredClone(data), ...more }) }; if (has.restart) join(it.s, (it.file = file(files)), { source: true }); return it; };
  let main = boot();
  const connect = (p) => { const [a, b] = pipe(); p.ends = [a, b]; p.up = has.chain && pages.length > 1 && p.i ? pages[int(p.i)] : main; p.stop = join(p.s, a.link); p.other = join(p.up.s, b.link, p.up === main && !has.restart ? { source: true } : {}); p.on = true; };
  const cut = (p, stop = coin()) => { p.on = false; for (const e of p.ends) { e.readyState = 3; e.inbox.length = 0; } if (stop) { p.stop(); p.other(); p.ends = null; } };
  const back = (p) => { if (!p.ends || p.up.gone || coin(0.3)) { if (p.ends) { p.stop(); p.other(); } connect(p); } else { p.on = true; for (const e of p.ends) e.readyState = 1; for (const e of coin() ? [...p.ends] : [...p.ends].reverse()) e.on.open.forEach((f) => f({})); } };
  const deliver = () => { const full = [...pipes].flat().filter((e) => e.inbox.length); if (!full.length) return false; const e = pick(full), t = e.inbox.splice(has.any ? int(e.inbox.length) : 0, 1)[0]; log.push(t); const hear = (data) => e.on.message.forEach((f) => f({ data })); if (has.junk && coin(0.2)) hear(spoil(t)); hear(t); return true; };
  const calm = () => quiet(deliver, () => [...pipes].flat().some((e) => e.inbox.length));
  const load = (p) => { p.s = store(coin() ? {} : { n: 0, list: [] }); if (has.close) p.close = join(p.s, file(p.lines)); };
  const enter = () => { const p = { i: pages.length, lines: [] }; load(p); pages.push(p); connect(p); };
  const own = (p) => { const key = "p" + p.i; if (!p.s[key]) return; const was = [seed, id]; change(p.s[key]); [seed, id] = was; change(truth[key]); };
  enter(); enter(); await calm();
  for (let k = 6 + int(16); k--; ) {
    const p = pick(pages);
    for (let c = 1 + int(3); c--; ) has.own ? own(p) : change(coin(0.1) ? main.s : p.s);
    await tick(); // a connection never delivers in the same turn
    if (coin(0.15)) p.on ? cut(p) : back(p);
    if (coin(0.1) && pages.length < 5) { enter(); if (has.own) await calm(); }
    if (has.close && coin(0.2)) { const q = pick(pages); for (const r of pages) if (r === q || r.up === q) r.ends && cut(r, true); if (has.own && coin(0.6)) own(q); q.close(); load(q); if (coin()) back(q); }
    if (has.restart && coin(0.12)) { // it falls over, and a new version of it with one more key starts. What it changed itself and nobody has heard of is gone
      for (const q of pages) if (q.on) cut(q);
      main.gone = true; main.file.readyState = 3; main = boot(has.own ? {} : { ["later" + k]: [{ id: 1 }] });
      for (const q of pages) if (coin(0.7)) back(q);
    }
    for (let q = int(5); q--; ) { coin(0.3) ? timer() : deliver(); await tick(); }
  }
  for (const p of pages) if (!p.on) back(p);
  await calm();
  if (has.junk) { has.junk = false; for (const p of pages) { cut(p); back(p); } await calm(); return compare(pages.map((p) => ["page " + p.i, json(p.s)]), text(json(main.s))); }
  if (errors.length) throw errors[0];
  if (log.some((t) => t.includes("secret"))) return { sent: log.find((t) => t.includes("secret")) };
  const see = (s) => { const all = without(json(s)); return has.own ? Object.fromEntries(pages.map((p) => ["p" + p.i, all["p" + p.i]])) : all; };
  return compare([["server", see(main.s)], ...pages.map((p) => ["page " + p.i, see(p.s)])], text(has.own ? Object.fromEntries(pages.map((p) => ["p" + p.i, truth["p" + p.i]])) : inOrder({}, log)));
};

const browser = async () => {
  disk = null; tabs = []; wrote = []; const errors = [], first = start();
  const open = () => { const t = { on: new Set(), news: 0, s: store(structuredClone(first)) }; tabs.push(t); as(t, () => (t.stop = sync(saved("k"), t.s, { throttleMs: 1, onError: (e) => errors.push(e) }))); };
  const hear = () => { const t = pick(tabs.filter((t) => t.news)); if (!t) return false; t.news--; as(t, () => t.on.forEach((f) => f({}))); return true; };
  open(); if (coin()) open();
  for (let k = 6 + int(20); k--; ) {
    if (tabs.length) { const t = pick(tabs); as(t, () => { for (let c = 1 + int(3); c--; ) change(t.s); }); if (coin(0.7)) await tick(); }
    if (coin(0.15) && tabs.length < 4) open();
    if (coin(0.12) && tabs.length) { const t = pick(tabs); as(t, t.stop); tabs.splice(tabs.indexOf(t), 1); }
    for (let q = int(5); q--; ) { coin() ? timer() : hear(); await tick(); }
  }
  if (!tabs.length) open();
  await quiet(hear, () => tabs.some((t) => t.news));
  open(); // a new tab has only what is saved
  if (errors.length) throw errors[0];
  return compare(tabs.map((t, i) => [i === tabs.length - 1 ? "a new tab" : "tab " + i, json(t.s)]), text(inOrder(first, wrote.flatMap((x) => x.split("\n").filter(Boolean)))));
};

let all = 0, wrong = 0;
for (const setting of settings) {
  const words = setting.split("+"), has = Object.fromEntries(words.map((w) => [w, true])), program = { bus, server, tabs: browser }[words[0]], end = performance.now() + seconds * 1e3; let n = 0, bad = 0, first;
  for (let k = +(process.env.SEED || 1); performance.now() < end; k++, n++) {
    seed = k; id = 100; gone = spoiled = 0; hidden = has.secret; timers.clear(); clock = 1.7e12; Date.now = () => (clock += rnd() < 0.2 ? 1 : 0); // many changes in one millisecond
    let r; try { r = await program({ ...has }); } catch (e) { r = { error: e.stack.slice(0, 600) }; }
    if (r) { bad++; first ||= { program: k, ...r }; }
  }
  all += n; wrong += bad; console.log(`${setting}: ${n} programs, ${bad} not right${bad ? ` (${((bad / n) * 100).toFixed(1)}%), the first is ${first.program}` : ""}`); if (bad && process.env.SHOW) console.log(first);
}
console.log(`${all} programs, ${wrong} not right`); later(() => process.exit(wrong ? 1 : 0), 0);

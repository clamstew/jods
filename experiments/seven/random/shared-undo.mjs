// node shared.mjs [seconds] [mode ...]: random programs with up to 3 people who write, undo and redo in one shared store.
//   same   everybody writes everywhere: all end with the same data, and the tree says what the store shows
//   own    everybody has a part of the data: undo of all gives the start of my part and nothing else, redo of all brings it back
//   one    one person: undo() and redo() against a list of JSON texts
//   mark   the test writes down who changed each value last, as this side saw it: undo() and redo() never change a value of somebody else
import { store, onUpdate, history, record, build, flush } from "./jods.mjs" // made by bundle.mjs;
const [, , seconds = 10, ...chosen] = process.argv, modes = chosen.length ? chosen : ["same", "own", "one", "mark"];
let seed, clock = 1.8e12, id; Date.now = () => (clock += 1);
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const int = (n) => Math.floor(rnd() * n), pick = (l) => l[int(l.length)], coin = (p = 0.5) => rnd() < p;
const norm = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const start = () => ({ n: 0, text: "a", user: { name: "Pip", tags: ["a"], address: { city: "Oak" } }, map: { a: { v: 1 }, b: { v: 2, in: { x: 1 } } }, list: [1, 2, 3, 4].map((id) => ({ id, t: "t" + id, done: false })), plain: [1, 2, 3], grid: [[0, 0], [0, 0]], nest: [{ id: "x", subs: [{ id: 1, n: 1 }, { id: 2, n: 2 }] }], sel: null });
let val; // makes a new value
const listOp = (l, item) => { const n = l.length, i = int(n + 1), j = int(Math.max(n, 1));
  pick([() => l.push(item()), () => l.unshift(item()), () => l.splice(i, 0, item(), item()), () => n && l.splice(j, 1), () => n && l.splice(j, 1), () => { if (n) l.splice(int(n), 0, l.splice(j, 1)[0]); }, () => { if (n > 1) { const a = l[0], b = l[j]; l[0] = b; l[j] = a; } }, () => coin(0.3) && l.reverse(), () => coin(0.2) && (l.length = 0)])(); };
const change = (s, big) => {
  const row = (l) => { const r = l?.length && pick([...l]); return r && typeof r === "object" ? r : 0; }, key = () => pick(Object.keys(s.map || { z: 1 }).sort()) ?? "z", item = () => ({ id: ++id, t: val(), done: false, ...(coin(0.2) ? { subs: [{ id: 1, n: 0 }] } : {}) });
  const ops = [() => (s.n = val()), () => (s.text = val()), () => s.user && (s.user.name = val()), () => s.user?.address && (s.user.address.city = val()), () => s.map && (s.map["k" + int(4)] = { v: val() }), () => s.map && delete s.map[key()], () => { const x = s.map?.[key()]; if (x && typeof x === "object") x.v = val(); },
    () => s.list?.push && listOp(s.list, item), () => s.list?.push && listOp(s.list, item), () => { const r = row(s.list); if (r) r.done = val(); }, () => { const r = row(s.list); if (r) r.t = val(); }, () => { const r = row(s.list); if (r) { r.x = val(); if (coin(0.2)) delete r.x; } }, () => { const r = row(s.nest), q = r && row(r.subs); if (q) q.n = val(); }, () => { const r = row(s.nest); if (r?.subs?.push) listOp(r.subs, () => ({ id: ++id, n: val() })); },
    ...(big ? [() => s.user?.tags?.push && listOp(s.user.tags, val), () => s.plain?.push && listOp(s.plain, val), () => { const r = s.grid?.[int(2)]; if (r?.length) r[int(2)] = val(); }, () => (s["free" + int(3)] = pick([val, () => ({ v: val(), w: { x: val() } }), () => [val(), { id: ++id, n: val() }], () => null])()), () => delete s["free" + int(3)],
      () => { if (s.list?.length) { const i = int(s.list.length), r = s.list[i]; s.list[i] = coin() ? { ...r, t: val() } : { id: r?.id ?? ++id, t: val() }; } }, () => (s.sel = coin(0.3) ? null : row(s.list) || null), () => s.sel && (s.sel.t = val()), () => (s.list = (s.list || []).filter((x) => x && !x.done)), () => (s.user = { name: val(), tags: [], address: { city: val() } }), () => coin(0.2) && delete s[pick(["user", "map", "list", "plain"])], () => coin(0.2) && s.list?.push && s.list.push(coin() ? { t: "no id" } : 5), () => { if (coin(0.2)) { const r = row(s.list); if (r) r.id = ++id; } }] : []) ];
  pick(ops)();
};
const LOG = process.env.LOG, say = (...x) => LOG && console.log(...x);
const wrongs = {}; let programs = 0, undos = 0, told = 0;
const bad = (what, info) => { wrongs[what] = (wrongs[what] || 0) + 1; if (told < +(process.env.SHOW || 1)) { told++; console.log(what, "seed", first, info); } throw what; };
let first;
const run = async (mode) => {
  id = 100; let c = 0, who = ""; val = () => who + "-" + ++c;
  const n = mode === "one" ? 1 : 2 + int(2), begin = mode === "own" ? Object.fromEntries([0, 1, 2].map((i) => ["p" + i, start()])) : start(), pipes = new Map(), any = coin();
  const sides = Array.from({ length: n }, (_, i) => { const s = store(structuredClone(begin)), r = record(s); return { i, s, r, h: history(s, { maxEntries: 1000 }), mine: () => (mode === "own" ? s["p" + i] : s), by: new Map(), at: new Map(), was: new Map() }; }); // was: what was gone. It can come back, with what was changed in it while nobody saw it: then the test does not know who it was

  // who changed what: compares what this side shows with what it showed before
  const mark = (a, who, check) => { const now = leaves(JSON.parse(norm(a.s))); for (const [p] of a.at) if (!now.has(p)) a.was.set(p, 1); for (const [p, v] of now) if (!a.at.has(p) && a.was.has(p)) a.by.delete(p); else if (a.at.get(p) !== v) { if (check && a.at.has(p) && a.by.has(p) && a.by.get(p) !== a.i) bad("mark: changed a value of somebody else", p + ": " + a.at.get(p) + " is " + v); a.by.set(p, who); } a.at = now; };
  const send = (a) => { flush(); a.r.collect(); const ops = JSON.stringify(a.r.queue.splice(0)); if (ops !== "[]") for (const b of sides) if (b !== a) { const k = a.i + ">" + b.i; (pipes.get(k) || pipes.set(k, []).get(k)).push(ops); } };
  const deliver = () => { const full = [...pipes].filter(([, q]) => q.length); if (!full.length) return false; const [k, q] = pick(full); const to = sides[+k.split(">")[1]]; if (mode === "mark") mark(to, to.i); to.r.take(JSON.parse(q.splice(any ? int(q.length) : 0, 1)[0])); if (mode === "mark") mark(to, -1); say(k, "arrives", "\n     ", norm(to.s)); return true; };
  const right = (a, when) => { flush(); a.r.collect(); const x = norm(a.s), y = norm(build(a.r.root, a.r.first)); if (x !== y) bad("the store shows something else than the tree, " + when, "\n store " + x + "\n tree  " + y); };
  const model = [norm(sides[0].s)]; let at = 0;
  function leaves(v, path = [], out = new Map()) { if (v && typeof v === "object") { if (Array.isArray(v)) v.forEach((x, i) => leaves(x, [...path, x?.id !== undefined ? "#" + x.id : i], out)); else for (const k in v) leaves(v[k], [...path, k], out); } else out.set(path.join("/"), v); return out; };
  const doUndo = (a) => { const { h } = a, k = int(5), can = h.canUndo; undos++;
    if (mode === "one") { flush(); if (k < 3) { h.undo(); at = Math.max(0, at - 1); } else { h.redo(); at = Math.min(model.length - 1, at + 1); } if (norm(a.s) !== model[at]) bad("one: not the state of that step", "\n is  " + norm(a.s) + "\n not " + model[at]); return; }
    if (k < 3) { const was = norm(a.s); h.undo(); const then = norm(a.s); if (coin(0.4) && can) { h.redo(); if (then !== was && norm(a.s) !== was) bad("undo and redo is not where it was", "\n was  " + was + "\n then " + then + "\n is   " + norm(a.s)); if (coin()) h.undo(); } } else h.redo();
  };
  for (let k = 6 + int(20); k--; ) {
    const a = pick(sides); who = String(a.i);
    if (coin(0.65)) { const q0 = a.r.queue.length; for (let q = 1 + int(3); q--; ) change(a.mine(), mode !== "mark"); flush(); say(a.i, "writes", JSON.stringify(a.r.queue.slice(q0)), "\n     ", norm(a.s)); if (mode === "one") { const now = norm(a.s); if (now !== model[at]) { model.length = ++at; model.push(now); } } } else { const q0 = a.r.queue.length; if (mode === "mark") mark(a, a.i); doUndo(a); if (mode === "mark") mark(a, a.i, 1); say(a.i, "undo/redo", a.h.currentIndex + " of " + a.h.length, JSON.stringify(a.r.queue.slice(q0)), "\n     ", norm(a.s)); }
    if (coin(0.15)) right(a, "in between");
    if (coin(0.6)) send(a); for (let q = int(4); q--; ) deliver();
  }
  for (const a of sides) send(a); while (deliver());
  for (const a of sides) right(a, "in the end");
  const end = norm(sides[0].s); for (const a of sides) if (norm(a.s) !== end) bad("two sides end different", "\n 0 " + end + "\n " + a.i + " " + norm(a.s));
  if (mode === "own") for (const a of sides) { const was = norm(a.s), h = a.h, len = h.length, i = h.currentIndex; const b = JSON.parse(was); h.travelTo(0); const s = JSON.parse(norm(a.s)); if (h.canUndo) bad("own: canUndo after all is undone", ""); for (const k in begin) if (norm(s[k]) !== norm(k === "p" + a.i ? begin[k] : b[k])) bad("own: all undone, " + (k === "p" + a.i ? "my part is not the start" : "the part of somebody else changed"), "\n is  " + norm(s[k]) + "\n not " + norm(k === "p" + a.i ? begin[k] : b[k])); h.travelTo(i); if (norm(a.s) !== was) bad("own: all made again, but not as it was", "\n is  " + norm(a.s) + "\n not " + was); send(a); }
  while (deliver()); const last = norm(sides[0].s); for (const a of sides) if (norm(a.s) !== last) bad("two sides end different after travelTo()", "\n 0 " + last + "\n " + a.i + " " + norm(a.s));
};
const stop = performance.now() + seconds * 1000, from = +(process.env.SEED || 1);
for (let k = from; performance.now() < stop; k++) { for (const mode of modes) { first = k + " " + mode; seed = k * 7919; programs++; try { await run(mode); } catch (e) { if (typeof e !== "string") { try { bad("error: " + e.message, e.stack.split("\n").slice(0, 7).join("\n")); } catch {} } } } if (process.env.SEED) break; }
console.log(`${programs} programs, ${undos} times undo or redo, wrong:`, wrongs);

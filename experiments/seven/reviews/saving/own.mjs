// node own.mjs [seconds] [mode ...]: undo in several tabs that all work in the same lists, but each on rows, tags and keys of its own.
//
//   small   jods/persist       live   jods/live, only on the device       both   jods/live with a server, tabs in two browsers, offline now and then
//
// The model: for each tab a list of the states that its own part had. Undo goes back in it, redo forward. What the others did stays as it is.
// Nobody waits for anybody: messages arrive late, and what a tab does then is on top of what it sees. As the parts are apart, that changes nothing in the model.
// REPLACE=1: people also write rows = rows.filter(…), rows = rows.map(…) and user = { ...user, … }. SEED=<n> repeats one program, LOG=1 prints it
import { store, json, flush, history, onUpdate, persist, small, sync, serve } from "./jods.mjs";
const [, , seconds = 10, ...chosen] = process.argv, modes = chosen.length ? chosen : ["small", "live", "both"], REPLACE = +(process.env.REPLACE ?? 1);
const LOG = process.env.LOG, say = (...x) => LOG && console.log(...x);
globalThis.document ??= {};
let me; // who runs now
globalThis.addEventListener = (type, fn) => me.on.push([type, fn]);
globalThis.removeEventListener = (type, fn) => { me.on = me.on.filter((x) => x[1] !== fn); };
let timers = []; globalThis.setTimeout = (fn, ms) => { const t = { fn, me }; timers.push(t); return t; }; globalThis.setInterval = () => 0; globalThis.clearTimeout = (t) => { timers = timers.filter((x) => x !== t); }; globalThis.clearInterval = () => {};
const errors = []; console.error = (...x) => errors.push(x.map((e) => e?.stack || e).join(" "));
let clock = 1.8e12; Date.now = () => (clock += 3);
let seed = 1;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const int = (n) => Math.floor(rnd() * n), pick = (l) => l[int(l.length)], coin = (p = 0.5) => rnd() < p;
const norm = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
Math.random = (() => { let s = 7; return () => ((s = (s * 48271) % 2147483647) / 2147483647); })();
const as = (t, fn) => { const was = me; me = t; try { const out = fn(); flush(); return out; } finally { me = was; } };

const device = () => {
  const data = new Map(), d = { data, tabs: [] };
  d.storage = (t) => ({
    get length() { return data.size; }, key: (i) => [...data.keys()][i] ?? null, getItem: (k) => data.get(k) ?? null,
    setItem(k, v) { const old = data.get(k); data.set(k, v); if (old !== v) for (const o of d.tabs) if (o !== t) o.news.push([k, v]); },
    removeItem(k) { if (data.delete(k)) for (const o of d.tabs) if (o !== t) o.news.push([k, null]); },
  });
  return d;
};
const start = () => ({ user: { name: "Ann" }, rows: [{ id: "z1", t: "one", tags: [] }, { id: "z2", t: "two", tags: ["q"] }], tags: ["z"], map: {}, deep: { list: [{ id: "z", subs: [] }] } });
/** The part of one tab, by the letter that all its names begin with */
const part = (s, a) => ({ user: s.user?.[a], rows: s.rows.filter((r) => String(r.id)[0] === a).sort((x, y) => (x.id < y.id ? -1 : 1)), tags: s.tags.filter((t) => t[0] === a).sort(), map: Object.fromEntries(Object.entries(s.map).filter(([k]) => k[0] === a)), subs: s.deep.list[0].subs.filter((r) => r.id[0] === a).sort((x, y) => (x.id < y.id ? -1 : 1)) });
let n = 0;
/** One thing that somebody does with its own part */
const act = (s, a) => {
  const mine = s.rows.filter((r) => String(r.id)[0] === a), r = mine[int(mine.length || 1)], at = s.rows.indexOf(r), v = "v" + ++n, fresh = { id: a + ++n, t: v, tags: coin(0.3) ? [a + "t" + n] : [] }, place = int(s.rows.length + 1), tag = a + "t" + ++n, k = a + int(3), subs = s.deep.list[0].subs, own = subs.filter((x) => x.id[0] === a), sub = own[int(own.length || 1)];
  const all = [
    ["push", () => s.rows.push(fresh)], ["insert", () => s.rows.splice(place, 0, fresh)],
    ["user." + a, () => (s.user[a] = v)], ["tags.push", () => s.tags.push(tag)], ["map." + k, () => (s.map[k] = { v })], ["delete map." + k, () => delete s.map[k]], ["map.v", () => s.map[k] && (s.map[k].v = v)],
    ["sub.push", () => subs.push({ id: a + ++n, n: v })], ["sub.n", () => sub && (sub.n = v)], ["sub out", () => sub && subs.splice(subs.indexOf(sub), 1)],
    ["several", () => { s.rows.push(fresh); s.user[a] = v; s.tags.push(tag); }],
    ...(r ? [["t", () => (r.t = v)], ["t", () => (r.t = v)], ["splice out", () => s.rows.splice(at, 1)], ["row.tags", () => r.tags.push(tag)], ["row.key", () => (r.key = v)], ["no row.key", () => delete r.key], ["move", () => s.rows.splice(Math.min(place, s.rows.length - 1), 0, s.rows.splice(at, 1)[0])], ["out and another in", () => { s.rows.splice(at, 1, fresh); }]] : []),
    ["tag out", () => { const i = s.tags.findIndex((t) => t[0] === a); if (i >= 0) s.tags.splice(i, 1); }],
    ...(REPLACE ? [["rows = [...rows, new]", () => (s.rows = [...s.rows, fresh])], ["user = { ...user }", () => (s.user = { ...s.user, [a]: v })], ["map = { ...map }", () => (s.map = { ...s.map, [k]: { v } })], ["tags = [...tags, new]", () => (s.tags = [...s.tags, tag])],
      ...(r ? [["rows = rows.filter()", () => (s.rows = s.rows.filter((x) => x.id !== r.id))], ["rows = rows.map()", () => (s.rows = s.rows.map((x) => (x.id === r.id ? { ...x, t: v } : x)))], ["rows[i] = { ...row }", () => (s.rows[at] = { ...r, t: v })]] : [])] : []),
  ];
  const [name, fn] = pick(all);
  fn();
  return name;
};
const wrongs = {}; let programs = 0, steps = 0, undos = 0, told = 0, title;
const bad = (what, info = "") => { wrongs[what] = (wrongs[what] || 0) + 1; if (told < +(process.env.SHOW || 1)) { told++; console.log(what, "\n seed", title, info); } throw what; };
const wire = (t) => { const end = () => ({ on: {}, q: [], readyState: 1, addEventListener(type, fn) { (this.on[type] ||= []).push(fn); }, removeEventListener() {}, close() { this.readyState = 3; } }); const a = end(), b = end(); a.send = (x) => b.q.push(x); b.send = (x) => a.q.push(x); return { a, b, t }; };

const run = (mode) => {
  seed = +title.split(" ")[0] * 7919; n = 0; errors.length = 0; timers = [];
  const save = mode === "small" ? small : persist, devices = mode === "both" ? [device(), device()] : [device()], tabs = [], letters = "abcdefghijklmnopqrstuvwxy".split(""), models = new Map(), host = { on: [], name: "server" };
  let wires = [];
  const server = mode === "both" && store(start());
  /** Something that is on its way arrives. False if there is nothing */
  const deliver = () => {
    const ways = tabs.filter((t) => t.news.length).map((t) => () => { const [key, newValue] = t.news.shift(); as(t, () => [...t.on].forEach(([type, fn]) => type === "storage" && fn({ key, newValue, storageArea: t.storage }))); });
    for (const w of wires) { if (w.a.q.length) ways.push(() => { const data = w.a.q.shift(); as(w.t, () => (w.a.on.message || []).forEach((fn) => fn({ data }))); }); if (w.b.q.length) ways.push(() => { const data = w.b.q.shift(); as(host, () => (w.b.on.message || []).forEach((fn) => fn({ data }))); }); }
    if (!ways.length) return false;
    pick(ways)();
    return true;
  };
  const open = (d) => {
    const a = letters.shift(), t = { d, news: [], on: [], name: a, a, wait: [] };
    t.storage = d.storage(t); d.tabs.push(t); tabs.push(t);
    as(t, () => { t.s = store(start()); if (coin()) t.h = history(t.s, { maxEntries: 1000 }); t.save = save(t.s, "app", t.storage); t.h ||= history(t.s, { maxEntries: 1000 }); });
    if (server && coin(0.8)) join(t);
    models.set(a, { all: [norm(part(json(t.s), a))], at: 0 });
    say(a, "opens");
  };
  const join = (t) => { as(t, () => { t.sync = sync(t.s, () => { if (t.offline) return wire(t).a; const w = (t.wire = wire(t)); wires.push(w); as(host, () => serve(server, w.b)); return w.a; }); }); };
  const cut = (t) => { const w = t.wire; if (!w) return; wires = wires.filter((x) => x !== w); t.wire = 0; t.offline = 1; as(host, () => (w.b.on.close || []).forEach((fn) => fn({}))); as(t, () => (w.a.on.close || []).forEach((fn) => fn({}))); };
  const again = (t) => { t.offline = 0; for (const x of timers.filter((x) => x.me === t)) { timers = timers.filter((y) => y !== x); as(t, x.fn); } };
  const close = (t) => { say(t.name, "closes"); as(t, () => { t.save(); t.sync?.(); t.h.destroy(); }); if (t.wire) { const w = t.wire; wires = wires.filter((x) => x !== w); as(host, () => (w.b.on.close || []).forEach((fn) => fn({}))); } t.d.tabs = t.d.tabs.filter((x) => x !== t); tabs.splice(tabs.indexOf(t), 1); };
  /** Each tab shows its own part as it left it, at any time */
  const mine = (t, when) => { const m = models.get(t.a), is = norm(part(json(t.s), t.a)); if (errors.length) bad("an error: " + errors[0].split("\n")[0], "\n " + when + "\n" + errors[0]); if (is !== m.all[m.at]) bad("a tab does not show its own part as it left it", `\n ${t.name}: ${when}\n is  ${is}\n not ${m.all[m.at]}\n all ${norm(json(t.s))}`); };
  const quiet = (when) => {
    for (let k = 0; deliver(); k++) if (k > 5000) bad("it never ends", when);
    for (const t of tabs) for (const [a, m] of models) { if (t.d !== tabs[0].d && tabs.some((x) => x.a === a && x.offline)) continue; if (tabs.some((x) => x.d !== t.d) && [t, ...tabs.filter((x) => x.a === a)].some((x) => server && (x.offline || !x.sync)) && !t.d.tabs.some((x) => x.a === a)) continue; if (!tabs.some((x) => x.a === a) && server) continue; const is = norm(part(json(t.s), a)); if (is !== m.all[m.at]) bad(t.a === a ? "a tab does not show its own part as it left it, in the end" : "a tab shows another part of somebody else", `\n ${t.name} shows the part of ${a}: ${when}\n is  ${is}\n not ${m.all[m.at]}`); }
  };
  for (let i = 1 + int(3); i--; ) open(pick(devices));
  for (let i = 5 + int(30); i--; ) {
    steps++;
    const t = pick(tabs), what = int(24), m = models.get(t.a);
    if (what === 0 && tabs.length < 5) open(pick(devices));
    else if (what === 1 && tabs.length > 1) { if (server) { if (t.offline) continue; } close(t); }
    else if (what === 2) { quiet("in between"); say("all have heard"); }
    else if (what === 3 && t.sync && !t.offline) { cut(t); say(t.name, "is offline"); }
    else if (what === 4 && t.offline) { again(t); say(t.name, "is online"); }
    else if (what === 5 && server && !t.sync) { join(t); say(t.name, "shares it from now on"); }
    else if (what < 14) { let name; const had = as(t, () => t.h.currentIndex); as(t, () => (name = act(t.s, t.a))); const is = norm(part(json(t.s), t.a)); if (is !== m.all[m.at]) { m.all.length = ++m.at; m.all.push(is); } else if (as(t, () => t.h.currentIndex) !== had) { m.move = 1; m.all.length = ++m.at; m.all.push(is); } say(t.name, name, is, t.h.currentIndex + "/" + t.h.length); if (t.h.currentIndex !== m.at || t.h.length !== m.all.length - 1) bad("not one step for one turn", `\n ${t.name} ${name}: ${t.h.currentIndex}/${t.h.length}, not ${m.at}/${m.all.length - 1}`); }
    else if (what < 21) { undos++; const un = coin(0.65); as(t, () => (un ? t.h.undo() : t.h.redo())); m.at = un ? Math.max(0, m.at - 1) : Math.min(m.all.length - 1, m.at + 1); say(t.name, un ? "undo" : "redo", norm(part(json(t.s), t.a)), t.h.currentIndex + "/" + t.h.length); mine(t, un ? "undo" : "redo"); if (t.h.currentIndex !== m.at) { if (process.env.STRICT) bad("another number of steps", `${t.h.currentIndex}, not ${m.at}`); m.at = t.h.currentIndex; if (norm(part(json(t.s), t.a)) !== m.all[m.at]) bad("steps went missing"); } }
    for (let q = int(4); q--; ) deliver();
  }
  for (const t of tabs) if (t.offline) again(t);
  quiet("at the end");
  while (tabs.length) close(tabs[0]);
};
const stop = performance.now() + seconds * 1000, from = +(process.env.SEED || process.env.FROM || 1);
for (let k = from; performance.now() < stop; k++) { for (const mode of modes) { title = k + " " + mode; programs++; me = null; try { run(mode); } catch (e) { if (typeof e !== "string") try { bad("error: " + e.message, e.stack.split("\n").slice(0, 7).join("\n")); } catch {} } } if (process.env.SEED) break; }
console.log(`${programs} programs, ${steps} steps, ${undos} times undo or redo, wrong:`, wrongs);
process.exit();

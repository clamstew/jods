// node experiments/seven/random/saving.mjs [seconds] [small|live|both ...]: persist() with several tabs, one after the other, against a plain object. bundle.mjs first
//
//   small   jods/persist       live   jods/live, only on the device       both   jods/live with a server, tabs in two browsers
//
// Nobody does anything at the same moment here: after each change everybody hears of it. So the model is simple: the same change, made to a plain
// object. After each step each tab, the device, and a new tab have to show exactly that. What people do is written as in an app: with push() and
// splice(), but also with filter(), map(), { ...row }, a whole new list, and lists without ids. Tabs are closed, opened, stopped and saved again.
//   SEED=<n> repeats one program, FROM=<n> begins there, LOG=1 prints it. ODD=1: also what is legal, but unusual, such as an id that is gone
//   With ODD, "small" is not always the same as the model, and does not have to be: a key that the code has and the saved data does not have stays
//   CLEAR=1: the storage is emptied now and then, as when somebody signs out. FROZEN=1: with frozen data. EMPTY=1: a new tab begins with {}. NEST=1: the store is in another one. UNDO=1: undo and redo between the steps
//   A new review of 7.0 wrote this, and it found mistakes that the other programs here did not find
const { store, json, flush, history, onUpdate, persist, small, sync, serve } = await import(process.env.JODS || "./jods.mjs");
const [, , seconds = 10, ...chosen] = process.argv, modes = chosen.length ? chosen : ["small", "live", "both"];
const LOG = process.env.LOG, say = (...x) => LOG && console.log(...x);
globalThis.document ??= {};
let listeners = [];
globalThis.addEventListener = (type, fn) => listeners.push([type, fn]);
globalThis.removeEventListener = (type, fn) => { listeners = listeners.filter((x) => x[1] !== fn); };
const errors = []; console.error = (...x) => errors.push(x.map((e) => e?.stack || e).join(" "));
let clock = 1.8e12; Date.now = () => (clock += 3);
let seed = 1;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const int = (n) => Math.floor(rnd() * n), pick = (l) => l[int(l.length)], coin = (p = 0.5) => rnd() < p;
const norm = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
Math.random = (() => { let s = 7; return () => ((s = (s * 48271) % 2147483647) / 2147483647); })();

const device = () => {
  const data = new Map(), d = { data, tabs: [] };
  d.storage = (t) => ({
    get length() { return data.size; }, key: (i) => [...data.keys()][i] ?? null, getItem: (k) => data.get(k) ?? null,
    setItem(k, v) { const old = data.get(k); data.set(k, v); if (old !== v) for (const o of d.tabs) if (o !== t) o.news.push([k, v]); },
    clear() { if (data.size) { data.clear(); for (const o of d.tabs) if (o !== t) o.news.push([null, null]); } },
    removeItem(k) { if (data.delete(k)) for (const o of d.tabs) if (o !== t) o.news.push([k, null]); },
  });
  d.hear = () => { let any = false; for (const t of d.tabs) for (const [key, newValue] of t.news.splice(0)) { any = true; for (const [type, fn] of [...listeners]) if (type === "storage") fn({ key, newValue, storageArea: t.storage }); flush(); } return any; };
  return d;
};

let n = 0;
const text = () => pick(["", "a", "b", "x" + ++n, "x" + ++n, "x" + ++n, "10", "null"]), value = () => pick([text, text, () => int(4), () => null, () => coin(), () => 1.5])();
const start = () => ({ title: "", n: 0, on: false, user: { name: "Ann", address: { city: "Oak", zip: 1 } }, rows: [{ id: "r1", t: "one", done: false, tags: ["a"], sub: [] }, { id: "r2", t: "two", done: false, tags: [], sub: [{ id: 1, n: 1 }] }], done: [], tags: ["a", "b"], numbers: [1, 2, 2], grid: [[0, 1], [2, 3]], plain: [{ n: 1 }, { n: 2 }], map: {} });
const row = () => ({ id: coin(0.8) ? "r" + ++n : 1000 + ++n, t: text(), done: coin(), tags: coin() ? [text()] : [], sub: coin(0.3) ? [{ id: 1, n: 0 }] : [] });
/** One thing that somebody does: a name, and a function that does it to the store and to the model. All that is by chance is chosen before */
const N = Symbol.for("jods.n"), freeze = (v) => { if (v && typeof v === "object" && !v[N] && !Object.isFrozen(v)) { Object.values(v).forEach(freeze); Object.freeze(v); } return v; };
const mk = (s, x) => { const c = structuredClone(x); return process.env.FROZEN && s[N] ? freeze(c) : c; };
const fz = (s) => process.env.FROZEN ? new Proxy(s, { set: (o, k, v) => { o[k] = freeze(v); return true; }, get: (o, k) => o[k], deleteProperty: (o, k) => delete o[k] }) : s;
const act = (m) => {
  const i = int(m.rows?.length || 1), id = m.rows?.[i]?.id, j = int((m.rows?.length || 0) + 1), v = value(), t = text(), fresh = row(), other = row(), k = pick(["a", "b", "7", "c", "id"]), c = coin(), x = int(3), y = int(3);
  const find = (s) => s.rows.find((r) => r.id === id);
  const has = m.rows?.length > 0;
  return pick([
    ["title", (s) => (s.title = v)], ["n++", (s) => s.n++], ["toggle", (s) => (s.on = !s.on)],
    ["user.name", (s) => s.user && !Array.isArray(s.user) && (s.user.name = v)], ["user = { ...user }", (s) => s.user && (s.user = { ...s.user, name: v })],
    ["user.address.city", (s) => s.user?.address && (s.user.address.city = v)], ["address = { ... }", (s) => s.user && !Array.isArray(s.user) && (s.user.address = { ...s.user.address, city: v })],
    ["new user", (s) => (s.user = { name: v, address: { city: t, zip: 3 } })], ["user = null", (s) => (s.user = c ? null : { name: "back", address: { city: "", zip: 2 } })],
    ["push", (s) => s.rows.push(mk(s, fresh))], ["unshift", (s) => s.rows.unshift(mk(s, fresh))], ["rows = [...rows, new]", (s) => (s.rows = [...s.rows, mk(s, fresh)])], ["insert", (s) => s.rows.splice(j, 0, mk(s, fresh), mk(s, other))],
    ["splice out", (s) => has && s.rows.splice(i, 1)], ["filter out", (s) => (s.rows = s.rows.filter((r) => r.id !== id))], ["filter done", (s) => (s.rows = s.rows.filter((r) => !r.done))],
    ["row.t", (s) => has && (find(s).t = v)], ["row.done", (s) => has && (find(s).done = !find(s).done)], ["rows[i] = { ...row }", (s) => has && (s.rows[i] = { ...s.rows[i], t: v })], ["rows = rows.map()", (s) => (s.rows = s.rows.map((r) => (r.id === id ? { ...r, t: v, done: !r.done } : r)))],
    ["all done", (s) => s.rows.forEach((r) => (r.done = true))], ["another row at this place", (s) => has && (s.rows[i] = mk(s, fresh))],
    ["move", (s) => has && s.rows.splice(Math.min(j, s.rows.length - 1), 0, s.rows.splice(i, 1)[0])], ["swap", (s) => { if (s.rows.length > 1) { const a = s.rows[0], b = s.rows[i]; s.rows[0] = b; s.rows[i] = a; } }], ["reverse", (s) => s.rows.reverse()], ["sort", (s) => s.rows.sort((a, b) => (String(a.t) < String(b.t) ? -1 : String(a.t) > String(b.t) ? 1 : 0))], ["rows = sorted copy", (s) => (s.rows = [...s.rows].sort((a, b) => (String(a.id) < String(b.id) ? 1 : -1)))],
    ["to the other list", (s) => has && s.done.push(s.rows.splice(i, 1)[0])], ["back from the other list", (s) => s.done.length && s.rows.unshift(s.done.pop())], ["empty", (s) => c && (s.done = [])], ["length = 0", (s) => c && (s.done.length = 0)],
    ["row.tags.push", (s) => has && find(s).tags.push(t)], ["row.tags.pop", (s) => has && find(s).tags.pop()], ["row.sub.push", (s) => has && find(s).sub.push({ id: 2 + n, n: v })], ["row.sub n", (s) => has && find(s).sub[0] && (find(s).sub[0].n = v)], ["row.sub = []", (s) => has && (find(s).sub = [])], ["row gets a key", (s) => has && (find(s)[k === "id" ? "z" : k] = v)], ["row loses a key", (s) => has && delete find(s)[k === "id" ? "z" : k]],
    ["row.id", (s) => has && (find(s).id = "new" + n)], 
    ["tags.push", (s) => s.tags.push(t)], ["tags out", (s) => (s.tags = s.tags.filter((q) => q !== t))], ["tags splice", (s) => s.tags.splice(x, 1)], ["tags[x] = ", (s) => s.tags.length > x && (s.tags[x] = t)], ["tags sort", (s) => s.tags.sort()], ["tags unshift", (s) => s.tags.unshift(t)],
    ["numbers.push", (s) => s.numbers.push(x)], ["numbers.splice", (s) => s.numbers.splice(x, 1)], ["numbers = ", (s) => (s.numbers = [x, y, x])], ["numbers[x]", (s) => s.numbers.length > x && (s.numbers[x] = y)], ["numbers.unshift", (s) => s.numbers.unshift(y)],
    ["grid", (s) => s.grid[x]?.length && (s.grid[x][0] = v)], ["grid row", (s) => (c ? s.grid.push([x, y]) : s.grid.shift())], ["grid front", (s) => s.grid.unshift([v])],
    ["plain", (s) => s.plain[x]?.n !== undefined && (s.plain[x].n = v)], ["plain push", (s) => s.plain.push({ n: v })], ["plain shift", (s) => s.plain.shift()], ["plain unshift", (s) => s.plain.unshift({ n: v, m: 1 })],
    ["map[k] =", (s) => (s.map[k] = { v })], ["map[k].v =", (s) => s.map[k] && (s.map[k].v = v)], ["delete map[k]", (s) => delete s.map[k]], ["map = {}", (s) => c && (s.map = {})], ["map = { ...map }", (s) => (s.map = { ...s.map, [k]: { v } })],
    ["new key", (s) => (s["free" + x] = pick2(c, v))], ["delete key", (s) => delete s["free" + x]], ["Object.assign", (s) => Object.assign(s, { title: t, n: y, on: c })],
    ["new list of rows", (s) => (s.rows = [mk(s, fresh), mk(s, other)])], ["several", (s) => { s.title = t; s.rows.push(mk(s, fresh)); s.n = x; }],
    ...(process.env.ODD ? odd(m, { i, id, j, v, t, fresh, other, k, c, x, y, has }) : []),
    ["the first row is chosen", (s) => (s.sel = s.rows[0] ? s.rows[0].id : null)],
  ]);
};
/** What is less usual, but legal: other kinds of data at the same place, rows for the texts of before, the same id twice, rows without one */
const odd = (m, { i, id, j, v, t, fresh, other, k, c, x, y, has }) => [
  ["tags become rows", (s) => (s.tags = s.tags.map((q) => (typeof q === "string" ? { id: q, n: x } : q)))], ["tags become texts", (s) => (s.tags = s.tags.map((q) => (typeof q === "string" ? q : q.id ?? "none")))],
  ["one tag becomes a row", (s) => s.tags.length > x && typeof s.tags[x] === "string" && (s.tags[x] = { id: s.tags[x], n: y })], ["one tag becomes a text", (s) => s.tags[x]?.id && (s.tags[x] = s.tags[x].id)], ["a tag that is a row", (s) => s.tags[x]?.id && (s.tags[x].n = v)],
  ["tags is a text", (s) => (s.title = [t, "b"])], ["title is an object", (s) => (s.title = { a: v })], ["title is a list of rows", (s) => (s.title = [{ id: "a", v }, { id: "b", v: t }])], ["title.a", (s) => s.title && typeof s.title === "object" && !Array.isArray(s.title) && (s.title.a = v)], ["title is a list of texts", (s) => (s.title = ["a", "b"])],
  ["the same id twice", (s) => has && s.rows.push({ id, t, done: c, tags: [], sub: [] })], ["a row without an id", (s) => s.rows.push({ t, done: c, tags: [], sub: [] })], ["a text between the rows", (s) => s.plain.push(t)], ["null in a list", (s) => s.plain.push(null)], ["a list in a list of rows", (s) => s.plain.push([x])],
  ["an id that is a number", (s) => has && (s.rows.find((r) => r.id === id).id = x)], ["an id that is gone", (s) => has && delete s.rows.find((r) => r.id === id).id], ["a list of lists of rows", (s) => (s.grid = [[{ id: 1, v }], [{ id: 1, v: t }]])], ["in it", (s) => s.grid[0]?.[0]?.id && (s.grid[0][0].v = v)], ["in it: out", (s) => s.grid.pop()],
  ["an object with numbers as keys", (s) => (s.map = { 1: { v }, 0: { v: t } })], ["a key with odd signs", (s) => (s.map["a.b/c [1] \n\u{1F600}"] = v)], ["an empty key", (s) => (s.map[""] = v)], ["length", (s) => (s.map.length = x)], ["user is a list", (s) => (s.user = [x, y])], ["user is back", (s) => (s.user = { name: "x", address: { city: "", zip: 0 } })],
  ["rows and done change places", (s) => { const a = s.rows; s.rows = s.done; s.done = a; }], ["deep", (s) => (s["free0"] = { a: { b: { c: [{ id: "x", d: { e: [v] } }] } } })], ["deep.e", (s) => s.free0?.a?.b?.c?.[0]?.d?.e.push(t)], ["deep.c", (s) => s.free0?.a?.b?.c?.unshift({ id: "y" + n, d: { e: [] } })],
];
const pick2 = (c, v) => (c ? { v, w: [{ id: 1, v }] } : [v, { id: 5 }]);
const wrongs = {}; let programs = 0, steps = 0, told = 0, title;
const bad = (what, info = "") => { wrongs[what] = (wrongs[what] || 0) + 1; if (told < +(process.env.SHOW || 1)) { told++; console.log(what, "\n seed", title, info); } throw what; };
const wire = () => { const end = () => ({ on: {}, q: [], readyState: 1, addEventListener(type, fn) { (this.on[type] ||= []).push(fn); }, removeEventListener() {}, close() { this.readyState = 3; } }); const a = end(), b = end(); a.send = (x) => b.q.push(x); b.send = (x) => a.q.push(x); return [a, b]; };

const run = (mode) => {
  seed = +title.split(" ")[0] * 7919; n = 0; listeners = []; errors.length = 0;
  const save = mode === "small" ? small : persist, devices = mode === "both" ? [device(), device()] : [device()], tabs = [], wires = [];
  const server = mode === "both" && store(start()), begin = start();
  const quiet = () => { for (let k = 0, any = true; any; k++) { any = false; flush(); if (k > 500) bad("it never ends"); for (const d of devices) any = d.hear() || any; for (const w of wires) for (const e of w) for (const data of e.q.splice(0)) { any = true; for (const fn of e.on.message || []) fn({ data }); flush(); } } };
  const open = (d) => {
    const t = { d, news: [], name: "t" + tabs.length };
    t.storage = d.storage(t); d.tabs.push(t); tabs.push(t);
    t.s = store(d.data.size && process.env.EMPTY ? {} : start()); if (coin()) t.h = history(t.s);
    t.save = save(t.s, "app", t.storage);
    t.h ||= history(t.s); if (process.env.NEST && coin()) t.outer = store({ page: 1, inner: t.s, list: [t.s] });
    if (server) { const w = (t.wire = wire()), [a, b] = w; wires.push(w); serve(server, b); t.sync = sync(t.s, () => a); }
    quiet();
    return t;
  };
  const close = (t) => { t.closed = true; t.save(); t.sync?.(); t.h.destroy(); if (t.wire) { for (const fn of t.wire[1].on.close || []) fn({}); wires.splice(wires.findIndex((w) => w === t.wire), 1); } t.d.tabs = t.d.tabs.filter((x) => x !== t); tabs.splice(tabs.indexOf(t), 1); quiet(); };
  let model = begin;
  const check = (when) => {
    quiet();
    if (errors.length) bad("an error: " + errors[0].split("\n")[0], "\n " + when + "\n" + errors[0]);
    const want = norm(model);
    for (const t of tabs) if (norm(json(t.s)) !== want) bad("a tab shows something else", `\n ${when}\n ${t.name} ${norm(json(t.s))}\n model ${want}`);
    if (server && norm(json(server)) !== want) bad("the server has something else", `\n ${when}\n server ${norm(json(server))}\n model ${want}`);
    if (mode === "small" && devices[0].data.has("app")) {
      const { "jods.gone": gone, ...data } = JSON.parse(devices[0].data.get("app")); // gone: start keys that somebody deleted. reload.mjs looks at those
      if (norm(data) !== want) bad("the device has something else", `\n ${when}\n device ${norm(data)}\n model ${want}`);
    }
    for (const t of tabs) if (t.sync && t.sync.waiting) bad("something waits", when);
  };
  for (let i = 1 + int(3); i--; ) open(pick(devices));
  check("at the start");
  for (let i = 4 + int(20); i--; ) {
    steps++;
    const t = pick(tabs), what = int(20);
    if (process.env.CLEAR && coin(0.15) && t.d.data.size) {
      const [name, fn] = act(model), same = coin(0.7);
      if (same) { t.storage.clear(); fn(fz(t.s)); if (coin()) { flush(); } fn(model); say(t.name, "clear() and", name); check("clear() and " + name + " in " + t.name); }
      else { t.storage.clear(); say(t.name, "clear()"); check("clear()"); fn(fz(t.s)); fn(model); say(t.name, "then", name); check("clear(), then " + name + " in " + t.name); }
      continue;
    }
    if (what === 0 && process.env.CLEAR && !tabs.every((t) => t.d.data.size)) continue;
    if (what === 0) { open(pick(devices)); say("a tab opens"); check("a new tab"); continue; }
    if (what === 1 && tabs.length > 1) { say(t.name, "closes"); close(t); check("a tab closed"); continue; }
    if (what === 2) { say(t.name, "is stopped and saved again"); t.save(); flush(); t.save = save(t.s, "app", t.storage); check("saved again"); continue; }
    if (what === 3) { const s = t; say(t.name, "comes back from the cache"); for (const [type, fn] of [...listeners]) if (type === "pageshow") fn({ persisted: true }); check("from the cache"); continue; }
    if (what < 6) {
      // undo and redo right after a step of its own: back to what was before, and there again
      const before = structuredClone(model), [name, fn] = act(model); t.h.flush(); quiet();
      const was = norm(json(t.s)); fn(fz(t.s)); fn(model); say(t.name, name, "then undo", norm(model)); check(name);
      if (norm(model) !== was && coin(0.9)) { t.h.undo(); const then = model; model = before; check(name + ", then undo in " + t.name); if (coin()) { t.h.redo(); model = then; check(name + ", undo, then redo in " + t.name); } }
      continue;
    }
    if (process.env.UNDO && what < 11) {
      const was = norm(json(t.s)), can = t.h.canUndo, had = JSON.stringify(json(t.s)); 
      const dir = coin(0.7) ? "undo" : "redo"; const could = dir === "undo" ? t.h.canUndo : t.h.canRedo;
      t.h[dir](); flush(); model = JSON.parse(JSON.stringify(json(t.s))); say(t.name, dir, norm(model)); 
      const gap = (v) => v && typeof v === "object" && ((Array.isArray(v) && v !== model.plain && v.includes(null)) || Object.values(v).some(gap)); if ([model.rows, model.done, model.tags, model.numbers].some(gap)) bad("a gap", norm(model));
      check(dir + " in " + t.name);
      if (could && coin()) { const mid = model; t.h[dir === "undo" ? "redo" : "undo"](); flush(); const now = norm(json(t.s)); if (now !== was) bad("back and forth is not the same", dir + "\n was " + was + "\n now " + now + "\n mid " + norm(mid)); model = JSON.parse(had); check("back and forth in " + t.name); }
      continue;
    }
    const [name, fn] = act(model);
    fn(fz(t.s)); fn(model); say(t.name, name, norm(model));
    check(`${t.name}: ${name}`);
  }
  while (tabs.length) close(tabs[0]);
  if (mode !== "both" && devices[0].data.size) { open(devices[0]); check("a new tab at the end"); while (tabs.length) close(tabs[0]); }
};
const stop = performance.now() + seconds * 1000, from = +(process.env.SEED || process.env.FROM || 1);
for (let k = from; performance.now() < stop; k++) { for (const mode of modes) { title = k + " " + mode; programs++; try { run(mode); } catch (e) { if (typeof e !== "string") try { bad("error: " + e.message, e.stack.split("\n").slice(0, 7).join("\n")); } catch {} } } if (process.env.SEED) break; }
console.log(`${programs} programs, ${steps} steps, wrong:`, wrongs);
process.exit();

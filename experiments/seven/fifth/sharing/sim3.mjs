// jods/persist: tabs of one device. Each tab has its own view of the storage, as in Chrome: what others wrote arrives later
const J0 = JSON.stringify;
import { World, clean, json, flush, store, small, history } from "./world.mjs";
import { diff, Model, loose, keysSorted } from "./model.mjs";
const begin = () => ({ title: "", count: 0, meta: { a: 1, b: "x" }, note: "n", tasks: [{ id: "t1", title: "one", n: 0, tags: ["red"], subs: [] }, { id: 2, title: "two", n: 0, tags: [], subs: [{ id: "s1", text: "s" }] }], done: [] });
class Back { constructor(w, lag) { this.w = w; this.map = new Map(); this.views = []; this.lag = lag; } apply(k, v, from) { v === null ? this.map.delete(k) : this.map.set(k, v); for (const x of this.views) x.hear(k, v, from); } }
class View {
  constructor(b) { this.b = b; this.map = new Map(b.map); this.pending = new Map(); b.views.push(this); this.last = this.out = 0; this.quota = Infinity; }
  get length() { return this.map.size; } key(i) { return [...this.map.keys()][i] ?? null; } getItem(k) { return this.map.get(k) ?? null; }
  due(name) { const w = this.b.w, t = Math.max(this[name], w.now + w.r() * this.b.lag); this[name] = t; return t - w.now; }
  setItem(k, v) { if (v.length > this.b.quota) throw Error("quota"); this.map.set(k, v); this.send(k, v); } removeItem(k) { this.map.delete(k); this.send(k, null); }
  send(k, v) { this.pending.set(k, (this.pending.get(k) || 0) + 1); this.b.w.at(this.due("out"), () => this.b.apply(k, v, this)); }
  hear(k, v, from) { this.b.w.at(this.due("last"), () => { if (from === this) { this.pending.set(k, this.pending.get(k) - 1); return; } const old = this.map.get(k) ?? null; if (!this.pending.get(k)) v === null ? this.map.delete(k) : this.map.set(k, v); if (this.tab && !this.tab.cached) this.b.w.in(this.tab, () => this.tab.fire("storage", { type: "storage", key: k, oldValue: old, newValue: v, storageArea: this })); }); }
}
export const run = (seed, o = {}) => {
  const w = new World(seed), r = w.r, b = new Back(w, o.lag ?? 50), log = [], tabs = []; b.quota = Infinity; let n = 0, unsure = false;
  const say = (...a) => o.verbose && console.log(((w.now - 1.8e12) / 1000).toFixed(3), ...a);
  const codes = [begin, () => ({ ...begin(), prefs: { big: true, x: 1 }, meta: { a: 1, b: "x", v2: 1 } }), () => { const b = begin(); delete b.note; delete b.meta.a; return b; }];
  const open = (code = o.codes ? r.pick(codes) : begin) => { const t = { name: "t" + n++, win: [], held: [], view: new View(b), fire(type, e) { for (const [x, f] of [...this.win]) if (x === type) f(e); }, onError(e) { w.errors.push(e.stack); } }; t.view.tab = t; w.in(t, () => { t.code = code; t.s = store(code()); t.h = history(t.s); t.p = small.persist(t.s, "k", t.view); }); tabs.push(t); return t; };
  for (let i = 0; i < 2 + r.int(3); i++) open();
  const at = (l) => l[r.int(l.length)], word = () => "w" + n++, fresh = () => ({ id: "r" + n++, title: "new", n: 0, tags: r.chance(0.3) ? ["red", "blue"] : [], subs: [] });
  const edits = { title: (s) => { s.title = word(); }, count: (s) => { s.count++; }, meta: (s) => { s.meta[r.pick(["a", "b", "c", "x.y", ""])] = word(); }, metaDel: (s) => { delete s.meta[r.pick(o.del ? ["a", "b", "c", "x.y", "", "v2"] : ["c", "x.y", ""])]; }, add: (s) => { s.tasks.splice(r.int(4), 0, fresh()); }, push: (s) => { s.tasks.push(fresh()); },
    del: (s) => { if (s.tasks.length) s.tasks.splice(r.int(s.tasks.length), 1); }, filter: (s) => { const x = at(s.tasks)?.id; s.tasks = s.tasks.filter((t) => t.id !== x); }, field: (s) => { const t = at(s.tasks); if (t) t.title = word(); }, field2: (s) => { const t = at(s.tasks); if (t) { t.title = word(); t.n++; } },
    tag: (s) => { const t = at(s.tasks); if (t) t.tags.push(word()); }, untag: (s) => { const t = at(s.tasks); if (t?.tags.length) t.tags.splice(r.int(t.tags.length), 1); }, sub: (s) => { const t = at(s.tasks); if (t) t.subs.push({ id: "s" + n++, text: "q" }); }, subEdit: (s) => { const u = at(at(s.tasks)?.subs || []); if (u) u.text = word(); },
    sort: (s) => { s.tasks.sort((a, b) => (a.title < b.title ? -1 : 1)); }, reverse: (s) => { s.tasks.reverse(); }, map: (s) => { const x = at(s.tasks)?.id; s.tasks = s.tasks.map((t) => (t.id === x ? { ...t, n: n++ } : t)); }, fetched: (s) => { const l = clean(json(s.tasks)); if (l.length) at(l).title = word(); if (r.chance(0.3)) l.push(fresh()); s.tasks = l; }, done: (s) => { if (s.tasks.length) { const [x] = s.tasks.splice(r.int(s.tasks.length), 1); s.done.push(x); } } };
  if (o.del) Object.assign(edits, { rootDel: (s) => { delete s[r.pick(["note", "title"])]; }, rootSet: (s) => { s[r.pick(["note", "title"])] = r.pick([true, "x", 1, { a: true }]); }, bool: (s) => { s.meta && (s.meta[r.pick(["a", "b", "v2"])] = true); }, prefs: (s) => { s.prefs ? r.chance(0.5) ? delete s.prefs : (s.prefs.x = word()) : (s.prefs = { big: false }); } });
  const names = Object.keys(edits), problems = [];
  const act = (t) => w.in(t, () => { const a = clean(json(t.s)), undo = r.chance(o.undo ?? 0), k = undo ? r.pick(["undo", "undo", "redo"]) : r.pick(names); const i0 = t.h.currentIndex; undo ? t.h[k]() : edits[k](t.s); flush(); const d = diff(a, clean(json(t.s)), [], undo); if (Math.abs(t.h.currentIndex - i0) > 1) unsure = true; d.forEach((x) => log.push({ t: w.now, ...x })); say(t.name, k, JSON.stringify(d)); });
  for (let i = 0; i < (o.steps ?? 60); i++) {
    w.run(r.chance(o.close ?? 0.3) ? r() * 60 : 300 + r() * 3000); const x = r();
    if (x < 0.85) { const t = r.pick(tabs.filter((t) => !t.cached)); if (t) act(t); if (t && r.chance(0.2)) act(t); }
    else if (x < 0.9 && o.noclose) w.run(100);
    else if (x < 0.9) { const t = r.pick(tabs); if (tabs.length > 1) { w.in(t, () => { if (r.chance(0.5)) t.p(); }); t.dead = true; tabs.splice(tabs.indexOf(t), 1); say(t.name, "closed"); } const q = open(); say(q.name, "opened"); }
    else if (x < 0.95 && o.cache) { const t = r.pick(tabs); if (t.cached) { t.cached = false; w.in(t, () => t.fire("pageshow", { type: "pageshow", persisted: true })); say(t.name, "back"); } else if (tabs.length > 1) { t.cached = true; say(t.name, "cached"); } }
    else if (o.quota && x < 0.97) { b.quota = b.quota < 1e9 ? Infinity : 100; say("quota", b.quota); }
  }
  b.quota = Infinity; for (const t of tabs) if (t.cached) { t.cached = false; w.in(t, () => t.fire("pageshow", { type: "pageshow", persisted: true })); }
  w.run(5000); if (o.quota) { for (const t of tabs) { w.in(t, () => { t.s.count += 1000; flush(); }); w.run(1000); } log.length = 0; }
  const J = (s) => JSON.stringify(keysSorted(clean(json(s)))), is = J(tabs[0].s);
  for (const t of tabs) { if (J(t.s) !== is) problems.push(`${t.name} has\n${J(t.s)}\n ${tabs[0].name} has\n${is}`); if (!t.p.open) problems.push(t.name + " not open"); }
  const q = open(o.codes && !o.any ? tabs[0].code : undefined); if (J(q.s) !== is) problems.push(`after a reload\n${J(q.s)}\n ${tabs[0].name} has\n${is}`);
  if (o.model !== false && !o.quota && !o.cache && !unsure) { const m = new Model(begin()); log.forEach((x) => m.apply(x)); const a = JSON.stringify(loose(clean(m.get()))), h = JSON.stringify(loose(JSON.parse(is))); if (a !== h && !m.unsure) problems.push(`model wants\n${a}\n  is\n${h}`); }
  const e = w.errors.filter((x) => !/cannot be saved/.test(x)); if (e.length) problems.push("errors " + e[0]);
  w.end(); return { problems, ops: log.length };
};
const from = +process.argv[2], to = +process.argv[3], o = JSON.parse(process.argv[4] || "{}"); let bad = 0, ops = 0;
for (let seed = from; seed <= to; seed++) { const x = run(seed, o); ops += x.ops; if (x.problems.length) { if (bad++ < (o.show ?? 1)) console.log("seed", seed, x.problems.join("\n").slice(0, 2500)); else console.log("seed", seed, x.problems[0].slice(0, 30).replace(/\n/g, " ")); } if (seed % 50 === 0) await null; }
console.log(to - from + 1, "worlds", ops, "changes", bad, "bad"); process.exit();

// People with two tabs each, a server with a file, all kinds of trouble. At the end everybody has the same, and it is what the plain model says.
import { World, Disk, Server, Tab, clean, json, flush, store } from "./world.mjs";
import { diff, Model, loose, keysSorted } from "./model.mjs";
import { join } from "node:path";
import { readFileSync, existsSync, statSync, writeFileSync, truncateSync } from "node:fs";
process.on("uncaughtException", (e) => { if (!/Somebody else|ENOENT/.test(e.message)) console.log("uncaught", e.stack); });
const inDatabase = sql => {
  sql.exec("CREATE TABLE IF NOT EXISTS lines (data TEXT)");
  let hear, lines = 0;
  return {
    postMessage(data) {
      if (data.slice(0, 20).includes('"all":1,')) sql.exec("DELETE FROM lines"), (lines = 0); // this one has everything
      sql.exec("INSERT INTO lines VALUES (?)", data);
      if (++lines > 5000) hear({ data: '{"hi":1}' }); // asks for everything in one line
    },
    addEventListener(type, fn) {
      if (type !== "message") return;
      hear = fn;
      sql.exec("SELECT data FROM lines ORDER BY rowid").toArray().forEach(fn);
    },
  };
};

const fakeSql = () => { let rows = []; return { rows: () => rows, exec(q, v) { if (q.startsWith("DELETE")) rows = []; else if (q.startsWith("INSERT")) rows.push({ data: v }); else if (q.startsWith("SELECT")) { const copy = [...rows]; return { toArray: () => copy }; } } }; };
const begin = () => ({ title: "", count: 0, meta: { a: 1, b: "x" }, note: "n", tasks: [{ id: "t1", title: "one", n: 0, tags: ["red"], subs: [] }, { id: 2, title: "two", n: 0, tags: [], subs: [{ id: "s1", text: "s" }] }], done: [], plain: [1, 2, 3] });
export const run = (seed, o = {}) => {
  const w = new World(seed), r = w.r, _ = (w.maxLag = o.maxLag), file = join(w.dir, "list.jsonl"), log = [], people = [], sql = fakeSql();
  const opts = { users: 3 + r.int(4), steps: 150, undo: o.undo ?? 0, skew: o.skew ?? 0, trouble: o.trouble ?? 1, storage: o.storage ?? 1, kill: o.kill ?? 1, freeze: o.freeze ?? 1, kinds: o.kinds ?? 1, gap: o.gap ?? [1000, 60000], ...o };
  let backup, jump = 0, server, n = 0, unsure = false;
  const trace = [], say = (...a) => { trace.push([((w.now - 1.8e12) / 1000).toFixed(1), ...a].join(" ")); if (o.verbose) console.log(trace.at(-1)); }; w.log = say;
  const begins = o.versions ? [begin, () => ({ ...begin(), prefs: { big: true }, labels: [{ id: "l1", t: "a" }], meta: { a: 1, b: "x", v2: 1 } }), () => { const b = begin(); delete b.plain; b.tasks = []; b.extra = ["p"]; return b; }] : [begin];
  const mayWrite = (path, value) => { const key = JSON.stringify(path) ; let h = 7; for (const c of key + JSON.stringify(value)) h = (h * 31 + c.charCodeAt(0)) >>> 0; if (path[0] === "title" || h % 5 === 0) return false; if (h % 23 === 0) throw Error("canWrite throws"); return true; };
  let lastBegin; const boot = (same) => { server = new Server(w, file, same && lastBegin || (lastBegin = r.pick(begins)), { skew: () => jump, link: o.cf && (() => inDatabase(sql)), serve: o.may && ((p) => ({ canWrite: mayWrite, onError: () => {} })) }); if (server.dead) throw Error("server does not start: " + server.why?.stack); };
  boot();
  for (let i = 0; i < opts.users; i++) {
    const p = { name: "u" + i, online: true, disk: new Disk(w), tabs: [], skew: r.chance(opts.skew) ? (r.chance(0.5) ? 1 : -1) * Math.round(1.3e5 + r() * 10 ** (5 + r.int(5))) : 0 };
    p.open = () => { const t = new Tab(w, p.disk, r.pick(begins), { name: p.name + "." + n++, order: o.order && r.pick(["hpn", "phn", "pnh", "nph", "hnp", "nhp"]), server: () => (server.dead ? undefined : server), online: () => p.online, skew: () => p.skew }); p.tabs.push(t); return t; };
    p.open(); if (r.chance(0.6)) p.open(); people.push(p);
  }
  const fresh = () => ({ id: r.chance(0.8) ? "r" + n++ : 1000 + n++, title: "new", n: 0, tags: r.chance(0.3) ? ["red", "blue"] : [], subs: r.chance(0.3) ? [{ id: "s" + n++, text: "a" }] : [] });
  const word = () => "w" + n++;
  const at = (l) => l[r.int(l.length)];
  const edits = {
    title: (s) => { s.title = word(); }, count: (s) => { s.count++; }, meta: (s) => { s.meta[r.pick(["a", "b", "c", "constructor", "length", "x.y", ""])] = word(); }, metaDel: (s) => { delete s.meta[r.pick(["a", "b", "c"])]; }, metaAll: (s) => { s.meta = { a: word(), d: 1 }; },
    add: (s) => { s[r.pick(["tasks", "done"])].splice(r.int(4), 0, fresh()); }, addTwo: (s) => { s.tasks.push(fresh(), fresh()); },
    del: (s) => { const l = s[r.pick(["tasks", "done"])]; if (l.length) l.splice(r.int(l.length), 1); }, filter: (s) => { const x = at(s.tasks)?.id; s.tasks = s.tasks.filter((t) => t.id !== x); },
    field: (s) => { const t = at(s.tasks); if (t) t.title = word(); }, field2: (s) => { const t = at(s.tasks); if (t) { t.title = word(); t.n++; } }, field3: (s) => { const t = at(s.done); if (t) t.n = n++; }, 
    both: (s) => { const t = at(s.tasks), d = at(s.tasks); if (t) { t.n = n++; d.title = word(); s.title = word(); } },
    tag: (s) => { const t = at(s.tasks); if (Array.isArray(t?.tags)) t.tags.push(word()); }, untag: (s) => { const t = at(s.tasks); if (Array.isArray(t?.tags) && t.tags.length) t.tags.splice(r.int(t.tags.length), 1); },
    sub: (s) => { const t = at(s.tasks); if (t?.subs) t.subs.push({ id: "s" + n++, text: "q" }); }, subEdit: (s) => { const u = at(at(s.tasks)?.subs || []); if (u) u.text = word(); }, subDel: (s) => { const t = at(s.tasks); if (t?.subs?.length) t.subs.splice(r.int(t.subs.length), 1); },
    move: (s) => { const l = s.tasks; if (l.length > 1) { const [x] = l.splice(r.int(l.length), 1); l.splice(r.int(l.length + 1), 0, x); } }, sort: (s) => { s.tasks.sort((a, b) => (a.title < b.title ? -1 : 1)); }, sorted: (s) => { s.tasks = [...s.tasks].sort((a, b) => (a.title < b.title ? 1 : -1)); }, reverse: (s) => { s.tasks.reverse(); },
    over: (s) => { const a = r.chance(0.5) ? "tasks" : "done", b = a === "tasks" ? "done" : "tasks", l = s[a]; if (l.length) { const [x] = l.splice(r.int(l.length), 1); s[b].splice(r.int(3), 0, x); } },
    overEdit: (s) => { const x = at(s.tasks); if (x) { x.title = word(); s.tasks = s.tasks.filter((t) => t !== x && t.id !== x.id); s.done = [x, ...s.done]; } },
    map: (s) => { const x = at(s.tasks)?.id; s.tasks = s.tasks.map((t) => (t.id === x ? { ...t, n: n++ } : t)); }, mapAll: (s) => { const k = n++; s.tasks = s.tasks.map((t) => ({ ...t, n: k })); },
    fetched: (s) => { const l = clean(json(s.tasks)); if (l.length) at(l).title = word(); if (r.chance(0.3)) l.push(fresh()); if (r.chance(0.3)) l.shift(); s.tasks = l; }, assign: (s) => { s.$ ? 0 : Object.assign(s, { title: word(), count: n++ }); },
    plain: (s) => { s.plain ||= [1, 2, 3]; s.plain[r.int(3)] = n++; }, plainAdd: (s) => { s.plain ||= []; s.plain.push(n++); }, clear: (s) => { if (r.chance(0.2)) s.done = []; },
    ...(opts.kinds && { note: (s) => { s.note = r.pick([word(), { text: word() }, [fresh()], ["a", "b"], null, 5, {}]); }, noteIn: (s) => { const x = s.note; if (Array.isArray(x)) { if (x[0]?.id) x[0].title = word(); else x.push(word()); } else if (x && typeof x === "object") x.text = word(); else s.note = word(); } , subsKind: (s) => { const t = at(s.tasks); if (t && r.chance(0.3)) t.tags = r.pick([["x"], [], { a: 1 }, "text", null]); }, tagsIn: (s) => { const t = at(s.tasks); if (t?.tags && !Array.isArray(t.tags) && typeof t.tags === "object") t.tags["k" + r.int(3)] = word(); } }),
  };
  const names = Object.keys(edits).filter((x) => !o.only || o.only.includes(x));
  if (o.msgs) w.spyMsg = (c, type, e) => { const t = (w.now - 1.8e12) / 1000; if (c?.name === o.spy && t >= o.msgs[0] && t <= o.msgs[1]) console.log(t, c.name, type, e.key?.slice(0, 60) || '', e.newValue === null ? 'removed' : (e.newValue || e.data || '').slice(0, o.len || 200), '…', (e.newValue || e.data || '').slice(-120)); };
  if (o.spy) { let was; w.spy = (c) => { if (c?.name !== o.spy || !c.s) return; const r = globalThis.__recs.get(c.s), p = o.look.reduce((p, k) => (Array.isArray(k) ? p?.r?.get(k[0]) : p?.c?.get(k)), r.root); const f = (p, o = []) => { if (p?.o) o.push((r.wait.has(p.o) ? 'W' : ' ') + JSON.stringify(p.o).slice(0, 120)); for (const m of [p?.c, p?.r]) m?.forEach((q) => f(q, o)); return o; }; const at = o.look.reduce((v, k) => (Array.isArray(k) ? v?.find?.((x) => (x?.id ?? x) === k[0]) : v?.[k]), c.s); const is = 'shows ' + JSON.stringify(at)?.slice(0, 200) + '\n root ' + r.root.o[1] + ' ' + [...r.done].length + '\n     ' + f(p).join('\n     '); if (is !== was) console.log((w.now - 1.8e12) / 1000, c.name, (was = is)); }; }
  const act = (t, fn, undo) => t.do((s) => { if (o.debug && w.now - 1.8e12 > o.debug * 1000 - 100 && w.now - 1.8e12 < o.debug * 1000 + 100) { const r = globalThis.__recs.get(s) , pl = () => console.log(JSON.stringify(o.place.reduce((p, k) => (Array.isArray(k) ? p?.r?.get(k[0]) : p?.c?.get(k)), r.root), (k, v) => (v instanceof Map ? [...v] : v)), 'wait', r.wait.size, 'done', [...r.done].length); pl(); const f = fn; fn = (x) => { f(x); pl(); console.log(t.h); } }
    const a = clean(json(s)); fn(s); flush(); const b = clean(json(s)), d = diff(a, b, [], undo);
    for (const x of d) log.push({ t: w.now, ...x }); return d;
  });
  const serverEdit = () => { const k = r.pick(names); w.in(server, () => { const a = clean(json(server.s)); edits[k](server.s); flush(); for (const x of diff(a, clean(json(server.s)))) log.push({ t: w.now, ...x }); }); say("server", k); };
  for (let i = 0; i < opts.steps; i++) {
    w.run(opts.gap[0] + r() ** 3 * opts.gap[1]); if (o.watch) { const st = [["server", server.s], ...people.flatMap((p) => p.tabs.map((t) => [t.name, t.s]))].filter(([, s]) => s.tasks.some((t) => t.id === o.watch)).map(([n]) => n).join(" "); if (st !== opts.st) say("  ", o.watch, "in tasks of", (opts.st = st)); }
    const p = r.pick(people), t = r.pick(p.tabs.filter((t) => !t.frozen && !t.dead));
    const x = r();
    if (x < 0.7) { if (t) { if (r.chance(opts.undo) && t.h) { const undo = r.chance(0.6), i0 = t.h.currentIndex; const d = act(t, () => (undo ? t.h.undo() : t.h.redo()), true); if (Math.abs(t.h.currentIndex - i0) > (d?.length ? 1 : 0)) unsure = true; say(t.name, undo ? "undo" : "redo", JSON.stringify(d)); } else { const k = r.pick(names), d = act(t, edits[k]); say(t.name, k, JSON.stringify(d)); } } }
    else if (x < 0.73) { if (!server.dead && !opts.noServerEdit) serverEdit(); }
    else if (x < 0.8 && opts.trouble) { p.online = !p.online; say(p.name, p.online ? "online" : "offline"); if (!p.online) for (const t of p.tabs) t.pipe?.cut(); else if (r.chance(0.5)) for (const t of p.tabs) w.in(t, () => t.fire("online", {})); }
    else if (x < 0.83 && opts.trouble) { if (t?.pipe) { t.pipe.cut(); say(t.name, "cut"); } }
    else if (x < 0.87 && opts.kill) { if (!server.dead) { if (r.chance(0.5)) { server.dieNext = r.pick(["some", "all"]); say("server will die"); } else { server.kill(); say("server killed"); } } else { boot(); say("server starts"); } }
    else if (x < 0.89 && opts.kill) { if (server.dead) boot(); else if (!o.cf) { const old = server; boot(); w.at(r() ** 3 * 6e5, () => old.kill()); say("second server"); } }
    else if (x < 0.93 && opts.storage) { if (t) { say(t.name, "killed"); t.kill(); p.tabs = p.tabs.filter((x) => x !== t); } const q = p.open(); say(q.name, "opened"); }
    else if (x < 0.95 && opts.storage) { if (p.tabs.length < 4) { const q = p.open(); say(q.name, "opened"); } }
    else if (x < 0.98 && opts.freeze) { const f = r.pick(p.tabs); if (f.frozen) { f.cached ? f.uncache() : f.thaw(); say(f.name, "wakes"); } else if (p.tabs.length > 1) { r.chance(0.5) ? f.cache() : f.freeze(); say(f.name, f.cached ? "cached" : "frozen"); } }
    else if (x < 0.985 && o.quota) { p.disk.quota = r.chance(0.4) ? Infinity : r.chance(0.3) ? 0 : p.disk.size() * (0.5 + r()); say(p.name, 'quota', p.disk.quota); }
    else if (x < 0.985 && o.backup) { if (r.chance(0.5) || !backup) { backup = readFileSync(file); say("backup"); } else { server.kill(); writeFileSync(file, backup); say("backup is back"); } }
    else if (x < 0.985 && o.cut) { server.kill(); truncateSync(file, Math.floor(statSync(file).size * (1 - r() ** 3))); say("file cut"); }
    else if (x < 0.985 && o.rest) { if (t) { const k = r.pick(["p", "n"]); t.do(() => { k === "p" ? t.p() : t.net(); if (r.chance(0.5)) flush(); }); if (r.chance(0.5)) w.run(r() * 2e4); if (!t.dead) t.do(() => t.start[k]()); say(t.name, "again", k); } }
    else if (x < 0.985 && o.clears) { p.disk.clear(); say(p.name, "storage cleared"); }
    else if (x < 0.985 && opts.jump) { const q = r.chance(0.3) ? null : p, d = Math.round((r() - 0.5) * 2 * 10 ** (5 + r.int(4))); if (q) q.skew = r.chance(0.5) ? 0 : d; else jump = r.chance(0.5) ? 0 : d; say('clock of', q?.name || 'server', q ? q.skew : jump); }
    else if (x < 0.985) w.run(r() * 36e5 * (r.chance(0.02) ? 48 : r.chance(0.2) ? 1 : 0.1));
  }
  // all is well again
  for (const p of people) { p.disk.quota = Infinity; }
  server.dieNext = undefined; if (server.dead) boot();
  for (const p of people) { p.online = true; for (const t of p.tabs) if (t.frozen) t.cached ? t.uncache() : t.thaw(); }
  w.run(15 * 60e3);
  if (o.quota) { for (const p of people) for (const t of p.tabs) act(t, (s) => { s.title = word(); }); w.run(6e4); }
  const problems = [], all = [["server", server.s], ...people.flatMap((p) => p.tabs.map((t) => [t.name, t.s, t]))];
  const is = JSON.stringify(keysSorted(clean(json(server.s))));
  for (const [name, s, t] of all) {
    const x = JSON.stringify(keysSorted(clean(json(s)))); if (x !== is) problems.push(`${name} has\n   ${x}\n  and the server\n   ${is}`);
    if (t && (t.net.waiting || !t.net.open || !t.p.open)) problems.push(`${name} waiting ${t.net.waiting} open ${t.net.open} saved ${t.p.open}`);
  }
  if (o.look) for (const [name, s] of all) { const r = globalThis.__recs.get(s), p = o.look.reduce((p, k) => (Array.isArray(k) ? p?.r?.get(k[0]) : p?.c?.get(k)), r.root); const f = (p, o = []) => { if (p?.o) o.push(JSON.stringify(p.o).slice(0, 160)); for (const m of [p?.c, p?.r]) m?.forEach((q) => f(q, o)); return o; }; console.log(name, 'root', r.root.o[1], 'at', r.at, 'heard', r.heard, 'from', r.from, '\n   ' + f(p).join('\n   ')); }
  // reloaded, and a new device, and the server from its file
  for (const p of people) { const t = new Tab(w, p.disk, o.versions ? () => { const b = clean(JSON.parse(is)); return b; } : begin, { name: p.name + ".again", sync: false, server: () => undefined }); const x = JSON.stringify(keysSorted(clean(json(t.s)))); if (x !== is) problems.push(`${p.name} after a reload without net has\n   ${x}\n  and the server\n   ${is}`); t.kill(); }
  if (process.env.KEEP) writeFileSync(process.env.KEEP, readFileSync(file)); server.kill(); boot(1); const again = JSON.stringify(keysSorted(clean(json(server.s)))); if (again !== is) problems.push(`file has\n   ${again}\n  and the server had\n   ${is}`);
  if (o.model !== false && (!opts.skew || o.modelSkew) && !unsure) {
    const m = new Model(begin()); log.sort((a, b) => a.t - b.t).forEach((x) => m.apply(x));
    const want = JSON.stringify(loose(clean(m.get()))), have = JSON.stringify(loose(JSON.parse(is)));
    if (want !== have && !m.unsure) problems.push(`model wants\n   ${want}\n  and it is\n   ${have}`);
  }
  const errs = w.errors.filter((e) => !/Somebody else has written|server died: ENOENT|is not saved on this device/.test(e)); if (errs.length) problems.push("errors: " + [...new Set(errs)].slice(0, 3).join("\n"));
  if (0) console.log();
  const stats = { unsure, ops: log.length, traffic: w.traffic, file: o.cf ? 0 : statSync(file).size, now: w.now };
  w.end();
  return { problems, trace, stats, log };
};
if (process.argv[1].endsWith("sim1.mjs") && !globalThis.noMain) {
  const o = JSON.parse(process.argv[4] || "{}"), from = +process.argv[2] || 1, to = +process.argv[3] || from; let bad = 0, ops = 0; const t0 = performance.now();
  for (let seed = from; seed <= to; seed++) {
    if (o.progress) process.stderr.write(seed + " "); let res; try { res = run(seed, o); } catch (e) { res = { problems: [e.stack], trace: [], stats: { ops: 0 } }; }
    ops += res.stats.ops; if (res.problems.length) { bad++; if (bad <= (o.show ?? 3)) { console.log(`seed ${seed}: ${res.problems.length} problems\n ${res.problems.slice(0, 5).join("\n ").slice(0, 30000)}`); } else console.log("seed", seed); }
    if (seed % 50 === 0) await new Promise((r) => setImmediate(r));
  }
  console.log(`${to - from + 1} worlds, ${ops} changes, ${bad} bad, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}

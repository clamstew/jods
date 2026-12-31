// node network.mjs [seconds] [mode ...]: one server and some browsers with tabs, in a world where everything goes wrong at random.
//   calm     connections end, tabs are closed and opened again, the server starts again, also while the one before still runs. Nothing that somebody did may get lost
//   tabs     also: one browser with many tabs, that come and go and hear of each other late
//   clocks   also: some clocks are wrong by seconds, minutes or days
//   refuse   also: the server does not take every change
//   storm    also: no file or a file that lost its last lines, browsers that save nothing or are full, connections that die without a word
// In each of them: data that begins different on each side, also a new version with other data in its code, and sometimes nobody comes for weeks.
// At the end everybody is connected: all have what the server has, and nobody waits for anything. LONG=3: programs that are three times as long
import fs, { copyFileSync, rmSync, readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { store, history, record, build, all as every, flush, persist, sync, serve, keep } from "./jods.mjs";
import { begin as program, change, coin, int, norm, pick, rnd, start } from "./programs.mjs";
globalThis.document ??= {}; // a browser: on a server persist() keeps nothing
const [, , seconds = 10, ...chosen] = process.argv, modes = chosen.length ? chosen : ["calm", "tabs", "clocks", "refuse", "storm"];
const LONG = +process.env.LONG || 1, LOG = process.env.LOG, say = (...x) => LOG && console.log(...x), folder = mkdtempSync(`${tmpdir()}/jods-net-`), path = `${folder}/list.jsonl`;
/** The file, for somebody who only reads. A store that uses the file itself counts as the next server */
const copy = () => (copyFileSync(path, path + ".copy"), path + ".copy");
/** So much of the file is on the disk in any case, also when the computer goes off */
let safe = 0;
fs.fsyncSync = (open) => void (safe = fs.fstatSync(open).size);
syncBuiltinESMExports();

// Time, and who runs now
let now, me, timers;
const real = performance.now.bind(performance);
Date.now = () => (now += 0.01, Math.floor(now + (me?.off || 0)));
Math.random = rnd; let errors = []; console.error = (...x) => { for (const e of x) if (/Somebody else has written/.test(e?.message ?? e)) errors.push(me); }; // a device that is full says so
const timer = (fn, ms, again) => { const t = { fn, at: now + ms, again: again && ms, by: me }; timers.push(t); return t; };
globalThis.setTimeout = (fn, ms) => timer(fn, ms);
globalThis.setInterval = (fn, ms) => timer(fn, ms, true);
globalThis.clearTimeout = globalThis.clearInterval = (t) => { timers = timers.filter((x) => x !== t); };
globalThis.addEventListener = (type, fn) => me.on.push({ type, fn });
globalThis.removeEventListener = (type, fn) => { me.on = me.on.filter((x) => x.fn !== fn); };
const as = (who, fn) => { const was = me; me = who; try { const out = fn(); flush(); return out; } finally { me = was; } };
const pass = (ms) => {
  const end = now + ms;
  for (;;) {
    const t = timers.filter((t) => t.at <= end && !t.by.closed).sort((a, b) => a.at - b.at)[0];
    if (!t) break;
    now = Math.max(now, t.at);
    if (t.again) t.at = now + t.again; else timers = timers.filter((x) => x !== t);
    as(t.by, t.fn);
  }
  now = Math.max(now, end);
};
const fire = (who, on, event) => as(who, () => [...on].forEach((fn) => fn(event)));

/** Both ends of a WebSocket. q: what is on its way to this end */
const wire = (tab, world) => {
  const end = () => ({ on: { message: [], open: [], close: [] }, q: [], readyState: 0, addEventListener(type, fn) { this.on[type].push(fn); }, removeEventListener(type, fn) { this.on[type] = this.on[type].filter((x) => x !== fn); } });
  const a = end(), b = end(), w = { a, b, tab, server: null, dead: false };
  a.send = (text) => { if (!a.readyState) throw Error("not open yet"); if (a.readyState === 1 && !w.dead) b.q.push(text); };
  b.send = (text) => { if (b.readyState === 1 && !w.dead) a.q.push(text); };
  a.close = () => { a.readyState = 3; }; // the server hears of it later
  b.close = () => { b.readyState = 3; };
  world.wires.push(w);
  return w;
};
const wrongs = {}; let programs = 0, writes = 0, told = 0, kept = 0, strict = 0, loose = 0, overlaps = 0, ended = 0, title;
const bad = (what, info = "") => { wrongs[what] = (wrongs[what] || 0) + 1; if (told < +(process.env.SHOW || 1)) { told++; console.log(what, "\n seed", title, info); } throw what; };

const run = (mode) => {
  let c = 0, who = "";
  program(+title.split(" ")[0], () => who + "-" + ++c, true);
  now = 1.8e12; timers = [];
  const storm = mode === "storm", tabs = mode === "tabs", odd = coin(0.4); let version = 1;
  // odd: ids that are made anew at each start, and what the next version of the code begins with
  const first = () => ({ ...start(), own: {}, last: null, locked: 0, todo: [], ...(odd ? { boxes: [0, 1].map(() => ({ id: "box" + int(1e9), rows: [] })), ...(version > 1 ? { text: "v2", more: { list: [{ id: "m" + int(1e9), n: 2 }] } } : {}) } : {}) });
  const world = { done: new Map(), wires: [], tabs: [], browsers: [], server: null, olds: [], left: new Map(), file: !storm || coin(0.7) };
  // In some programs the code of the server does not know all that a page begins with. Then the first page that comes gives it to the server
  const unknown = coin(0.3) ? Object.keys(first()).filter(coin() ? () => true : () => coin()) : [];
  const less = () => Object.fromEntries(Object.entries(first()).filter(([k]) => !unknown.includes(k)));
  const sure = !storm; // nothing may get lost
  // In half of the programs nobody takes anything back. Then this is sure too: a task that somebody removed stays away, all others are there,
  // and a text is not the one that somebody had before his eyes when he wrote another one
  const plain = mode !== "refuse" && sure && coin(), made = new Map(), removed = new Set(), before = new Set();
  const canWrite = mode === "refuse" || (storm && coin(0.3)) ? (path, value) => path[0] !== "locked" && !(typeof value === "string" && value.endsWith("7")) : undefined;
  rmSync(path, { force: true });

  const startServer = () => {
    now += 20; // a computer needs some time for that
    world.starts = (world.starts || 0) + 1;
    if (world.file && storm && !world.olds.length && coin(0.4)) try { // the last lines never got to the disk
      const all = readFileSync(path), lines = all.toString().split("\n").slice(0, -1), keep = Math.max(all.subarray(0, safe).toString().split("\n").length - 1, lines.length - int(4));
      writeFileSync(path, lines.slice(0, keep).join("\n") + (coin() && lines[keep] ? "\n" + lines[keep].slice(0, int(lines[keep].length)) : "\n"));
    } catch {}
    const server = (world.server = { name: "server", on: [], off: 0, version });
    as(server, () => { server.s = store(less()); if (world.file) keep(server.s, path); server.r = record(server.s); });
    say("the server starts\n     ", norm(server.s));
  };
  const accept = (w) => {
    if (!world.server) return cut(w);
    w.a.readyState = w.b.readyState = 1; w.server = world.server;
    as(w.server, () => serve(w.server.s, w.b, { canWrite, onError: (e) => bad("the server could not read a message: " + e.message) }));
    fire(w.tab, w.a.on.open);
  };
  const cut = (w) => {
    world.wires = world.wires.filter((x) => x !== w);
    w.a.readyState = w.b.readyState = 3;
    if (w.server && !w.server.closed) fire(w.server, w.b.on.close);
    if (!w.tab.closed) fire(w.tab, w.a.on.close);
  };
  /** The next message of one connection, in one direction */
  const deliver = (w, toServer) => {
    const end = toServer ? w.b : w.a, who = toServer ? w.server : w.tab;
    if (!end.q.length) return;
    const data = end.q.shift();
    if (who.closed) return;
    say(w.tab.name, toServer ? "> server" : "< server", data);
    try {
      fire(who, end.on.message, { data });
    } catch (e) {
      // The next version of the server runs already. So this one can only say what it knew before, and it ends as soon as it has to write something down
      if (!world.olds.includes(who) || !/Somebody else has written/.test(e.message)) throw e;
      world.last = readFileSync(path, "utf8").split("\n").at(-2);
      return endOld(who);
    }
    // It got these, and decided about them. It forgets what was deleted 30 days ago, so later one cannot ask it
    if (toServer) for (const [n, name] of JSON.parse(data).ops || []) world.done.set(name, Math.max(n, world.done.get(name) || 0));
    say("      ", norm(who.s));
    check(who);
  };
  const endOld = (old) => { world.olds = world.olds.filter((x) => x !== old); old.closed = true; ended++; say("the old server ends"); for (const w of [...world.wires]) if (w.server === old) cut(w); };
  /** What the old server wrote last is in the file, and the new one reads it as soon as it writes something itself. */
  const lastWords = () => world.last && readFileSync(path, "utf8").endsWith(world.last + "\n");
  const stopServer = () => { const old = world.server; world.server = null; old.closed = true; say("the server ends"); for (const w of [...world.wires]) if (w.server === old) w.dead ? 0 : cut(w); };

  const newBrowser = () => {
    const b = {}, kind = storm ? pick(["saved", "saved", "nothing", "channel"]) : "saved";
    const off = mode === "clocks" || (storm && coin(0.3)) ? pick([0, 0, 50, 2e4, 5e4, -4e4, 6e5, -6e5, 3e6, -3e6, 9e7, -9e7]) : 0;
    const disk = Object.create({
      get length() { return Object.keys(disk).length; },
      key(i) { return Object.keys(disk)[i] ?? null; },
      getItem(k) { return Object.hasOwn(disk, k) ? disk[k] : null; },
      setItem(k, v) { if (b.full && size(k) + v.length > b.full) throw Error("full"); disk[k] = v; tell({ key: k, newValue: v }); },
      removeItem(k) { delete disk[k]; tell({ key: k, newValue: null }); },
    });
    const size = (but) => Object.keys(disk).reduce((n, k) => n + (k === but ? 0 : disk[k].length), 0); b.size = size;
    const tell = (e) => { for (const t of b.tabs) if (t !== me) t.news.push({ ...e, storageArea: disk }); };
    Object.assign(b, { name: "b" + world.browsers.length, kind, off, disk, tabs: [], count: 0 });
    world.browsers.push(b);
    return b;
  };
  const open = (b) => {
    const t = { name: b.name + "." + b.count++, b, on: [], off: b.off, news: [], expect: undefined };
    b.tabs.push(t); world.tabs.push(t);
    if (b.tabs.length > 1) b.many = true;
    const disk = b.kind === "saved" ? Object.values(b.disk).map((x) => JSON.parse(x)) : [], newest = disk.map((m) => m.of).sort().at(-1);
    as(t, () => {
      t.s = store(first()); t.h = history(t.s, { maxEntries: 1000 }); t.r = record(t.s);
      measured(t);
      if (b.kind === "saved") t.save = persist(t.s, "board", b.disk);
      if (b.kind === "channel") {
        t.channel = [];
        sync(t.s, { postMessage: (data) => { for (const o of b.tabs) if (o !== t) o.news.push({ data }); }, addEventListener: (type, fn) => type === "message" && t.channel.push(fn) });
      }
      t.link = sync(t.s, () => wire(t, world).a);
    });
    say(t.name, "is opened\n     ", norm(t.s));
    // What was deleted so long ago is forgotten now, with all that was in it
    const old = disk.flatMap((m) => [...(m.sure || []), ...(m.ops || [])]).filter((op) => op[2].at(-1) === true && !op[3] && (process.env.FORGET || op[0] < now + b.off - 30 * 864e5)).map((op) => JSON.stringify(op[2].slice(0, -1)).slice(0, -1));
    for (const m of disk) for (const op of [...(m.of === newest ? m.sure || [] : []), ...(m.ops || [])]) if (op[2].length && !knows(t.r, op) && !hidden(t.r, op) && !old.some((path) => JSON.stringify(op[2]).startsWith(path))) bad("what is on the device is not there after a reload", `\n ${t.name} does not know ${JSON.stringify(op)}`);
    check(t);
    return t;
  };
  const close = (t) => {
    say(t.name, "is closed");
    t.closed = true;
    t.b.tabs = t.b.tabs.filter((x) => x !== t); world.tabs = world.tabs.filter((x) => x !== t);
    for (const w of [...world.wires]) if (w.tab === t && coin()) cut(w); // or what it said last still arrives
  };
  /** An app can also end it by itself, for example when a component goes. What it wrote right before that counts too */
  const leave = (t) => {
    if (coin(0.6)) return close(t);
    who = t.name; writes++;
    as(t, () => { if (t.s.own) t.s.own[t.name] = ++c; if (coin()) t.save?.(); t.link(); t.save?.(); });
    t.expect = t.s.own?.[t.name]; t.acted = true; world.left.set(t.name, t);
    say(t.name, "changes something and ends it\n     ", norm(t.s));
    close(t);
  };
  const hear = (t) => {
    const e = t.news.shift();
    if (!e) return;
    say(t.name, "hears of another tab", JSON.stringify(e));
    if (t.channel) fire(t, t.channel, e); else fire(t, t.on.filter((x) => x.type === "storage").map((x) => x.fn), e);
    say("      ", norm(t.s));
    check(t);
  };
  /** The store shows what the changes say, and my own part is as I left it */
  // Two tabs of a device with a wrong clock can hear of the server for the first time at the same moment. Then each measures on its own how wrong the
  // clock is, and between them is the time that the answers took. So within this time nobody knows in which order something was done on this device
  const measured = (t) => {
    const { clock } = t.r;
    t.r.clock = (ahead) => { (t.b.aheads ||= new Set()).add(ahead); clock(ahead); };
  };
  const apart = (b) => b.many && b.aheads?.size > 1;
  const check = (p) => {
    if (process.env.FORGET) { note(); if (p.b) stays(p); }
    const x = norm(p.s), y = norm(build(p.r.root));
    if (x !== y) bad("the store shows something else than its changes", "\n " + p.name + "\n store   " + x + "\n changes " + y);
    // With a small memory something deleted can come back, if a tab has never heard that it was deleted and all others have forgotten it. For the rest see stays()
    if (p.b && own() && p.acted && !apart(p.b) && p.s.own[p.name] !== p.expect && !(process.env.FORGET && p.expect === undefined)) bad("my own part is not as I left it", "\n " + p.name + " wrote " + p.expect + ", it is " + p.s.own[p.name]);
    if (p.b) honest(p);
  };
  /** What the server tells a page that says "I know all up to `at`" */
  const hello = (at) => {
    const { server } = world; let hear, m;
    as(server, () => { const end = serve(server.s, { addEventListener: (type, fn) => type === "message" && (hear = fn), send: (text) => (m = JSON.parse(text)) }); hear({ data: JSON.stringify({ hi: server.r.root.o[1], at }) }); end(); });
    return m;
  }, asked = (at) => hello(at).ops;
  const same = (a, b) => a[0] === b[0] && a[1] === b[1], later = (a, b) => a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]);
  // Before a tab has heard of the server, its changes have a number by the clock of the device. Later the same change has another number, in
  // some tabs earlier than in others and on the disk. So compare them as somebody sees them who has heard of the server
  const right = (op, ...tabs) => { const ahead = tabs.find((r) => r.ahead !== undefined)?.ahead; return op?.[1][0] === "~" && ahead !== undefined ? [op[0] - ahead, op[1].slice(1), ...op.slice(2)] : op; };
  /** It has this change, or something later is there */
  const knows = (r, op, by = r) => op[2].some((_, i) => { const o = right(r.place(op[2].slice(0, i + 1))?.o, r, by), x = right(op, r, by); return o && (same(o, x) || later(o, x)); });
  // Is it a mistake that r does not know this change? What is inside of something that is gone leaves the device, and after 30 days also
  // that it is gone. Nobody misses it there: who brings it back tells it again, and so does the server. That it is gone, some know earlier than others
  const marks = (op, look) => op[2].some((_, i) => look([...op[2].slice(0, i + 1), true], op[2].at(-1) === true && i === op[2].length - 2));
  const hidden = (r, op) => marks(op, (mark, own) => !own && r.place(mark)?.o?.[3] === 0);
  // With a small memory (FORGET) nobody may know any more that something was deleted. So here is the last word about each place, from all who knew it at some
  // time: is it there (`true` at the end), and the last whole value of it. What is older than that is no miss, and a deletion can be forgotten at any time
  const last = new Map(), ends = new Map(), key = JSON.stringify, latest = (ops) => ops.reduce((a, b) => (b && (!a || later(b, a)) ? b : a), undefined);
  const note = () => {
    if (world.server) for (const op of every(world.server.r.root)) if (op[2].at(-1) === true && !op[3] && !ends.has(key(op))) ends.set(key(op), hello(1e15).at);
    const all = [world.server, ...world.tabs].flatMap((t) => (t ? [t.r] : [])), places = new Set(all.flatMap((r) => every(r.root)).filter((op) => op[2].at(-1) === true).map((op) => key(op[2].slice(0, -1))));
    for (const k of new Set([...places, ...last.keys()])) {
      const path = JSON.parse(k), [end, whole] = [[...path, true], path].map((x) => latest(all.map((r) => r.place(x)?.o))), was = last.get(k) || [];
      last.set(k, [end || was[0], whole || was[1]]);
    }
  };
  const forgotten = (op) => (op[2].at(-1) === true && !op[3]) || op[2].some((_, i) => {
    const [end, whole] = last.get(key(op[2].slice(0, i + 1))) || [];
    return end && !end[3] && (!whole || !later(whole, end) || later(whole, op));
  });
  const old = (op, by, off = 0) => process.env.FORGET ? forgotten(op) : marks(op, (mark) => [by, ...world.tabs.map((t) => t.r)].some((r) => { const o = r.place(mark)?.o; return o && !o[3] && o[0] < now + Math.max(0, off) - 30 * 864e5; }));
  /**
   * What a tab knew to be deleted stays away, also when it has forgotten that: until somebody puts it there anew, or the server starts with something else.
   * Only what the server knew to be deleted too. If it hears first that something is gone that it has never seen, it does not take that, and the rest is still on its way
   */
  const stays = (t) => {
    const { r } = t, start = r.root.o[1];
    if (t.start !== start) t.ends = new Map(), t.start = start;
    for (const op of every(r.root)) if (op[2].at(-1) === true) { const k = key(op[2].slice(0, -1)); if (op[3]) t.ends.delete(k); else t.ends.set(k, op); }
    for (const [k, end] of t.ends) {
      const place = r.place(JSON.parse(k)), whole = place?.o;
      if (whole && later(whole, end)) t.ends.delete(k);
      // The server hears of what is in `wait`, and says in its answer that it is gone. And it gives a deletion from the future another number: this tab may only know that something came after it.
      // ends: when the server has heard that it is gone. Who does not know all up to there yet will hear of it
      else if (whole && !place.c?.get(true)?.o && !r.wait.has(whole) && end[0] < now + 6e4 && r.at >= ends.get(key(end)))
        bad("a tab shows again what it knew to be deleted", `\n ${t.name} ${key(whole)} deleted by ${key(end)}`);
    }
  };
  // Somebody on this device brought it back, or put something else there, and the server did not hear of that yet. It will answer with all that is in there
  const back = (r, op) => marks(op, (mark) => { const o = r.place(mark)?.o; return o && o[3] && r.wait.has(o); }) || op[2].some((_, i) => i < op[2].length - 1 && r.wait.has(r.place(op[2].slice(0, i + 1))?.o));
  const misses = (r, op, by, off) => !knows(r, op, by) && !hidden(r, op) && !old(op, by, off);
  /** Whoever says "I know all up to here" gets nothing older any more. So it has to be true, at any time: for each tab, and for a tab that would be opened now */
  const claims = (name, r, off) => {
    if (!world.server || r.root.o[1] !== world.server.r.root.o[1]) return;
    const comes = new Set(asked(r.at).map((op) => op[0] + op[1] + JSON.stringify(op[2])));
    for (const op of asked(-1)) if (op[2].length && !comes.has(op[0] + op[1] + JSON.stringify(op[2])) && !back(r, op) && misses(r, op, world.server.r, off))
      bad("somebody says that he knows more than he does", `\n ${name} at ${r.at} does not know ${JSON.stringify(op)}`);
  };
  let looks = 0;
  const honest = (t) => {
    if (++looks % (process.env.EVERY || 4)) return; // it takes long, so not each time. EVERY=1 finds the first moment
    const { random } = Math, time = now; let n = 0; Math.random = () => (n = (n + 0.0618034) % 1); // what this does here has no effect on what comes
    now += 5; // two starts within one millisecond have no order
    try {
      claims(t.name, t.r, t.b.off);
      if (world.server && world.file && !(looks % 3) && !lastWords()) { // somebody can pull the plug at any time
        const s = as({ name: "reader", on: [], off: 0 }, () => { const s = store({}); keep(s, copy()); return s; }), a = norm(s), b = norm(world.server.s);
        if (a !== b) bad("the file has something else than the server, in between", "\n server " + b + "\n file   " + a);
      }
      if (t.b.kind !== "saved") return;
      const disk = Object.create({ get length() { return Object.keys(this).length; }, key(i) { return Object.keys(this)[i]; }, getItem(k) { return this[k] ?? null; }, setItem(k, v) { this[k] = v; }, removeItem(k) { delete this[k]; } });
      for (const k of Object.keys(t.b.disk)) if (k.startsWith("jods:")) disk[k] = t.b.disk[k];
      as({ name: "reader", on: [], off: 0 }, () => { const s = store(first()); persist(s, "board", disk); const r = record(s);
        claims("who reads the disk of " + t.b.name, r);
        // After a reload without a connection people see what is on the device
        if (sure) for (const o of t.b.tabs) if (o.r.root.o[1] === r.root.o[1]) for (const op of every(o.r.root)) if (op[2].length && !o.r.wait.has(op) && !(process.env.FORGET && hidden(o.r, op)) && !back(r, op) && misses(r, op, o.r)) bad("what a tab has from the server is not on the device", "\n " + o.name + " " + JSON.stringify(op));
        // A tab can be killed at any time. So what it did is on the device, if the server does not have it and did not decide about it. It did
        // if it knows that this was in something that somebody deleted.
        // A tab that had not heard of a server keeps only that something is gone, and not what was in there. That is enough: nobody else had seen it
        // Another tab can have written that anew for the server that it heard of. Then it counts for who made the thing and deleted it, both without the server
        const read = (texts) => texts.filter(Boolean).map((x) => JSON.parse(x)).flatMap((m) => (m.ops || []).map((x) => [...x, m.of < "!" || x[1].replace("~", "")])).filter((x) => x[2].at(-1) === true && !x[3]).map((x) => [JSON.stringify(x[2].slice(0, -1)).slice(0, -1), x.at(-1)]);
        const lines = read(Object.keys(t.b.disk).filter((k) => k.startsWith("jods:")).map((k) => t.b.disk[k]));
        // Or this tab still has to read that it is gone. A server that has never seen it does not take that, and then it is not on the disk any more
        const alone = (op, o) => [...lines, ...read(o.news.map((e) => e.newValue))].some(([path, by]) => JSON.stringify(op[2]).startsWith(path) && (by === true || by === op[1].replace("~", "")));
        if (own() && world.server && !apart(t.b)) for (const o of t.b.tabs) for (const own of o.r.wait) { const op = right(own, o.r, r, { ahead: 0 }); if (!knows(r, op, o.r) && !old(op, o.r) && !(o.r.root.o[1] < "!" && hidden(r, op)) && !hidden(world.server.r, op) && !alone(op, o) && !knows(world.server.r, op) && !(op[0] <= world.done.get(op[1]))) bad("what the server does not have yet is not on the device", "\n " + o.name + " " + JSON.stringify(op)); }
      });
    } finally { Math.random = random; now = time; }
  };
  // Nobody else writes to the part of a tab, so it stays as it was left
  const own = () => sure && !canWrite;
  const task = (t) => {
    const l = t.s.todo, row = l.length && pick([...l]), what = row ? rnd() : 0;
    if (what < 0.3) { const id = "r" + who + ++c; made.set(id, t); l.splice(int(l.length + 1), 0, { id, t: who + "-" + ++c, d: who + "-" + ++c }); return; }
    if (what < 0.8) { const k = coin() ? "t" : "d"; before.add(row[k]); row[k] = who + "-" + ++c; }
    else if (what < 0.9) l.splice(int(l.length), 0, l.splice(l.indexOf(row), 1)[0]);
    else removed.add(row.id), l.splice(l.indexOf(row), 1);
  };
  const act = (t) => {
    who = t.name; writes++;
    as(t, () => {
      if (plain) for (let k = int(3); k--; ) task(t);
      else if (coin(0.2)) return t.old ? 0 : (t.undid = true, coin(0.6) ? t.h.undo() : t.h.redo());
      if (coin(0.4)) t.s.own[t.name] = ++c;
      if (coin(0.2)) t.s.last = t.name + ":" + ++c;
      if (canWrite && coin(0.2)) t.s.locked = t.name;
      for (let k = int(3); k--; ) change(t.s, true);
    });
    t.expect = t.s.own?.[t.name]; t.acted = true;
    world.left.set(t.name, t);
    say(t.name, "changes something\n     ", norm(t.s));
    check(t);
  };

  startServer();
  for (let k = tabs ? 1 : 1 + int(3); k--; ) open(newBrowser());
  for (let k = ((tabs ? 25 : 15) + int(40)) * LONG; k--; ) {
    const t = world.tabs.length ? pick(world.tabs) : open(pick(world.browsers)), w = world.wires.length ? pick(world.wires) : null;
    pick([
      ...Array(8).fill(() => act(t)),
      ...Array(8).fill(() => w && !w.a.readyState ? accept(w) : w && deliver(w, coin())),
      ...Array(4).fill(() => { for (const w of [...world.wires]) if (!w.a.readyState) accept(w); for (let q = 9; q--; ) for (const w of world.wires) deliver(w, true), deliver(w, false); }),
      ...Array(3).fill(() => hear(t)),
      ...Array(tabs ? 5 : 0).fill(() => { for (let q = 1 + int(4); q--; ) hear(t); }), ...Array(tabs ? 4 : 0).fill(() => (t.b.tabs.length < 5 ? open(t.b) : close(t))),
      () => pass(pick([100, 1000, 5000, 40000])), () => pass(pick([100, 1000, 5000, 40000])),
      () => w && cut(w), () => w && coin(0.5) && cut(w),
      () => { now += pick([2, 60, 600]) * 6e4; }, // all sleep, and what is on its way comes later
      () => storm && w && (w.dead = true),
      () => { if (storm) for (const b of world.browsers) if (b.kind === "saved") b.full = coin(0.4) && b.size() + int(3000); },
      () => coin(0.4) && (version = 2), () => {
        // What was deleted so long ago is forgotten when the server starts. So nobody can take steps back that are older than that
        for (let k = 99; k--; ) for (const t of world.tabs) hear(t); // a tab does not wait for weeks to hear of another one
        now += 40 * 864e5; world.weeks = true; for (const t of world.tabs) t.old = true;
        if (coin()) world.server && stopServer(), startServer();
      },
      ...(odd ? [() => { who = t.name; as(t, () => { const box = t.s.boxes?.length && pick([...t.s.boxes]); if (box?.rows?.push) box.rows.push({ id: who + ++c, n: 0 }); }); }] : []),
      () => coin(0.5) && open(coin(0.6) ? t.b : newBrowser()),
      () => leave(t), () => { leave(t); open(t.b); },
      () => coin(0.5) && (world.server && stopServer(), startServer()),
      () => coin(0.3) && world.server && stopServer(),
      () => { if (coin(0.5) && world.server && world.file) world.olds.push(world.server), overlaps++, startServer(); }, () => world.olds[0] && coin(0.3) && endOld(world.olds[0]),
      () => world.server && (as(world.server, () => { who = "server"; change(world.server.s, true); }), say("the server changes something\n     ", norm(world.server.s))),
    ])();
    if (!world.server && coin(0.2)) startServer();
  }

  // Now all goes well for a while
  say("--- all goes well from here on");
  for (const old of [...world.olds]) endOld(old);
  if (!world.server) startServer();
  for (const b of world.browsers) b.full = false;
  for (const b of world.browsers) if (!b.tabs.length) open(b);
  const busy = () => world.wires.some((w) => !w.a.readyState || w.a.q.length || (w.b.q.length && !w.server.closed)) || world.tabs.some((t) => t.news.length || !t.link.open);
  for (let k = 0; k < 40 && (busy() || k < 12); k++) {
    pass(8000);
    for (let q = 0; q < 99 && world.wires.some((w) => !w.a.readyState || w.a.q.length || w.b.q.length) | world.tabs.some((t) => t.news.length); q++) {
      for (const w of [...world.wires]) if (!w.a.readyState) accept(w); else if (w.tab.closed && !w.b.q.length) cut(w); else deliver(w, true), deliver(w, false);
      for (const t of world.tabs) hear(t);
    }
  }
  const all = [world.server, ...world.tabs], end = norm(world.server.s);
  for (const t of world.tabs) {
    if (!t.link.open) bad("a tab is not connected in the end", "\n " + t.name);
    if (norm(t.s) !== end) bad("a tab has something else than the server in the end", "\n server " + end + "\n " + t.name + "   " + norm(t.s));
    if (t.link.waiting) bad("a tab waits for something in the end", "\n " + t.name + " " + JSON.stringify([...t.r.wait]));
  }
  if (world.file && !lastWords()) { // what is in the file is all that the server has
    version = world.server.version;
    const s = as({ name: "reader", on: [], off: 0 }, () => { const s = store(less()); keep(s, copy()); return s; });
    if (norm(s) !== end) bad("the file has something else than the server", "\n server " + end + "\n file   " + norm(s));
  }
  if (plain) for (const [id, t] of made) {
    const rows = world.server.s.todo.filter((x) => x.id === id), [row] = rows; strict++;
    // The server remembers for 30 days what was removed, and what it has of a page with a wrong clock
    if (removed.has(id)) { if (row && !world.weeks) bad("a task that was removed is there", "\n " + JSON.stringify(row)); }
    else if (rows.length !== 1) bad(row ? "a task is there twice" : "a task is lost", "\n " + id + " by " + t.name);
    else for (const k of ["t", "d"]) if (before.has(row[k]) && !(world.weeks && mode === "clocks")) bad("an old text is back that somebody had changed", "\n " + JSON.stringify(row));
  }
  for (const [name, t] of world.left) if (own()) { if (apart(t.b)) { loose++; continue; } kept++; if (world.server.s.own[name] !== t.expect) bad("what somebody did is lost", "\n " + name + " left " + t.expect + ", the server has " + world.server.s.own[name]); }
};
const until = real() + seconds * 1000, least = +(process.env.LEAST || 0); // so many programs in any case, also when the machine is slow
for (let k = +(process.env.SEED || process.env.FROM || 1); real() < until || programs < least; k++) {
  for (const mode of modes) {
    title = k + " " + mode; programs++;
    try { run(mode); } catch (e) { if (typeof e !== "string") try { bad("error: " + e.message, e.stack.split("\n").slice(0, 9).join("\n")); } catch {} }
  }
  if (process.env.SEED) break;
}
rmSync(folder, { recursive: true });
console.log(`${programs} programs, ${writes} times somebody changed something, ${kept} tabs whose own part has to be there in the end${loose ? ` (${loose} more on a device whose tabs do not agree about its clock)` : ""}, ${strict} tasks followed one by one, ${overlaps} times two servers at once, wrong:`, wrongs);
process.exit();

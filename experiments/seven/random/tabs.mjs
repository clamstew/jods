// persist() of jods/live in several tabs: random programs in a storage that works as in Chrome.
//
//   node tabs.mjs [seconds] [tabs]      SEED=<n> repeats one program, LOG=1 prints it, FROM=<n> starts there
//   PAUSE=100   about one write in 100 ms, in all tabs together. Without it the programs are denser than people can be
//   BURST=1     all tabs write in the same few milliseconds, and then nobody for a while, as with a timer in each
//   STAY=1      no tab is closed. LAST=1 is kept for old commands; jods/live has no small-persist comparison
//   FULL=1      now and then a tab cannot save, as with a storage that is full. SLEEP=1: a tab hears nothing for a while, also as with the Back button
//   UNDO=1      with undo and redo. Then the check is another one: they may only change what this tab did
//
// Each process of the browser has its own copy of the storage. A write is there at once in the own copy, and goes to the browser,
// which puts all writes in one order and tells every process. A copy does not take over what the browser tells as long as an own
// write to this key is on its way. The `storage` event comes later still. Some tabs share a process.
//
// After each program: do all tabs, the storage and a new tab show the same? Was nothing lost? A value that nobody who saw it has
// replaced has to be there. Each row that somebody added is there, if nobody took it out. What was taken out is gone.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const out = here("./tabs-jods.mjs");
const { build } = createRequire(createRequire(here("../../../package.json")).resolve("vite"))("esbuild");
if (!process.env.KEEP) await build({
  stdin: { contents: `export { store, json, flush, onUpdate } from "./src/index"; export { history } from "./src/history/index"; export { persist } from "./src/live/index"`, resolveDir: here("../../.."), loader: "ts" },
  bundle: true, format: "esm", outfile: out, define: { "process.env.NODE_ENV": '"production"' }, logLevel: "error",
});
const listeners = new Set();
globalThis.document ||= {};
const shows = new Set();
globalThis.addEventListener = (type, fn) => type === "storage" ? listeners.add(fn) : type === "pageshow" && shows.add(fn);
globalThis.removeEventListener = (type, fn) => (listeners.delete(fn), shows.delete(fn));
const { store, json, flush, history, persist } = await import(out);

const later = [];
globalThis.queueMicrotask = (fn) => fn === flush || later.push(fn); // flush() is called after each task anyway

const seconds = +process.argv[2] || 5, most = +process.argv[3] || 4, one = process.env.SEED;
const sorted = (v) => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v;
const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
const ours = (name) => /^jods:\w+$/.test(name?.split("/", 1)[0]) && name.slice(name.indexOf("/")) === "/app";

function program(seed) {
  let s = seed * 2654435761 >>> 0 || 1;
  const random = (n) => ((s ^= s << 13, s ^= s >>> 17, s ^= s << 5, s >>>= 0), s % n);
  const say = (...x) => process.env.LOG && console.log(...x);
  // Short names for the texts, by the two lines of spaces and tabs at their end
  const called = new Map([["", "nothing"]]), name = (x) => called.get(x) || (called.set(x, "T" + called.size), called.get(x));
  const brief = (value) => value ? `${String(value).split("\n").slice(1).map(name)} ${String(value).split("\n")[0].replace(/"/g, "")}` : value;
  Math.random = () => (random(4294967295) + 0.5) / 4294967296;

  // The clock: tasks in the order of their time
  let now = 0, count = 0;
  const tasks = [];
  const at = (time, fn) => tasks.push([time, count++, fn]);
  /** Messages from one to another keep their order. */
  const line = (slow) => {
    let last = 0;
    return (fn) => at((last = Math.max(last, now + 1 + random(slow))), fn);
  };
  const run = () => {
    while (tasks.length) {
      tasks.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const [time, , fn] = tasks.shift();
      now = time;
      if (count > 5e3) throw Error("it never ends");
      fn();
      flush();
      while (later.length) later.shift()();
      flush();
    }
  };

  const pause = +process.env.PAUSE, slow = pause ? 5 : [2, 5, 30][random(3)], browser = new Map(), processes = [];
  const start = () => {
    const p = { copy: new Map(browser), open: new Map(), tabs: new Set(), up: line(slow), down: line(slow) };
    processes.push(p);
    return p;
  };
  const tell = (tab, key, before, value) => {
    const p = tab.process;
    p.open.set(key, (p.open.get(key) || 0) + 1);
    p.up(() => {
      if (value === null) browser.delete(key);
      else browser.set(key, value);
      for (const q of processes) q.down(() => {
        if (q === p) p.open.set(key, (p.open.get(key) || 1) - 1);
        else if (!(q.open.get(key) > 0)) {
          if (value === null) q.copy.delete(key);
          else q.copy.set(key, value);
        }
        for (const t of q.tabs) if (t !== tab) t.events(() => {
          if (t.closed) return;
          if (t.asleep) return void t.missed.push([key, before, value]);
          say(now, t.name, "hears of", key, brief(value));
          for (const fn of listeners) fn({ key, oldValue: before, newValue: value, storageArea: t.storage });
        });
      });
    });
  };
  const write = (tab, key, value) => {
    const p = tab.process, old = p.copy.get(key) ?? null;
    if (old === value) return;
    p.copy.set(key, value);
    say(now, tab.name, "saves", key, brief(value));
    tell(tab, key, old, value);
  };
  const drop = (tab, key) => {
    const p = tab.process, old = p.copy.get(key) ?? null;
    if (old === null) return;
    p.copy.delete(key);
    say(now, tab.name, "drops", key);
    tell(tab, key, old, null);
  };
  let tabs = [], names = 0, values = 0;
  // Who replaced what: `gone` has all values that somebody saw and replaced. rows: what was added and taken out
  const gone = new Set(), written = new Map(), added = new Set(), removed = new Set();
  const open = () => {
    const p = processes.length && random(3) ? processes[random(processes.length)] : start();
    const tab = { name: "t" + names++, process: p, events: line(slow) };
    tab.storage = {
      get length() { return p.copy.size; },
      key: (i) => [...p.copy.keys()][i] ?? null,
      getItem: (k) => p.copy.get(k) ?? null,
      setItem: (k, value) => { if (tab.full) throw Error("Quota"); write(tab, k, String(value)); },
      removeItem: (k) => drop(tab, k),
    };
    p.tabs.add(tab);
    tab.app = store({ title: "", n: 0, list: [], look: { size: 1, color: "red" }, tags: [] });
    tab.stop = persist(tab.app, "app", tab.storage);
    tab.undo = history(tab.app);
    say(now, tab.name, "opens in process", processes.indexOf(p), JSON.stringify(tab.app));
    tabs.push(tab);
    return tab;
  };
  const close = (tab) => {
    say(now, tab.name, "closes");
    tab.closed = true;
    tab.stop();
    tab.process.tabs.delete(tab);
    tabs = tabs.filter((t) => t !== tab);
  };
  /** Writes a new value at a place, and notes which one it replaced. */
  const set = (o, k, place) => {
    const value = place + "=" + ++values;
    gone.add(o[k]);
    written.set(value, place);
    o[k] = value;
  };
  // Who wrote this value, added or took out this row? For undo
  const by = new Map(), things = (app) => {
    const all = new Map([["title", app.title], ["size", app.look.size], ["color", app.look.color]]);
    for (const row of app.list) {
      all.set(row.id, "is there");
      for (const k of ["text", "done"]) all.set(row.id + "." + k, row[k]);
      for (const x of row.sub) all.set(row.id + "." + x.id, "is there"), all.set(row.id + "." + x.id + ".text", x.text);
    }
    for (const tag of app.tags) all.set(tag, "is there");
    return all;
  };
  const storedOf = (tab) => {
    const copy = tab.process.copy;
    if (![...copy.keys()].some(ours)) return new Map();
    const disk = {
      get length() { return copy.size; },
      key: (i) => [...copy.keys()][i] ?? null,
      getItem: (k) => copy.get(k) ?? null,
      setItem() {},
      removeItem() {},
    };
    const snap = store({ title: "", n: 0, list: [], look: { size: 1, color: "red" }, tags: [] });
    const stop = persist(snap, "app", disk);
    flush();
    const out = things(json(snap));
    stop();
    return out;
  };
  const step = (tab, fn, undo) => {
    // Another tab may have written, and this one sees it only now: that is not from undo either
    const before = things(json(tab.app)), stored = storedOf(tab);
    fn();
    flush();
    const after = things(json(tab.app));
    for (const k of new Set([...before.keys(), ...after.keys()])) if (before.get(k) !== after.get(k)) {
      const who = by.get(k) || by.set(k, new Set()).get(k);
      // What is in a row goes and comes with it
      const row = k.split(".").map((_, i, all) => all.slice(0, i).join(".")).find((p) => by.get(p)?.has(tab.name) && before.get(p) !== after.get(p));
      if (undo && !who.has(tab.name) && !row && stored.get(k) !== after.get(k)) wrong.push(`undo in ${tab.name} changed ${k}, which is not from there: ${before.get(k)} -> ${after.get(k)}`);
      if (!undo) who.add(tab.name);
    }
  };
  const wrong = [];
  console.error = (text, e) => e?.message === 'Quota' || wrong.push(`${text} ${e?.message}`);
  const wake = (tab) => {
    if (!tab.asleep) return;
    tab.asleep = false; const missed = tab.missed; tab.missed = [];
    say(now, tab.name, "wakes up", tab.cache ? "from the cache" : "");
    if (tab.cache) for (const fn of [...shows]) fn({ type: "pageshow", persisted: true });
    else for (const [key, oldValue, newValue] of missed) { for (const fn of [...listeners]) fn({ type: "storage", key, oldValue, newValue, storageArea: tab.storage }); flush(); }
  };
  const act = (tab) => {
    if (tab.closed) return;
    if (process.env.SLEEP) { if (tab.asleep) { if (!random(3)) wake(tab); return; } if (!random(8)) { tab.asleep = true; tab.missed = []; tab.cache = random(2); say(now, tab.name, "falls asleep"); return; } }
    if (process.env.FULL && !random(5)) { tab.full = !tab.full; tab.wasFull = true; say(now, tab.name, tab.full ? "is full" : "has room again"); return; }
    if (process.env.UNDO) {
      if (random(3)) step(tab, () => change(tab));
      else step(tab, () => (random(3) ? tab.undo.undo() : tab.undo.redo()), true);
      say(now, tab.name, "undo:", tab.undo.currentIndex, "of", tab.undo.length, JSON.stringify(tab.app));
    } else change(tab);
  };
  const change = (tab) => {
    const { app } = tab, row = app.list[random(app.list.length || 1)];
    const what = random(14);
    if (what < 2) set(app, "title", "title");
    else if (what === 2) set(app.look, random(2) ? "size" : "color", "look");
    else if (what < 6 || !row) {
      const id = "r" + ++values;
      added.add(id);
      app.list.splice(random(app.list.length + 1), 0, { id, text: "", done: "", sub: [] });
    } else if (what < 9) set(row, random(2) ? "text" : "done", row.id);
    else if (what === 9) {
      removed.add(row.id);
      app.list.splice(app.list.indexOf(row), 1);
    } else if (what > 12 && app.tags.length) removed.add(app.tags.splice(random(app.tags.length), 1)[0]);
    else if (what > 11) {
      const tag = "g" + ++values;
      added.add(tag);
      app.tags.splice(random(app.tags.length + 1), 0, tag);
    } else if (what === 10) app.list.splice(random(app.list.length), 0, app.list.splice(app.list.indexOf(row), 1)[0]);
    else {
      const id = "s" + ++values;
      added.add(id);
      row.sub.push({ id, text: "" });
      set(row.sub[0], "text", row.sub[0].id);
    }
    say(now, tab.name, ["title", "title", "look", "adds", "adds", "adds", "field", "field", "field", "removes", "moves", "sub", "tag", "tag"][what], row?.id, "wrote", JSON.stringify(app));
  };

  // As with a timer in every tab: all write in the same few milliseconds, and then nobody for a while
  const burst = process.env.BURST;
  const fast = pause ? 2 * pause : random(2) ? 4 : 60;
  for (let i = 1 + random(most); i--; ) open();
  for (let i = 0, time = 0; i < 4 + random(24); i++) {
    time += burst ? (random(4) ? random(4) : 1000) : random(fast);
    at(time, () => {
      if (!tabs.length || !random(14)) open();
      else if (!random(16) && !process.env.STAY) close(tabs[random(tabs.length)]);
      else act(tabs[random(tabs.length)]);
    });
  }
  run();
  // all are awake and have room again; who was full writes once more
  for (const t of tabs) { t.full = false; if (t.asleep) at(now + 1000, () => wake(t)); }
  run();
  for (const t of tabs) if (t.wasFull) { at(now + 1000 + random(1000), () => { say(now, t.name, "writes once more"); t.app[t.name] = ++values; }); }
  run();
  const last = open(), found = json(last.app);
  for (const t of tabs) if (!same(json(t.app), found)) wrong.push(`${t.name} shows ${JSON.stringify(json(t.app))}, a new tab ${JSON.stringify(found)}`);
  if (process.env.UNDO) added.clear(), removed.clear(), gone.clear();
  const rows = new Map(found.list.map((row) => [row.id, row])), subs = new Set(found.list.flatMap((row) => row.sub.map((x) => x.id)));
  for (const tag of found.tags) rows.set(tag, tag);
  for (const id of added) if (id[0] !== "s" && !removed.has(id) && !rows.has(id)) wrong.push(`${id} is lost`);
  for (const id of removed) if (rows.has(id)) wrong.push(`${id} is back`);
  const all = [found.title, found.look.size, found.look.color, ...found.list.flatMap((row) => [row.text, row.done, ...row.sub.map((x) => x.text)])];
  for (const v of all) if (v && gone.has(v)) wrong.push(`${v} was replaced, and is there again`);
  void subs;
  for (const t of [...tabs]) t.stop(), t.undo.destroy();
  return wrong;
}

const end = Date.now() + seconds * 1000;
let programs = 0, bad = 0;
for (let seed = +(one || process.env.FROM || 1); one ? !programs : Date.now() < end; seed++, programs++) {
  let wrong;
  try {
    wrong = program(seed);
  } catch (e) {
    wrong = [e.message];
    listeners.clear();
  }
  if (wrong.length && ++bad <= 4) console.log(`seed ${seed}: ${wrong.slice(0, 3).join("; ").slice(0, 700)}`);
}
console.log(`${programs} programs, ${bad} wrong`);

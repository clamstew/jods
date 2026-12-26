// A small world for the tests: devices with a storage each, tabs, wires that reorder, double and lose, clocks that are wrong.
import { load } from "./build.mjs";
export const lib = await load();
const { state, logOf, history, save, sync } = lib;

export const rng = (seed) => () => ((seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0), ((seed ^ (seed >>> 12)) >>> 0) / 2 ** 32);
let now = 1_700_000_000_000, tab = null, device = null, random = Math.random;
Date.now = () => now + (device?.skew ?? 0);
const { random: realRandom } = Math;
Math.random = () => random();
class Storage {
  setItem(key, text) {
    if (device.full) throw new Error("QuotaExceededError");
    this[key] = text; tell(this, key, text);
  }
  removeItem(key) { if (key in this) { delete this[key]; tell(this, key, null); } }
}
const tell = (storage, key, newValue) => { for (const other of device.tabs) if (other != tab) other.events.push({ type: "storage", key, newValue }); };
Object.defineProperty(globalThis, "localStorage", { get: () => device.storage });
globalThis.addEventListener = (type, fn) => tab?.listeners.push([type, fn]);
console.warn = () => {};

export const json = (s) => JSON.parse(JSON.stringify(s));

export class World {
  constructor(seed, start, { devices = 2, tabs = 1, saving = true, line = true, skew = 0 } = {}) {
    this.r = random = rng(seed * 7919 + 13); this.start = start; this.saving = saving; this.line = line;
    this.devices = Array.from({ length: devices }, () => ({ storage: new Storage(), tabs: [], skew: Math.round((this.r() - 0.5) * 2 * skew), full: false }));
    for (const d of this.devices) for (let i = 0; i < tabs; i++) this.open(d);
  }
  get tabs() { return this.devices.flatMap((d) => d.tabs); }
  pick(list) { return list[Math.floor(this.r() * list.length)]; }
  in(t, fn) { now += 1 + Math.floor(this.r() * 40); [tab, device] = [t, t.device]; try { return fn(); } finally { [tab, device] = [null, null]; } }
  open(d) {
    const t = { device: d, listeners: [], events: [], lines: new Map() };
    d.tabs.push(t);
    this.in(t, () => {
      t.state = state(this.start());
      if (this.saving) save(t.state, "test");
      t.log = logOf(t.state); t.steps = history(t.state);
    });
    if (this.line) for (const other of this.tabs) if (other != t) this.connect(t, other);
    return t;
  }
  connect(a, b) {
    for (const [from, to] of [[a, b], [b, a]]) {
      const line = { queue: [], on: true };
      line.link = this.in(from, () => sync(from.state, (text) => { if (line.on) line.queue.push(text); }));
      from.lines.set(to, line);
    }
    for (const [from, to] of [[a, b], [b, a]]) this.in(from, () => from.lines.get(to).link.hello());
  }
  cut(a, b) { for (const l of [a.lines.get(b), b.lines.get(a)]) { l.on = false; l.queue.length = 0; } }
  mend(a, b) { for (const [x, y] of [[a, b], [b, a]]) { const l = x.lines.get(y); if (!l.on) { l.on = true; } } for (const [x, y] of [[a, b], [b, a]]) this.in(x, () => x.lines.get(y).link.hello()); }
  close(t) {
    t.device.tabs.splice(t.device.tabs.indexOf(t), 1);
    for (const other of t.lines.keys()) { other.lines.get(t).link.stop(); other.lines.delete(t); }
  }
  /** One waiting thing arrives somewhere. False when nothing waits. */
  step(calm) {
    const all = [];
    for (const t of this.tabs) {
      if (t.events.length) all.push(() => { const e = t.events.shift(); this.in(t, () => { for (const [type, fn] of t.listeners) if (type == e.type) fn(e); t.log.flush(); }); });
      for (const [to, line] of t.lines) if (line.queue.length) all.push(() => {
        const at = calm ? 0 : Math.floor(this.r() * line.queue.length);
        const text = line.queue[at];
        if (calm || this.r() > 0.15) line.queue.splice(at, 1); // else it comes twice
        this.in(to, () => to.lines.get(t).link.receive(text));
      });
    }
    if (!all.length) return false;
    this.pick(all)(); return true;
  }
  settle() {
    for (const d of this.devices) d.full = false;
    const { tabs } = this;
    for (let i = 0; i < tabs.length; i++) for (let j = 0; j < i; j++) if (this.line) this.mend(tabs[i], tabs[j]);
    let steps = 0;
    while (this.step(true)) if (++steps > 20000) throw new Error("the peers never get quiet");
    this.steps = steps;
  }
}

/** The simple model: all records in one table, for each key the latest, and from that the data. */
export function model(start, records) {
  const table = new Map(), kinds = new Map();
  const put = (id, key, time, cell) => { const k = JSON.stringify([id, key]), old = table.get(k); if (!old || time >= old.time) table.set(k, { id, key, time, ...cell }); };
  const born = (id) => id.slice(0, id.indexOf("."));
  for (const [id, key, time, value, extra] of [...start, ...records]) {
    if (typeof key == "object") {
      kinds.set(id, Array.isArray(key));
      if (Array.isArray(key)) for (const [k, place, v] of key) put(id, k, born(id), { value: place, extra: v });
      else for (const k in key) put(id, k, born(id), { value: key[k] });
      if (time) put(time, id, born(id), { value });
    } else put(id, key, time, { value, extra });
  }
  // Where each object was moved to last, with "and in no other list"
  const only = new Map();
  for (const [key, c] of table) if (c.key == "\0") { only.set(c.id, c); table.delete(key); }
  const by = new Map();
  for (const cell of table.values()) { if (!by.has(cell.id)) by.set(cell.id, []); by.get(cell.id).push(cell); }
  const open = (v) => (Array.isArray(v) ? build(v[0]) : v);
  const build = (id) => {
    const own = by.get(id) ?? [], flags = new Map(own.filter((c) => c.key[0] == "-").map((c) => [c.key.slice(1), c]));
    const gone = { has: (key) => { const f = flags.get(key), x = own.find((c) => c.key == key)?.extra?.[0] ?? key, o = only.get(x); return f?.value == 1 || (o && o.value != id && [f?.time ?? "", born(x), born(id)].every((time) => time <= o.time)); } };
    const cells = own.filter((c) => (kinds.get(id) ? c.value != null && c.key[0] != "-" && !gone.has(c.key) : c.value !== undefined));
    if (kinds.get(id)) return cells.sort((a, b) => a.value - b.value || (a.key < b.key ? -1 : 1)).map((c) => (c.extra !== undefined ? open(c.extra) : build(c.key)));
    return Object.fromEntries(cells.map((c) => [c.key, open(c.value)]));
  };
  return build("");
}
export const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x == "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

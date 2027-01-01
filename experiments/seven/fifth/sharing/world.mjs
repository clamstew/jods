// A small world: devices with a storage, tabs, a network, a server with a file. All in one process with a fake clock.
import { mkdtempSync, readFileSync, truncateSync, writeFileSync, existsSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const DIST = process.env.DIST || join(dirname(fileURLToPath(import.meta.url)), "../u4/dist");
export const jods = await import(DIST + "/index.js");
export const live = await import(DIST + "/live.js");
export const srv = await import(DIST + "/live-server.js");
export const small = await import(DIST + "/persist.js");
export const { history } = await import(DIST + "/history.js");
export const { store, flush, json } = jods;
export const rng = (seed) => { let a = seed >>> 0; const f = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.int = (n) => Math.floor(f() * n); f.pick = (l) => l[f.int(l.length)]; f.chance = (p) => f() < p; return f; };

const real = { now: Date.now, setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, setInterval, clearInterval };
export class World {
  constructor(seed, { start = 1.8e12 } = {}) {
    this.r = rng(seed); this.now = start; this.heap = []; this.n = 0; this.cur = null; this.dead = new Set(); this.timers = new Map();
    this.dir = mkdtempSync(process.env.TMP_SIM || "/tmp/claude-0/s/136392346579/scratchpad/seven/night20/y4/tmp-");
    this.errors = []; const q = rng(seed + 7e6); Math.random = () => (q() + q() / 2 ** 32) % 1;
    const w = this;
    Date.now = () => Math.floor(w.now + (w.cur?.skew?.() || 0));
    globalThis.setTimeout = (fn, ms = 0) => w.timer(fn, ms);
    globalThis.setInterval = (fn, ms) => w.timer(fn, ms, true);
    globalThis.clearTimeout = globalThis.clearInterval = (id) => w.timers.delete(id);
    globalThis.document = {};
    globalThis.addEventListener = (type, fn) => w.cur?.win.push([type, fn]);
    globalThis.removeEventListener = (type, fn) => { if (w.cur) w.cur.win = w.cur.win.filter(([t, f]) => t !== type || f !== fn); };
    this.conerr = console.error;
    console.error = (...a) => { w.errors.push(a.map((x) => x?.stack?.split("\n").slice(0, 4).join("|") || String(x)).join(" ")); };
  }
  end() { Object.assign(globalThis, { setTimeout: real.setTimeout, clearTimeout: real.clearTimeout, setInterval: real.setInterval, clearInterval: real.clearInterval }); Date.now = real.now; console.error = this.conerr; rmSync(this.dir, { recursive: true, force: true }); delete globalThis.document; }
  timer(fn, ms, every) { const id = ++this.n + 1e6, ctx = this.cur; this.timers.set(id, 1); const go = () => this.at(Math.max(ms, 0), () => { if (!this.timers.has(id)) return; if (!every) this.timers.delete(id); this.in(ctx, fn); if (every) go(); }, ctx); go(); return id; }
  at(ms, fn, ctx) { const e = { t: this.now + ms, n: this.n++, fn, ctx }, h = this.heap; h.push(e); let i = h.length - 1; while (i) { const p = (i - 1) >> 1; if (this.less(h[i], h[p])) { [h[i], h[p]] = [h[p], h[i]]; i = p; } else break; } }
  less(a, b) { return a.t < b.t || (a.t === b.t && a.n < b.n); }
  pop() { const h = this.heap, top = h[0], last = h.pop(); if (h.length) { h[0] = last; let i = 0; for (;;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < h.length && this.less(h[c], h[m])) m = c; if (m === i) break; [h[i], h[m]] = [h[m], h[i]]; i = m; } } return top; }
  /** runs in the name of a tab or a server */
  in(ctx, fn) {
    if (ctx?.dead) return;
    if (ctx?.frozen) { ctx.held.push(fn); return; }
    const was = this.cur; this.cur = ctx;
    try { flush(); const x = fn(); flush(); this.spy?.(ctx); return x; } catch (e) { if (ctx?.onError) ctx.onError(e); else throw e; } finally { this.cur = was; }
  }
  run(ms) { const end = this.now + ms; while (this.heap.length && this.heap[0].t <= end) { const e = this.pop(); this.now = Math.max(this.now, e.t); if (!e.ctx?.dead) e.fn(); } this.now = end; }
}
export class Disk {
  constructor(w) { this.w = w; this.map = new Map(); this.tabs = []; this.quota = Infinity; }
  get length() { return this.map.size; }
  key(i) { return [...this.map.keys()][i] ?? null; }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  size() { let n = 0; for (const [k, v] of this.map) n += k.length + v.length; return n; }
  setItem(k, v) { v = String(v); const old = this.getItem(k); if (this.size() - (old === null ? 0 : old.length + k.length) + k.length + v.length > this.quota) throw Object.assign(Error("QuotaExceededError"), { name: "QuotaExceededError" }); this.map.set(k, v); this.say(k, old, v); }
  removeItem(k) { if (!this.map.has(k)) return; const old = this.map.get(k); this.map.delete(k); this.say(k, old, null); }
  clear() { if (!this.map.size) return; this.map.clear(); this.say(null, null, null); }
  say(key, oldValue, newValue) {
    for (const t of this.tabs) if (t !== this.w.cur && !t.dead) {
      if (t.cached) continue;
      const due = Math.max(t.lastStorage || 0, this.w.now + 1 + this.w.r() ** 4 * (this.slow ?? 2000)); t.lastStorage = due;
      this.w.at(due - this.w.now, () => this.w.in(t, () => t.fire("storage", { type: "storage", key, oldValue, newValue, storageArea: this })), t);
    }
  }
}
/** Two ends of a connection. What is sent arrives in order, late, or never. */
export class Pipe {
  constructor(w, tab, server) {
    this.w = w; this.tab = tab; this.server = server; this.dead = false; this.last = [0, 0]; this.lag = 5 + w.r() ** 3 * (w.maxLag ?? 3000);
    this.a = this.end(0); this.b = this.end(1);
    if (!server || server.dead) { w.at(50 + w.r() * 500, () => this.close(0)); return; }
    w.at(this.lag, () => { if (this.a.readyState !== 0 || server.dead || this.dead) return this.close(0); this.b.readyState = 1; server.accept(this); this.w.at(this.lag, () => { if (this.a.readyState === 0) { this.a.readyState = 1; w.in(tab, () => this.a.fire("open", {})); } }); });
  }
  end(side) {
    const p = this, on = [];
    return {
      readyState: 0, bufferedAmount: 0,
      addEventListener: (t, f) => on.push([t, f]), removeEventListener: (t, f) => { const i = on.findIndex((x) => x[0] === t && x[1] === f); if (i >= 0) on.splice(i, 1); },
      fire(t, e) { for (const [x, f] of [...on]) if (x === t) f(e); },
      send(data) { if (this.readyState === 0) throw Error("InvalidStateError"); if (this.readyState > 1) return; p.send(side, String(data)); },
      close() { p.close(side); },
    };
  }
  send(side, data) {
    if (this.dead) return; // nobody knows yet
    (this.w.traffic ||= { n: 0, bytes: 0 }).n++; this.w.traffic.bytes += data.length;
    const other = side ? this.a : this.b, ctx = side ? this.tab : this.server, due = Math.max(this.last[side], this.w.now + this.lag * (0.5 + this.w.r()));
    this.last[side] = due;
    const sent = ctx2(this, side), hold = { side, data };
    if (sent?.holding) { sent.holding.push(() => this.w.at(due - this.w.now, () => this.arrive(other, ctx, hold))); return; }
    this.w.at(due - this.w.now, () => this.arrive(other, ctx, hold));
  }
  arrive(other, ctx, { data }) { if (this.dead || other.readyState !== 1 || ctx?.dead) return; this.w.spyMsg?.(ctx, "net", { data }); const fn = () => other.fire("message", { data }); ctx.hear ? ctx.hear(fn) : this.w.in(ctx, fn); }
  /** One side ends it. The other one hears it later, or never. */
  close(side, never) {
    const me = side ? this.b : this.a, other = side ? this.a : this.b, ctx = side ? this.server : this.tab, octx = side ? this.tab : this.server;
    if (me.readyState === 3) return; me.readyState = 3;
    this.w.at(0, () => this.w.in(ctx, () => me.fire("close", {})), ctx);
    if (!never) this.w.at(Math.max(this.last[side] - this.w.now, 0) + this.lag, () => { if (other.readyState === 3) return; other.readyState = 3; this.w.in(octx, () => other.fire("close", {})); });
  }
  /** The line is cut. Each side hears it after some time, or only by asking. */
  cut() { if (this.dead) return; this.dead = true; for (const side of [0, 1]) if (this.w.r.chance(0.5)) this.w.at(this.w.r() * 6e4, () => this.close(side, true)); }
}
const ctx2 = (p, side) => (side ? p.server : p.tab);
export class Server {
  constructor(w, file, begin, opts = {}) {
    this.w = w; this.name = "server"; this.file = file; this.win = []; this.pipes = new Set(); this.dead = false; this.opts = opts;
    w.in(this, () => { this.s = store(begin()); opts.before?.(this.s); srv.persist(this.s, opts.link?.() || file); opts.after?.(this.s); });
  }
  skew() { return this.opts?.skew?.() || 0; }
  accept(pipe) { this.pipes.add(pipe); this.w.in(this, () => srv.serve(this.s, pipe.b, this.opts.serve?.(pipe) || { onError: (e) => this.w.errors.push("serve: " + (e?.message || e)) })); }
  onError(e) { this.w.errors.push("server died: " + e.message); this.w.log?.("server died", e.stack.slice(0, 900)); this.why = e; this.kill(); }
  hear(fn) {
    // It can be killed while it writes: nobody hears anything of it, and the last line is cut off
    if (this.dieNext && this.opts.link) { this.dieNext = undefined; this.w.in(this, fn); return this.kill(); }
    if (this.dieNext) {
      const size = existsSync(this.file) ? statSync(this.file).size : 0; this.holding = [];
      this.w.in(this, fn);
      const now = statSync(this.file).size, cut = this.dieNext; this.dieNext = undefined;
      if (now > size && !this.dead) truncateSync(this.file, cut === "all" ? now : size + this.w.r.int(now - size + 1));
      const held = this.holding; this.holding = undefined; if (this.dead) return; if (now <= size) { held.forEach((f) => f()); return; }
      this.w.log?.("server killed in a write"); this.kill(); return;
    }
    this.w.in(this, fn);
  }
  kill() { if (this.dead) return; this.dead = true; for (const p of this.pipes) { p.b.readyState = 3; if (this.w.r.chance(0.7)) this.w.at(this.w.r() * 500, () => { if (p.a.readyState !== 3) { p.a.readyState = 3; this.w.in(p.tab, () => p.a.fire("close", {})); } }, p.tab); else p.dead = true; } }
}
export class Tab {
  constructor(w, disk, begin, o = {}) {
    this.w = w; this.disk = disk; this.win = []; this.held = []; this.o = o; this.dead = false; this.name = o.name; this.pipes = new Set();
    disk.tabs.push(this);
    this.online = o.online || (() => true);
    w.in(this, () => {
      this.s = store(begin()); o.before?.(this.s);
      const start = { h: () => { if (o.history !== false) this.h = history(this.s); }, p: () => { if (o.persist !== false) this.p = live.persist(this.s, "list", disk); }, n: () => { if (o.sync !== false) this.net = live.sync(this.s, () => this.dial()); } };
      this.start = start; for (const k of o.order || "hpn") start[k]();
      o.after?.(this.s);
    });
  }
  skew() { return this.o.skew?.() || 0; }
  dial() { const p = new Pipe(this.w, this, this.online() ? this.o.server() : undefined); this.pipe = p; return p.a; }
  fire(type, e) { this.w.spyMsg?.(this, type, e); for (const [t, f] of [...this.win]) if (t === type) f(e); }
  onError(e) { this.w.errors.push(`tab ${this.name}: ${e?.stack?.split("\n").slice(0, 5).join(" | ")}`); }
  do(fn) { return this.w.in(this, () => fn(this.s, this)); }
  kill() { this.dead = true; this.disk.tabs = this.disk.tabs.filter((t) => t !== this); this.pipe?.close(0, this.w.r.chance(0.5)); }
  freeze() { this.frozen = true; }
  thaw() { this.frozen = false; const h = this.held; this.held = []; for (const f of h) this.w.in(this, f); }
  cache() { this.cached = this.frozen = true; if (this.pipe) this.pipe.cut(); }
  uncache() { this.cached = false; this.thaw(); this.w.in(this, () => { if (this.pipe?.a.readyState !== 3) { this.pipe.a.readyState = 3; this.pipe.a.fire("close", {}); } this.fire("pageshow", { type: "pageshow", persisted: true }); }); }
}
export const clean = (v) => JSON.parse(JSON.stringify(v));

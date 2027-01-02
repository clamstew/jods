// The world around one app: clock, chance, storage, server and tabs are all here, so the same steps always give the same page.
const real = { setTimeout: window.setTimeout.bind(window) };
const channel = new MessageChannel(), waiting = [];
channel.port1.onmessage = () => waiting.shift()();
/** One turn of the browser: all Promises that can go on have gone on. */
export const turn = () => new Promise((done) => { waiting.push(done); channel.port2.postMessage(0); });
const NOON = Date.parse("2027-03-10T10:00:00");

const sorted = (x) => (Array.isArray(x) ? x.map(sorted) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sorted(x[k])])) : x);
const sent = (body) => { try { return JSON.stringify(sorted(JSON.parse(body))); } catch { return body == null ? "" : String(body); } };
export class World {
  now = NOON; timers = new Map(); ids = 0; store = new Map(); full = false; net = "ok"; calls = 0; tabs = []; on = 0; said = []; yes = 0; data = {};
  /** people: each tab is another person, on a device of their own. server: the page with the server of a shared app */
  constructor(page, api, { people = 0, server } = {}) { this.page = page; this.api = api; this.people = people; this.server = server; this.disks = []; }
  disk(tab) { return this.people ? (this.disks[tab.i] ??= new Map()) : this.store; }
  async start() { if (this.server) { const tab = (this.host = { links: new Set(), seen: new WeakMap() }), f = document.createElement("iframe"); f.world = this; f.tab = tab; tab.frame = f; f.style.display = "none"; const ready = new Promise((done) => (f.onload = done)); f.src = this.server; document.body.append(f); await ready; } }
  /** The line of one person is cut, or the server is away */
  cut(tab) { for (const l of [...this.host.links]) if (!tab || l.tab === tab) l.end(); }
  /** A WebSocket: everything arrives in order, later on a slow line, and never again after a cut */
  socket(win, tab) {
    const w = this;
    return class WebSocket extends win.EventTarget {
      readyState = 0; bufferedAmount = 0;
      constructor() {
        super(); const page = this, there = new win.EventTarget(); let last = 0; const later = (fn) => { last = Math.max(last, w.now + (tab.net === "slow" ? 300 + (w.ids * 137) % 900 : 15)); return w.timer(w.host, fn, last - w.now); }, hear = (to, type, more) => { const e = new win.Event(type); Object.assign(e, more); to.dispatchEvent(e); page["on" + type] && to === page && page["on" + type](e); };
        const link = { tab, end() { if (page.readyState > 2) return; page.readyState = there.readyState = 3; w.host.links.delete(link); w.timer(w.host, () => (hear(there, "close"), page.gone || hear(page, "close")), 1); } };
        Object.assign(there, { readyState: 1, bufferedAmount: 0, send: (t) => later(() => page.readyState === 1 && !page.gone && hear(page, "message", { data: String(t) })), close: () => link.end(), on(type, fn) { there.addEventListener(type, (e) => fn(e.data)); } });
        page.send = (t) => later(() => page.readyState === 1 && hear(there, "message", { data: String(t) })); page.close = () => link.end();
        later(() => { if (tab.net === "offline" || w.away || page.gone) { page.readyState = 3; return hear(page, "close"); } page.readyState = 1; w.host.links.add(link); w.host.win.connect(there); hear(page, "open"); }); (tab.sockets ??= []).push(page);
      }
    };
  }
  /** A tab of this person. */
  async open(i = this.tabs.length) {
    if (this.server && !this.host) await this.start();
    const old = this.tabs[i], frame = document.createElement("iframe");
    const at = old && this.page + old.win.location.search + old.win.location.hash; // a reload stays at the same address, also after an update
    for (const s of old?.sockets ?? []) s.gone = true; if (old && this.host) this.cut(old); const tab = (this.tabs[i] = { i, net: old?.net ?? "ok", frame, win: undefined, seen: new WeakMap(), typing: undefined });
    if (old) { Object.defineProperty(old.win.document, "visibilityState", { value: "hidden", configurable: true }); old.win.document.dispatchEvent(new old.win.Event("visibilitychange", { bubbles: true })); old.win.dispatchEvent(new old.win.PageTransitionEvent("pagehide", { persisted: false })); await this.settle(); }
    for (const [id, t] of this.timers) if (t.tab === old) this.timers.delete(id);
    old?.frame.remove();
    frame.world = this; frame.tab = tab; frame.style.cssText = "width:900px;height:1400px;border:0"; if (this.into) frame.style.display = i ? "none" : "";
    const ready = new Promise((done) => (frame.onload = done));
    frame.src = at || this.page; (this.into ?? document.body).append(frame);
    await ready; await this.settle(); await this.pass(20);
    return tab;
  }
  close() { this.host?.frame.remove(); for (const t of this.tabs) t.frame.remove(); this.tabs = []; this.timers.clear(); }
  async settle() {
    await turn(); await turn();
    // A button that is switched off loses the focus. The browser does that when it draws the next time, at no fixed moment: here it is always now
    for (const t of this.tabs) { let a = t?.win?.document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; if (a?.matches(":disabled")) a.blur(); }
  }
  timer(tab, fn, ms, every) { const id = ++this.ids; this.timers.set(id, { id, tab, fn, at: this.now + Math.max(+ms || 0, every ? 1 : 0), every: every ? Math.max(+ms || 0, 1) : 0 }); return id; }
  /** Time goes on. */
  async pass(ms) {
    const end = this.now + ms;
    for (let n = 0; n < 3000; n++) {
      let next;
      for (const t of this.timers.values()) if (t.at <= end && (!next || t.at < next.at || (t.at === next.at && t.id < next.id))) next = t;
      if (!next) break;
      this.now = Math.max(this.now, next.at);
      if (next.every) next.at += next.every; else this.timers.delete(next.id);
      try { next.fn(); } catch (e) { this.error(e); }
      await turn();
    }
    this.now = end; await this.settle();
  }
  error(e) { this.said.push("ERROR " + String(e?.message ?? e).split("\n")[0].slice(0, 160)); }
  /** Before the app runs: what it finds in its window. */
  install(win, tab) {
    tab.win = win; const w = this;
    const D = win.Date; win.Date = new Proxy(D, { construct: (t, a, n) => Reflect.construct(t, a.length ? a : [w.now], n), apply: () => new D(w.now).toString(), get: (t, k) => (k === "now" ? () => w.now : t[k]) });
    win.performance.now = () => w.now - NOON;
    win.setTimeout = (f, ms, ...a) => w.timer(tab, () => f(...a), ms); win.setInterval = (f, ms, ...a) => w.timer(tab, () => f(...a), ms, true);
    win.clearTimeout = win.clearInterval = win.cancelAnimationFrame = (id) => void w.timers.delete(id); win.requestAnimationFrame = (f) => w.timer(tab, () => f(w.now - NOON), 16); win.requestIdleCallback = (f) => w.timer(tab, () => f({ didTimeout: false, timeRemaining: () => 9 }), 30);
    win.MessageChannel = class { constructor() { const end = (to) => ({ onmessage: null, postMessage: (data) => void w.timer(tab, () => to().onmessage?.({ data }), 0), close() {}, start() {} }); this.port1 = end(() => this.port2); this.port2 = end(() => this.port1); } }; // React plans its work with it
    let seed = 11; win.Math.random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    win.crypto.randomUUID = () => `00000000-0000-4000-8000-${String(++w.ids).padStart(12, "0")}`;
    const grv = win.crypto.getRandomValues; win.crypto.getRandomValues = (a) => { for (let i = 0; i < a.length; i++) a[i] = Math.floor(win.Math.random() * 4294967296); return a; };
    const d = tab === w.host ? new Map() : w.disk(tab), store = { getItem: (k) => d.get(String(k)) ?? null, key: (i) => [...d.keys()][i] ?? null, get length() { return d.size; }, clear: () => d.clear(),
      setItem: (k, v) => { k = String(k); v = String(v); if (w.full) throw new win.DOMException("full", "QuotaExceededError"); const old = d.get(k) ?? null; d.set(k, v); w.tell(tab, k, old, v); },
      removeItem: (k) => { k = String(k); const old = d.get(k) ?? null; if (d.delete(k)) w.tell(tab, k, old, null); } };
    Object.defineProperty(win, "localStorage", { value: store }); const own = new Map(); Object.defineProperty(win, "sessionStorage", { value: { getItem: (k) => own.get(k) ?? null, setItem: (k, v) => own.set(k, String(v)), removeItem: (k) => own.delete(k) } });
    win.fetch = (url, init = {}) => w.fetch(win, tab, String(url.url ?? url), init);
    win.alert = (x) => w.said.push("SAYS " + x); win.confirm = (x) => (w.said.push("ASKS " + x), !!(++w.yes % 3)); win.prompt = (x) => (w.said.push("ASKS " + x), "Tea"); win.print = () => w.said.push("PRINTS"); win.open = (u) => (w.said.push("OPENS " + u), null);
    Object.defineProperty(win.navigator, "clipboard", { value: { writeText: async (x) => void w.said.push("COPIES " + x), readText: async () => "Tea" } });
    Object.defineProperty(win.navigator, "onLine", { get: () => (w.people ? tab.net : w.net) !== "offline" }); if (w.server && tab !== w.host) win.WebSocket = w.socket(win, tab);
    win.addEventListener("error", (e) => w.error(e.error ?? e.message)); win.addEventListener("unhandledrejection", (e) => w.error(e.reason));
    win.console.error = (...a) => w.error(a.map((x) => x?.message ?? x).join(" "));
    // Who listens to what, so that a <div> with a click is found too
    const add = win.EventTarget.prototype.addEventListener; win.EventTarget.prototype.addEventListener = function (type, ...a) { if (this?.nodeType === 1 || this === win || this === win.document || this == null) { const on = this?.nodeType === 1 ? this : win; let s = tab.seen.get(on); if (!s) tab.seen.set(on, (s = new Set())); s.add(type); } return add.call(this ?? win, type, ...a); };
    const P = win.Element.prototype; P.setPointerCapture = P.releasePointerCapture = () => {}; P.scrollIntoView = () => {};
    // What would leave the page
    add.call(win, "submit", (e) => { if (!e.defaultPrevented) { e.preventDefault(); w.said.push("LEAVES the page: a form is sent"); } });
    add.call(win, "click", (e) => { const a = e.composedPath().find((n) => n.localName === "a" && n.href); if (!a || e.defaultPrevented) return; if (a.download) { e.preventDefault(); w.said.push(`SAVES ${a.download} ${a.href.length}`); } else if (a.href.split("#")[0] !== win.location.href.split("#")[0]) { e.preventDefault(); w.said.push("GOES TO " + new URL(a.href).pathname); } });
  }
  tell(from, key, oldValue, newValue) {
    if (oldValue !== newValue) if (!this.people && from !== this.host) for (const t of this.tabs) if (t && t !== from) this.timer(t, () => { const e = new t.win.StorageEvent("storage", { key, oldValue, newValue }); Object.defineProperty(e, "storageArea", { value: t.win.localStorage }); t.win.dispatchEvent(e); }, 1);
  }
  /** net: ok, slow (answers can overtake each other), broken (500), offline */
  fetch(win, tab, url, { method = "GET", body, signal } = {}) {
    const n = ++this.calls, u = new URL(url, win.location.href), ms = this.net === "slow" ? [3000, 200, 1500, 700][n % 4] : 30, { net } = this;
    return new Promise((yes, no) => {
      const stop = () => no(signal.reason ?? new win.DOMException("aborted", "AbortError"));
      if (signal?.aborted) return stop();
      signal?.addEventListener("abort", stop);
      const answer = net === "ok" || net === "slow" ? this.api?.(method, u, body ? JSON.parse(body) : undefined, this) ?? [404, { error: "Not found" }] : net === "broken" ? [500, { error: "No luck today" }] : undefined;
      if (method !== "GET") this.said.push(`SENDS ${method} ${u.pathname} ${sent(body)}`.replace(/\b(?=[a-z-]*\d)(?=[\d-]*[a-z])[a-z0-9-]{8,}\b/g, "#")); // made-up ids are different in each app
      this.timer(tab, () => (answer ? yes(new win.Response(JSON.stringify(answer[1]), { status: answer[0], headers: { "content-type": "application/json" } })) : no(new win.TypeError("Failed to fetch"))), ms);
    });
  }
}
window.install = (win) => { const f = win.frameElement; f.world.install(win, f.tab); };

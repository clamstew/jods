// One try: a browser context with its own storage, its own clock and its own server. Everything in it can be repeated exactly.
import { createServer } from "node:http"; import { readFileSync } from "node:fs"; import { extname, join, normalize } from "node:path"; import { setImmediate as soon } from "node:timers";
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const agent = readFileSync(join(import.meta.dirname, "agent.js"), "utf8"), types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json" };
const T0 = Date.UTC(2026, 4, 4, 9, 0, 0), sleep = () => new Promise((r) => soon(r));
export const stats = { worlds: 0, steps: 0 };

/** The built app, or a proxy to a page that runs already. */
export async function serve(target) {
  if (/^https?:/.test(target)) return { url: new URL("/", target).href, start: new URL(target).pathname, close() {} };
  const server = createServer((req, res) => { const path = normalize(new URL(req.url, "http://x").pathname); try { const f = readFileSync(join(target, path === "/" ? "index.html" : path)); res.writeHead(200, { "content-type": types[extname(path)] ?? "text/html" }).end(f); } catch { res.writeHead(404).end(); } });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${server.address().port}/`, start: "/", close() { server.closeAllConnections(); server.close(); } };
}

/** The sample API of the project: the middleware in its vite.config.ts, without the waiting. Fresh for each world. */
let configs = 0;
export async function loadApi(file) {
  if (!file) return null;
  const { transformSync } = createRequire("/tmp/jods-bench/package.json")("esbuild");
  const code = transformSync(readFileSync(file, "utf8").replace(/import\s*\{[^}]*\}\s*from\s*["']vite["'];?/, "const defineConfig = (c) => c;"), { loader: "ts", format: "esm", banner: "const setTimeout = (f) => setImmediate(f);" }).code;
  return async () => {
    const config = (await import(`data:text/javascript;base64,${Buffer.from(code + `\n// ${configs++}`).toString("base64")}`)).default, uses = [];
    for (const p of (typeof config === "function" ? config({}) : config).plugins ?? []) p.configureServer?.({ middlewares: { use: (...a) => uses.push(a.at(-1)) } });
    return (method, url, body, headers) => new Promise((done) => {
      const on = {}, request = { method, url, headers, on(k, f) { on[k] = f; if (k === "end") soon(() => { on.data?.(Buffer.from(body ?? "")); f(); }); return request; }, async *[Symbol.asyncIterator]() { yield Buffer.from(body ?? ""); } };
      let status = 200, head = {}; const chunks = [];
      const response = { set statusCode(s) { status = s; }, get statusCode() { return status; }, setHeader(k, v) { head[k] = v; }, writeHead(s, h) { status = s; Object.assign(head, h); return response; }, write(c) { chunks.push(c); }, end(c) { if (c) chunks.push(c); done({ status, headers: head, body: chunks.join("") }); } };
      const next = (i) => (i < uses.length ? uses[i](request, response, () => next(i + 1)) : done({ status: 404, headers: {}, body: "{}" })); next(0);
    });
  };
}

/** Browser contexts are used again: a new one costs more than the whole try. */
async function room(env) {
  const free = (env.rooms ??= []).pop(); if (free) return free;
  const room = { world: null, pages: [], context: await env.browser.newContext({ viewport: { width: 1000, height: 1400 }, reducedMotion: "reduce" }) };
  await room.context.addInitScript(agent); if (env.nohook) await room.context.addInitScript("delete window.__jods");
  await room.context.route((u) => u.origin + "/" === env.site.url && !/\.(js|css|svg|png|ico|html)$/.test(u.pathname) && u.pathname !== env.site.start && u.pathname !== "/__blank", (r) => (room.world ? room.world.handle(r) : r.abort().catch(() => {})));
  return room;
}
const roomPage = async (room, i) => {
  if (room.pages[i]) return room.pages[i]; const p = (room.pages[i] = await room.context.newPage()), who = i ? ` (tab ${i + 1})` : "";
  p.on("pageerror", (e) => room.world?.errors.push({ rule: "error", say: `an error nobody caught${who}: ${String(e?.stack ?? e).split("\n")[0].slice(0, 200)}` }));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|\[vite\]/.test(m.text())) room.world?.errors.push({ rule: "console", say: `an error in the console${who}: ${m.text().split("\n")[0].slice(0, 200)}` }); });
  p.on("dialog", (d) => d.accept("Text").catch(() => {})); return p;
};

export class World {
  errors = []; log = []; requests = []; mode = "now"; held = []; busy = 0; tabs = []; now = T0;
  static async open(env, { storage = [], second = false } = {}) {
    const w = new World(); w.env = env; stats.worlds++; w.room = await room(env);
    for (const p of w.room.pages) await p.goto(env.site.url + "__blank"); // first all of them: a page that closes can still save
    const p = await roomPage(w.room, 0); if (!w.room.used) await p.goto(env.site.url + "__blank"); w.room.used = true;
    await p.evaluate((e) => { localStorage.clear(); sessionStorage.clear(); for (const [k, v] of e) localStorage.setItem(k, v); }, storage);
    w.room.world = w; w.answer = (await env.api?.()) ?? null; w.a = await w.tab(); if (second) w.b = await w.tab(); return w;
  }
  async tab() { const i = this.tabs.length, p = await roomPage(this.room, i); if (i) await this.pass(13); else this.now += 13; await this.enter(p, { now: this.now }); this.tabs.push(p); await this.settle(); return p; }
  async enter(p, start) { await p.evaluate((t) => { window.name = t; }, "check:" + JSON.stringify(start, (k, v) => (v === Infinity ? "\u0001inf" : typeof v === "number" && isNaN(v) ? "\u0001nan" : v))); await p.goto(this.env.site.url.slice(0, -1) + this.env.site.start); }
  /** Takes the last tab away again. */
  async drop() { await this.tabs.pop().goto(this.env.site.url + "__blank"); }
  async handle(route) {
    const r = route.request(), url = new URL(r.url()), entry = { method: r.method(), url: url.pathname + url.search, body: r.postData() ?? "", at: this.now, done: false };
    this.requests.push(entry); this.env.net = true;
    const go = async () => {
      if (entry.done) return; entry.done = true; this.busy++;
      try {
        if (entry.fail === "offline") await route.abort();
        else if (entry.fail === "error") await route.fulfill({ status: 500, contentType: "application/json", body: '{"error":"The server is tired"}' });
        else if (entry.fail === "page") await route.fulfill({ status: 502, contentType: "text/html", body: "<html><body>Bad gateway</body></html>" });
        else if (this.answer) { const x = await this.answer(entry.method, entry.url, entry.body, r.headers()); entry.reply = x.body; await route.fulfill({ status: x.status, headers: x.headers, body: x.body }); }
        else { const x = await route.fetch(); entry.reply = await x.text(); await route.fulfill({ response: x }); }
      } catch {} finally { this.busy--; }
    };
    if (/^(offline|error|page)$/.test(this.mode)) entry.fail = this.mode;
    if (this.mode === "hold") this.held.push(go); else await go();
  }
  async answered(first) { let n = first; for (let i = 0; i < 12; i++) { while (this.busy) await sleep(); if (n === this.requests.length && (i || !this.env.net)) break; n = this.requests.length; await this.each("settle"); } }
  each(what, ms) { return Promise.all(this.tabs.map((t) => t.evaluate(([f, held, ms]) => __c[f](held, ms), [what, this.held.length, ms]).catch(() => {}))); }
  /** Until nothing moves any more, without time passing. */
  async settle() { const n = this.requests.length; await this.each("settle"); await this.answered(n); }
  async pass(ms) { this.now += ms; const n = this.requests.length; await this.each("run", ms); await this.answered(n); }
  async asleep(ms) { this.now += ms; const n = this.requests.length; await this.each("jump", ms); await this.answered(n); }
  see(p = this.a) { return p.evaluate(() => __c.see()); }
  controls(p = this.a) { return p.evaluate(() => __c.controls()); }
  focus(p = this.a) { return p.evaluate(() => __c.focus()); }
  async point(p, target) { const c = await p.evaluate((t) => __c.at(t), target); return c && !c.disabled && !c.covered ? c : null; }
  /** One step of a person. Gives back the page before, or null if the step is not possible here. */
  async act(step) {
    const p = step.tab === 2 ? this.b : this.a; if (!p) return null; stats.steps++; if (step.tab === 2) await p.bringToFront().catch(() => {});
    const done = { step }; let c;
    if (step.on) { c = await this.point(p, step.on); if (!c) return null; done.on = c; }
    if (step.do === "click") {
      await p.mouse.move(c.x, c.y); await p.mouse.down(); await this.settle(); done.before = await this.see(p); await p.mouse.up();
    } else if (step.do === "type") {
      done.before = await this.see(p); done.typing = [];
      if (/^(date|time|month|week|datetime-local|color|range)$/.test(c.type) || c.kind === "select") await p.evaluate(([w, v]) => __c.choose(w, v), [step.on, step.text]);
      else {
        await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.up(); await this.settle(); await p.evaluate(() => __c.watch());
        const empty = !c.value; if (!empty) { await p.keyboard.press("Control+A"); await p.keyboard.press("Backspace"); }
        for (const ch of [...step.text]) { await p.keyboard.press(ch === " " ? "Space" : ch); if (this.careful) await this.settle(); }
        await this.settle(); const letters = await p.evaluate(() => { __c.off(); return __c.letters; }), want = [...(empty ? [] : [""]), ...[...step.text].map((_, i) => [...step.text].slice(0, i + 1).join(""))];
        for (let i = 0; i < want.length; i++) { const l = letters[i]; if (!l) break; if (!l.same || !want.slice(i).includes(l.value)) { done.typing.push({ should: want[i], is: l.value, name: c.name, lost: !l.same && !l.disabled }); break; } }
      }
    } else if (step.do === "insert") {
      done.before = await this.see(p); if (!(await this.focus(p))) return null; for (const ch of step.text) await p.keyboard.press(ch);
    } else if (step.do === "press") {
      done.before = await this.see(p); done.focus = await this.focus(p); if (!done.focus) return null; await p.keyboard.press(step.key);
    } else if (step.do === "leave") { done.before = await this.see(p); if (!(await this.focus(p))) return null; await p.evaluate(() => { let el = document.activeElement; while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement; el?.blur(); }); }
    else if (step.do === "wait") { done.before = await this.see(p); await this.pass(step.ms); }
    else if (step.do === "sleep") { done.before = await this.see(p); await this.asleep(step.ms); }
    else if (step.do === "reload") { done.before = await this.see(p); await this.pass(400); await p.reload(); await this.settle(); }
    else if (step.do === "full") { done.before = await this.see(p); await p.evaluate(() => { __c.full = true; }); }
    await this.settle(); await this.pass(40); return done;
  }
  /** The same state, drawn for the first time by a page that has seen nothing else. */
  async fresh(p = this.a) {
    const s = await p.evaluate(() => ({ ...__c.stores(), others: Object.entries(localStorage) })); if (!s.hooked) return null;
    const keys = Object.keys(s.saved);
    const r = (this.replica ??= await World.open(this.env)); r.mode = "hold"; for (const go of r.held.splice(0)) go(); // a page of its own, with a storage of its own
    await r.a.goto(this.env.site.url + "__blank"); await r.a.evaluate((e) => { localStorage.clear(); for (const [k, v] of e) localStorage.setItem(k, v); }, s.others.filter(([k]) => !keys.includes(k)));
    await r.enter(r.a, { now: this.now, inject: { stores: s.stores, hist: s.hist } }); await r.settle();
    if (s.own.length) { await r.a.evaluate((o) => __c.putOwn(o), s.own); await r.settle(); }
    return r.see();
  }
  async close() { await this.replica?.close(); if (this.closed) return; this.closed = true; this.room.world = null; for (const go of this.held.splice(0)) go(); this.env.rooms.push(this.room); }
}

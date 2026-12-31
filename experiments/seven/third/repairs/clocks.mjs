const { store, onUpdate, history, record, flush, persist, sync, serve, keep, isWhole } = await import(process.argv[2]); 
globalThis.document ??= {}; // a browser: on a server persist() says nothing when there is no storage
let fails = 0;
const is = (what, a, b) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) fails++; console.log(x === y ? "ok   " : "WRONG", what, x === y ? "" : `\n      is  ${x}\n      not ${y}`); };
const wires = [];
/** A page's end of a new connection to `net.server` */
const dial = (net) => {
  const end = () => ({ on: { message: [], open: [], close: [] }, q: [], readyState: 0, addEventListener(t, f) { this.on[t].push(f); }, removeEventListener(t, f) { this.on[t] = this.on[t].filter((x) => x !== f); }, fire(t, e) { this.on[t].forEach((f) => f(e)); } });
  const a = end(), b = end();
  a.send = (x) => a.readyState === 1 && b.q.push(x); b.send = (x) => b.readyState === 1 && a.q.push(x);
  a.fail = () => { if (a.readyState === 3) return; a.readyState = b.readyState = 3; a.fire("close"); b.fire("close"); };
  // Who closes a WebSocket has sent all before
  a.close = () => { while (b.q.length) b.fire("message", { data: b.q.shift() }); a.fail(); }; b.close = () => { while (a.q.length) a.fire("message", { data: a.q.shift() }); a.fail(); };
  a.open = () => { if (!net.up || a.readyState) return; a.readyState = b.readyState = 1; serve(net.server, b, net.options); a.fire("open"); };
  a.run = (most = 1 / 0) => { let n = 0; while (n < most && (a.q.length || b.q.length)) { n++; if (b.q.length) b.fire("message", { data: b.q.shift() }); if (a.q.length) a.fire("message", { data: a.q.shift() }); } return n; };
  a.other = b; wires.push(a);
  return a;
};
const run = () => { flush(); for (let k = 0; k < 9; k++) for (const w of wires) w.open(), w.run(), flush(); };
const cut = () => { flush(); wires.splice(0).forEach((w) => w.fail()); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const page = (net, data) => { const s = store(structuredClone(data)), h = history(s), link = sync(s, () => dial(net)); return { s, h, link }; };
/** A place to save. What is written on it stays in `lines` */
const paper = () => { const at = { lines: [], link: () => ({ postMessage: (line) => void (isWhole(line) ? (at.lines = [line]) : at.lines.push(line)), addEventListener: (type, fn) => type === "message" && [...at.lines].forEach((data) => fn({ data })) }) }; return at; };
const start = { user: { name: "Pip", city: "Oak" }, own: {} };
let seedN = 0, clock = 1.8e12, slow = 3;
const pick = (m) => (seedN = (seedN * 48271) % 2147483647) % m;
Math.random = () => pick(1e6) / 1e6;
setInterval = () => 0; setTimeout = () => 0;
const only = +process.argv[4]; let bad = 0; const N = +process.argv[3] || 2000;
for (let seed = only || 1; seed <= (only || N); seed++) {
  seedN = seed * 7919 % 2147483647; slow = [1, 2, 5, 30][pick(4)];
  const real = () => (pick(slow) ? clock : ++clock); wires.length = 0; clock += 1e7;
  let ms = 3e6; Date.now = () => real() + ms;
  const log = [];
  const net = { up: false, server: store(structuredClone(start)) }, tabs = [], news = [];
  for (const k of [0, 1]) { const s = store(structuredClone(start)); let fn; sync(s, { postMessage: (data) => (log.push(`tab ${k} says ${data}`), news.push([k, data])), addEventListener: (t, f) => (fn = f) }); tabs.push({ s, link: sync(s, () => dial(net)), hear: (data) => fn({ data }) }); }
  const tell = () => { for (const [k, data] of news.splice(0)) tabs[1 - k].hear(data); flush(); };
  for (let k = 9; k--; ) tell(); tabs[0].s.own.x = 1; tabs[0].s.user.name = "Ada"; flush(); for (let k = 9; k--; ) tell();
  log.push("--- the server is there");
  net.up = true; ms = 0; let rounds = 0;
  for (; rounds < 50 && (!rounds || news.length); rounds++) { for (const w of wires) { w.open(); const i = wires.indexOf(w); for (;;) { const o = w.other; if (!w.q.length && !o.q.length) break; if (o.q.length) { log.push(`  server gets from ${i}: ${o.q[0]}`); o.fire("message", { data: o.q.shift() }); } if (w.q.length) { log.push(`  ${i} gets: ${w.q[0]}`); w.fire("message", { data: w.q.shift() }); } } } flush(); tell(); }
  const w = tabs.map((t) => t.link.waiting);
  if (w[0] || w[1] || rounds > 8) { bad++; if (bad === 1) { console.log("seed", seed, w, rounds, tabs.map((t) => [...record(t.s).wait].map((o) => JSON.stringify(o)))); console.log(log.map((l) => l.slice(0, 420)).join("\n")); } }
  tabs.forEach((t) => t.link());
}
console.log("bad", bad);
process.exit();

import { copy, load, size } from "../../records-kit.mjs"; import { check, run } from "./check.js"; import { replica } from "../rec-lww/lww.js"; import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const { store, json, sync } = await load(`export { store, json } from "jods"; export { sync } from "jods/sync";`);
const jods = (options) => (i, send, start) => { const s = store(start), socket = { send, onmessage: null }, stop = sync(socket, s, { throttleMs: 0, onError: (e) => { throw e; }, ...options }); return { do: (op) => run(s, op), receive: (m) => socket.onmessage({ data: m }), state: () => json(s), stop }; };
const plain = (make) => (i, send, s, now) => ({ state: () => s, ...make((m) => send(copy(m)), s, now, i) });
const by = {
  "by hand 1: send the whole state": plain((send, s) => ({ do(op) { run(s, op); send(s); }, receive(m) { s.title = m.title; s.rows = copy(m.rows); } })),
  "by hand 2: send the action": plain((send, s) => ({ do(op) { run(s, op); send(op); }, receive(op) { run(s, op); } })),
  "by hand 3: each key with Date.now(), newest wins": plain((send, s, now) => { const t = {}; return { do(op) { const k = op.t === "title" ? "title" : "rows"; run(s, op); t[k] = now(); send({ k, v: s[k], t: t[k] }); }, receive(m) { if (m.t >= (t[m.k] ?? 0)) { s[m.k] = copy(m.v); t[m.k] = m.t; } } }; }),
  "by hand 4: the same, equal times decided by name": plain((send, s, now, me) => { const t = {}; return { do(op) { const k = op.t === "title" ? "title" : "rows"; run(s, op); t[k] = [now(), me]; send({ k, v: s[k], t: t[k] }); }, receive(m) { const o = t[m.k] ?? [0, 0]; if (m.t[0] > o[0] || (m.t[0] === o[0] && m.t[1] > o[1])) { s[m.k] = copy(m.v); t[m.k] = m.t; } } }; }),
};
const show = async (name, make, o) => { const t = performance.now(), r = await check(make, o); console.log(`\n## ${name}\n${r.text} (${Math.round(performance.now() - t)} ms)`); };
const sit = () => new Promise((d) => queueMicrotask(d));
await show("jods/sync, both write everything", jods(), { settle: sit });
await show("jods/sync, both write everything, no title", jods(), { settle: sit, ops: ["add", "edit"] });
await show("jods/sync, one side writes each key (what the docs promise)", jods(), { settle: sit, who: (i, t) => (i === 0) === (t === "title") });
await show("jods/sync, one side writes everything, 3 copies", jods(), { settle: sit, peers: 3, who: (i) => i === 0 });
for (const k in by) await show(k, by[k]);
await show("rec-lww", (i, send, start) => { const r = replica("ab"[i], send, undefined, () => 0.5); if (!i) r.save(start); let s; if (i) { const z = replica("a", (m) => r.receive(m), undefined, () => 0.5); z.save(start); } return { do(op) { s = copy(r.state); run(s, op); r.save(s); }, receive: r.receive, state: () => r.state }; });
try {
  const Y = await import(pathToFileURL(createRequire(process.env.YJS + "/x.js").resolve("yjs")).href.replace("yjs.cjs", "yjs.mjs"));
  const yjs = (i, send, start) => { const seed = new Y.Doc(); seed.clientID = 99; const row = (r) => { const m = new Y.Map(); for (const k in r) m.set(k, r[k]); return m; }; seed.getMap("s").set("title", start.title); seed.getArray("rows").push(start.rows.map(row));
    const d = new Y.Doc(); d.clientID = i + 1; Y.applyUpdate(d, Y.encodeStateAsUpdate(seed), "net"); d.on("update", (u, from) => from !== "net" && send(u)); const s = d.getMap("s"), rows = d.getArray("rows"), at = (id) => rows.toArray().findIndex((r) => r.get("id") === id);
    return { state: () => ({ title: s.get("title"), rows: rows.toJSON() }), receive: (u) => Y.applyUpdate(d, u, "net"), do: (op) => d.transact(() => { if (op.t === "title") return s.set("title", op.v); if (op.t === "add") return rows.insert(Math.min(op.at, rows.length), [row({ id: op.id, text: op.v, done: false })]); const k = at(op.id); if (op.t === "edit") rows.get(k).set(op.f, op.v); if (op.t === "remove") rows.delete(k); if (op.t === "move") { const c = rows.get(k).toJSON(); rows.delete(k); rows.insert(Math.min(op.to, rows.length), [row(c)]); } }) }; };
  await show("Yjs", yjs, { anyOrder: true }); await show("Yjs without moves", yjs, { ops: ["title", "add", "edit", "remove"], anyOrder: true });
} catch (e) { console.log("Yjs did not run:", e.message); }
console.log("\nsize:", await size(`export * from "./v/rec-check/check.js"`));

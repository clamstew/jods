// The exercise of issue 56: a worker has the store, and pages come and go through a MessagePort each. First `pnpm build`, then `node experiments/seven/ports.mjs`
import { Worker, MessageChannel, isMainThread, parentPort, workerData } from "node:worker_threads";
const D = isMainThread ? process.argv[2] || new URL("../../dist", import.meta.url).pathname : workerData; const { store, json, flush } = await import(D + "/index.js"), { sync } = await import(D + "/live.js");
const norm = (v) => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const empty = () => ({ byId: {}, rows: [], tags: [] });
if (!isMainThread) {
  const board = store(empty());
  parentPort.on("message", (m) => (m.port ? sync(board, m.port) : parentPort.postMessage(norm(json(board)))));
} else {
  const worker = new Worker(new URL(import.meta.url), { workerData: D }), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const page = () => { const { port1, port2 } = new MessageChannel(), s = store(empty()); worker.postMessage({ port: port2 }, [port2]); const stop = sync(s, port1); return { s, stop, port1 }; };
  const there = () => new Promise((r) => (worker.once("message", r), worker.postMessage({})));
  const a = page(), b = page(); await wait(100);
  for (let i = 0; i < 100; i++) { a.s.byId["a" + i] = i; b.s.byId["b" + i] = i; a.s.rows.push({ id: "a" + i }); b.s.rows.push({ id: "b" + i }); a.s.tags.push("a" + i); b.s.tags.push("b" + i); }
  flush(); await wait(300); const c = page(); await wait(300);
  const show = async (what, all) => { const w = await there(), t = all.map((p) => norm(json(p.s))), x = JSON.parse(w); console.log(what, "| keys, rows, texts:", Object.keys(x.byId).length, x.rows.length, x.tags.length, "| all the same:", t.every((y) => y === w)); };
  await show("A, B, late C, worker", [a, b, c]);
  a.stop(); a.port1.close(); b.s.byId.more = 1; b.s.rows.push({ id: "more" }); await wait(200); await show("A is gone, B adds one ", [b, c]);
  process.exit();
}

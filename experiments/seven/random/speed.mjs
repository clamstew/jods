// node speed.mjs [rows]: what a shared store costs with many rows. Middle of several runs, in milliseconds
import { store, history, record, all, flush, sync, serve } from "./jods.mjs";
const N = +(process.argv[2] || 10000), uuid = (i) => "3f2504e0-4f89-41d3-9a0c-" + String(i).padStart(12, "0");
const rows = (n) => Array.from({ length: n }, (_, i) => ({ id: uuid(i), text: "task " + i, done: false, tags: ["a", "b"], who: { name: "Pip" } }));
const time = (fn, times = 15) => { const t = []; for (let i = 0; i < times; i++) { const s = performance.now(); fn(i); t.push(performance.now() - s); } return +t.sort((a, b) => a - b)[times >> 1].toFixed(3); };
const out = {};
for (const kind of ["alone", "with undo", "shared", "shared with undo"]) {
  const s = store({ tasks: rows(N), n: 0 });
  if (kind.includes("undo")) history(s, { maxEntries: 100 });
  let first = 0, sent = 0;
  if (kind.includes("shared")) { first = time(() => record(s), 1); record(s).sides.add((ops) => (sent += JSON.stringify(ops).length)); }
  flush();
  const act = (fn) => time((i) => { fn(i); flush(); });
  out[kind] = {
    "start": first,
    "one key": act((i) => s.n++),
    "text in one row": act((i) => (s.tasks[(i * 37) % N].text = "x" + i)),
    "add a row": act((i) => s.tasks.push({ id: "n" + i, text: "new", done: false })),
    "delete a row": act((i) => s.tasks.splice(500 + i, 1)),
    "move a row": act((i) => s.tasks.splice(100, 0, s.tasks.splice((N * 0.3 + i) | 0, 1)[0])),
    "all rows": time((i) => { for (const t of s.tasks) t.done = i % 2 === 0; flush(); }, 5),
    "sort": time((i) => { s.tasks.sort((a, b) => (i % 2 ? 1 : -1) * (a.id < b.id ? -1 : 1)); flush(); }, 3),
  };
}
console.table(out);
// What a page has to do with what comes from the server
const server = store({ tasks: rows(N) }), page = store({ tasks: [] }), r = record(server);
const q = [], ends = [0, 1].map(() => ({ on: {}, readyState: 1, addEventListener(t, f) { this.on[t] = f; } }));
ends[0].send = (x) => q.push([1, x]); ends[1].send = (x) => q.push([0, x]);
const run = () => { flush(); let bytes = 0; while (q.length) { const [i, data] = q.shift(); bytes += data.length; ends[i].on.message({ data }); } return bytes; };
serve(ends[1], server); sync(() => ends[0], page);
let bytes; console.log("the first load:", time(() => (bytes = run()), 1), "ms,", Math.round(bytes / 1000), "kB (as plain JSON", Math.round(JSON.stringify(server).length / 1000), "kB), rows", page.tasks.length);
console.log("a change of one text arrives:", time((i) => { server.tasks[i * 7].text = "y" + i; run(); }));
console.log("a new row arrives:", time((i) => { server.tasks.push({ id: "s" + i, text: "new", done: false }); run(); }));
console.log("a move arrives:", time((i) => { server.tasks.splice(5, 0, server.tasks.splice((N * 0.3 + i) | 0, 1)[0]); run(); }));
process.exit();

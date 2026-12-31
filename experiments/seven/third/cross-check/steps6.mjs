import { pathToFileURL } from "node:url"; const d = pathToFileURL(process.argv[2] + "/dist/"), { store } = await import(d + "index.js"), { history } = await import(d + "history.js");
const wait = (ms = 5) => new Promise((r) => setTimeout(r, ms));
for (const [what, fn] of [["row changed", (x) => (x[0].n = 7)], ["inside of the row", (x) => (x[0].in.n = 7)], ["the list that splice() gave", (x) => x.pop()], ["key deleted", (x) => delete x[0].n], ["nothing", () => {}]]) for (const way of ["splice", "pop"]) {
  if (way === "pop" && /list/.test(what)) continue;
  const s = store({ q: [1, 2, 3].map((id) => ({ id, n: 0, in: { n: 0 } })), t: "" }), h = history(s), x = way === "pop" ? [s.q.pop()] : s.q.splice(0, 2); await wait(); s.t = "a"; await wait(); h.undo(); await wait();
  const was = [h.length ?? h.currentIndex, h.canRedo]; fn(x); await wait(); h.flush?.(); console.log(way, what.padEnd(28), JSON.stringify(was), "->", JSON.stringify([h.length ?? h.currentIndex, h.canRedo]), h.undo(), JSON.stringify(s.q.map((r) => r.id)));
}

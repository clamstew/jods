import { store, flush, json } from "jods"; import { history } from "jods/history";
{ // save an edited copy, then show the row itself
  const s = store({ draft: null, rows: [{ id: 1, text: "old" }] }), h = history(s);
  s.draft = { ...s.rows[0], text: "new" }; flush(); h.clear();
  Object.assign(s.rows[0], s.draft); s.draft = s.rows[0]; flush();
  console.log("2 canUndo", h.canUndo, JSON.stringify(s)); h.undo(); console.log(JSON.stringify(s), "expected text old in rows");
}
{ // with step before
  const s = store({ draft: null, rows: [{ id: 1, text: "old" }], n: 0 }), h = history(s);
  s.n = 1; flush();
  s.draft = { ...s.rows[0], text: "new" }; flush(); 
  Object.assign(s.rows[0], s.draft); s.draft = s.rows[0]; flush();
  console.log("2b length", h.length, "expected 3"); h.undo(); console.log(JSON.stringify(s));
}
// leak
const mem = () => { global.gc(); global.gc(); return Math.round(process.memoryUsage().heapUsed / 1e6); };
for (const freeze of [0, 1]) {
  const s = store({ page: [], stars: [] }), a = mem();
  for (let p = 0; p < 200; p++) {
    let rows = Array.from({ length: 2000 }, (_, i) => ({ id: p * 2000 + i, text: "row " + i }));
    if (freeze) rows = Object.freeze(rows.map(Object.freeze));
    s.page = rows; s.stars.push(s.page[0]); flush();
    await 0;
  }
  s.page = [];
  await new Promise(r => setTimeout(r, 10));
  console.log("leak: frozen", freeze, mem() - a, "MB for", s.stars.length, "rows");
}

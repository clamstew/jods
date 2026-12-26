// undo-speed.mjs <build folder> <rows>: writes with history on, my own measurement
const D = process.argv[2] + "/dist/", N = +process.argv[3], { store } = await import(D + "index.js"), { history } = await import(D + "history.js");
const make = () => { const s = store({ rows: Array.from({ length: N }, (_, i) => ({ id: i, label: "a" + i })), n: 0 }); return [s, history(s)]; };
const time = (fn) => { const t = performance.now(); fn(); return +(performance.now() - t).toFixed(1); }, out = {};
{ const [s] = make(); s.rows[1].label = "x"; out["1,000 writes"] = time(() => { for (let i = 0; i < 1000; i++) s.rows[i % N].label = "b" + i; }); }
{ const [s, h] = make(); for (let i = 0; i < 40; i++) s.rows[i % N].label = "b" + i; out["40 undo"] = time(() => { for (let i = 0; i < 40; i++) h.undo(); }); out.right = s.rows[3].label === "a3"; out["40 redo"] = time(() => { for (let i = 0; i < 40; i++) h.redo(); }); out.right2 = s.rows[3].label === "b3"; }
{ const [s, h] = make(); out["20 x sort and undo"] = time(() => { for (let i = 0; i < 20; i++) { s.rows.reverse(); h.undo(); } }); out.right3 = s.rows[0].id === 0; }
console.log(process.argv[2].split("/").pop().padEnd(6), N, JSON.stringify(out));

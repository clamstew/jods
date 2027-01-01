// node many.mjs <dist>: the same list in many living stores
const D = process.argv[2]; const { store, onUpdate, flush, json } = await import(D + "/index.js");
const time = (fn, n = 5) => { let best = 1e9; for (let i = 0; i < n; i++) { const t = performance.now(); fn(); best = Math.min(best, performance.now() - t); } return best.toFixed(2); };
for (const M of [0, 10, 100, 1000, 10000]) { const L = store({ users: Array.from({ length: 1000 }, (_, i) => ({ id: i, name: "u" + i, tags: ["a"] })) }); L.users.forEach((u) => u.tags[0]);
  const t0 = performance.now(), all = []; for (let i = 0; i < M; i++) { const s = store({ users: L.users, open: false }); s.users.length; all.push(s); }; const made = performance.now() - t0;
  const loop = () => { let n = 0; for (const u of L.users) n += u.tags.length; return n; };
  const t1 = performance.now(); loop(); const first = performance.now() - t1;
  console.log(String(M).padStart(6), "stores: made in", made.toFixed(0), "ms; read 1000 rows + tags: first", first.toFixed(1), "ms, later", time(loop, 3), "ms; one write", time(() => { L.users[5].name += "x"; }), "ms, flush", time(() => { L.users[5].name += "x"; flush(); }), "ms");
  if (M === 1000) { const t = performance.now(); const o = all[500]; o.open = true; flush(); console.log("        write in one of them", (performance.now() - t).toFixed(2)); } }

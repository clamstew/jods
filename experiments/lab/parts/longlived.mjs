// What `versions` and `floor` pay for many views: one write, 1,000 row views. node parts/longlived.mjs
const tick = () => new Promise((d) => setTimeout(d));
for (const v of ["versions", "per-object", "signals", "accessors", "getters"]) {
  const { store, watch } = await import(`../v/${v}/lib.js`), s = store({ rows: Array.from({ length: 1000 }, (_, id) => ({ id, label: "nut " + id })) });
  let n = 0; for (const row of [...s.rows]) watch(() => { n++; row.label + row.id; });
  const t = []; n = 0;
  for (let i = 0; i < 200; i++) { const row = s.rows[i]; await tick(); const a = performance.now(); row.label = "x" + i; for (let k = 0; k < 6; k++) await null; t.push((performance.now() - a) * 1e3); }
  console.log(v.padEnd(12), "1,000 row views, one label written:", t.sort((a, b) => a - b)[100].toFixed(1), "us,", n / 200, "redraw");
}

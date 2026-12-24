// Fine-grained page: one view per row, and five more. How many redraws gave the same text? node parts/redraws.mjs <variant...>
const tick = () => new Promise((d) => setTimeout(d));
for (const v of process.argv.slice(2)) {
  const { store, watch } = await import(`../v/${v}/lib.js`);
  const N = 200, make = (i) => ({ id: i, label: "nut " + i, n: i % 7, seen: 0 });
  const s = store({ title: "T", filter: "all", selected: 0, theme: "x", rows: Array.from({ length: N }, (_, i) => make(i)) });
  let draws = 0, needless = 0;
  const view = (fn) => { let last; watch(() => { const x = String(fn()); draws++; if (x === last) needless++; last = x; }); };
  view(() => s.title); view(() => s.filter); view(() => s.rows.length); view(() => s.rows.reduce((a, r) => a + r.n, 0)); view(() => s.rows.filter((r) => s.filter === "all" || r.n > 3).map((r) => r.id));
  for (const row of [...s.rows]) view(() => `${row.id === s.selected} ${row.label} ${row.n}`);
  const ops = { "row.label": (i) => { s.rows[i % N].label += "!"; }, "row.n": (i) => { s.rows[i % N].n++; }, "row.seen (nobody reads it)": (i) => { s.rows[i % N].seen++; }, "title": (i) => { s.title = "T" + i; }, "theme (nobody reads it)": (i) => { s.theme = "x" + i; }, "selected": (i) => { s.selected = i % N; }, "rows.push": (i) => { s.rows.push(make(N + i)); } };
  console.log("\n" + v.padEnd(32) + "redraws / needless, per change");
  for (const [name, op] of Object.entries(ops)) { draws = needless = 0; for (let i = 1; i <= 50; i++) { op(i); await tick(); } console.log("  " + name.padEnd(30) + (draws / 50).toFixed(1).padStart(7) + (needless / 50).toFixed(1).padStart(9)); }
}

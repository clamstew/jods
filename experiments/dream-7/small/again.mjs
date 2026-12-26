// how often does a computed value of a whole store run, when readers come and go, and how long does it take?
const D = process.argv[2] + "/dist/", { store, computed, onUpdate, json } = await import(D + "index.js");
for (const [name, read] of [["json(s)", (s) => json(s).rows.length], ["s.rows.length", (s) => s.rows.length], ["filter", (s) => s.rows.filter((r) => r.v).length]]) {
  const s = store({ rows: Array.from({ length: 1000 }, (_, i) => ({ v: i % 2 })), n: 0 }), other = store({ z: 0 }); let runs = 0;
  const value = computed(() => (runs++, read(s)));
  const a = performance.now(); for (let i = 0; i < 200; i++) onUpdate(other, () => void value())(); 
  console.log(process.argv[2].split("/").pop(), name, "200 readers come and go:", runs, "runs", ((performance.now() - a) * 5).toFixed(1), "us each");
}

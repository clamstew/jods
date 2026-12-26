const { store, onUpdate } = await import(process.argv[2] + "/dist/index.js"); const out = {};
const t = (name, n, fn) => { const all = []; for (let r = 0; r < 25; r++) { const a = performance.now(); for (let i = 0; i < n; i++) fn(i + r * n); all.push((performance.now() - a) * 1e6 / n); } out[name] = Math.round(all.sort((a, b) => a - b)[4]); };
const s = store({ n: 0, rows: Array.from({ length: 1000 }, (_, i) => ({ id: i, v: 0 })) }); t("write, nobody", 20000, (i) => { s.rows[i % 1000].v = i; });
const stop = onUpdate(s, () => void s.rows); t("write, 1 reads the list", 5000, (i) => { s.rows[i % 1000].v = i; }); t("come and go", 2000, () => onUpdate(s, () => void s.rows)()); stop();
const inner = store({ n: 0 }), outer = store({ inner }); const st = onUpdate(outer, () => void outer.inner); t("write inside", 5000, (i) => { inner.n = i; }); st();
console.log(process.argv[2].split("/").pop().padEnd(8), JSON.stringify(out));

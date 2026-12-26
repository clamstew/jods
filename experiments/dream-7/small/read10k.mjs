// what does it cost to read 10,000 rows with two fields: plain, through the store without a reader, and with one that notes?
const D = process.argv[2] + "/dist/", { store, onUpdate, untracked } = await import(D + "index.js");
const make = () => ({ rows: Array.from({ length: 10000 }, (_, i) => ({ id: i, label: "acorn " + i })), n: 0 });
const read = (s) => { let x = 0; for (const row of s.rows) x += row.id + row.label.length; return x; };
const middle = (fn, n = 40) => { const all = []; for (let i = 0; i < n; i++) { const t = performance.now(); fn(); all.push(performance.now() - t); } return all.sort((a, b) => a - b)[n >> 1].toFixed(2); };
const plain = make(), s = store(make()); read(s);
console.log(process.argv[2].split("/").pop(), "plain", middle(() => read(plain)), "| store, nobody notes", middle(() => read(s)), "| ms");
let x = 0; const stop = onUpdate(s, () => { void s.n; x += read(s); });
console.log("  onUpdate reads all, after a write of one label:", middle(() => { s.rows[5].label += "!"; }), "| of n:", middle(() => { s.n++; }), "ms"); stop();

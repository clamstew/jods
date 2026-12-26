const { store, onUpdate, json } = await import(process.argv[2]);
const reads = { "reads outer.inner": (o) => o.inner, "reads nothing": () => {}, "json(outer)": (o) => json(o), "reads outer.inner.n": (o) => o.inner.n };
for (const [name, read] of Object.entries(reads)) for (const nested of [true, false]) {
  const inner = nested ? store({ n: 0 }) : { n: 0 }, outer = store({ inner, a: 1 }), write = nested ? inner : outer.inner;
  const time = () => { const all = []; for (let r = 0; r < 15; r++) { const t = performance.now(); for (let i = 0; i < 100; i++) write.n++; all.push((performance.now() - t) * 10); } return all.sort((a, b) => a - b)[7].toFixed(1); };
  time(); const before = time(); for (let i = 0; i < 5000; i++) onUpdate(outer, () => { read(outer); })(); console.log(name.padEnd(20), nested ? "store inside " : "plain object ", before, "us ->", time(), "us");
}

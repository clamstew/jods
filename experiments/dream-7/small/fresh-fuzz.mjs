// node fresh-fuzz.mjs <build> <programs> <first seed>: after each step, what a subscriber saw last must be what it would see now. Stores inside stores, readers that come and go.
const [, , A, COUNT = "5000", FIRST = "1"] = process.argv;
const { store, computed, onUpdate, json } = await import(A + "/dist/index.js"), { batch } = await import(A + "/dist/batch.js");
const T = JSON.stringify; let bad = 0, checks = 0;
for (let seed = +FIRST; seed < +FIRST + +COUNT; seed++) {
  let x = (seed * 7919) % 2147483646 + 1; const rnd = (n) => (x = (x * 48271) % 2147483647) % n;
  const inner = [0, 1, 2].map((i) => store({ n: i, o: { p: 0 }, list: [{ v: 1 }] })), outer = [0, 1].map((i) => store({ a: inner[i], b: { deep: inner[2] }, rows: [inner[0], { v: 2 }], n: 0 }));
  const O = () => outer[rnd(2)], I = () => inner[rnd(3)], comp = [...outer, ...inner].map((s) => [computed(() => T(s)), computed(() => T(s.a ?? s.o)), computed(() => s.n + (s.rows ?? s.list).length)]).flat();
  // Taking all of another store is not followed, on purpose: only parts of it. All of its own store, and all through a computed value, is.
  const part = [(o) => o.a.n, (o) => T(o.b.deep.o), (o) => o.rows.length, (o) => T(o.rows.map((r) => r.v)), (o) => o.n, (o, i) => T(i.o), (o, i) => T(i.list), (o, i) => i.n, ...comp.map((c) => () => c())];
  const whole = [(o) => T(o.a), (o) => T(o.b), (o) => T(o.rows), (o) => T(o.rows[0]), (o) => T(o), (o) => T(json(o)), (o) => T(json(o.a)), (o) => T(json(o.b))];
  const subs = new Map(), log = []; let id = 0;
  const listen = () => {
    const me = ++id, mine = rnd(2), o = O(), i = I(), own = mine ? o : I(), reads = mine ? [...part, ...whole, ...whole] : part, a = rnd(reads.length), b = rnd(reads.length), flip = rnd(3) === 0, stops = rnd(6) === 0; let c = 0;
    const read = () => (flip && c % 2 ? T([reads[a](o, i)]) : T([reads[a](o, i), reads[b](o, i)])), w = { last: "", read, me };
    log.push(`listen ${me} own ${outer.includes(own) ? "outer" + outer.indexOf(own) : "inner" + inner.indexOf(own)} o${outer.indexOf(o)} i${inner.indexOf(i)} ${reads[a]} ${reads[b]}${flip ? " flip" : ""}${stops ? " stops" : ""}`);
    w.stop = onUpdate(own, () => { c++; w.last = read(); w.c = c; if (stops && c === 2) { const k = [...subs.keys()].find((k) => k !== me); if (k) { subs.get(k).stop(); subs.delete(k); } } });
    w.now = () => { const was = c; c = w.c; const r = read(); c = was; return r; }; subs.set(me, w);
  };
  const quit = () => { const k = [...subs.keys()][rnd(subs.size || 1)]; subs.get(k)?.stop(); subs.delete(k); log.push("stop " + k); };
  const steps = [listen, listen, listen, listen, listen, quit, quit, quit, quit, quit, () => I().n++, () => I().o.p++, () => (I().o = { p: rnd(9) }), () => I().list.push({ v: rnd(5) }), () => { const l = I().list; if (l[0]) l[0].v++; }, () => O().n++, () => (O().a = I()), () => (O().b = { deep: I() }), () => (O().b.deep = I()), () => O().rows.push(I()), () => { const r = O().rows; if (r.length > 1) r.pop(); }, () => O().rows.reverse(), () => { const o = O(), i = I(); batch(rnd(2) ? o : i, () => { i.n++; o.n++; i.list.push({ v: 0 }); if (rnd(2)) o.a = i; }); }];
  for (let k = 0; k < +(process.argv[5] || 30); k++) {
    const s = rnd(steps.length); if (s > 9) log.push("" + steps[s]); steps[s]();
    let wrong; for (const w of subs.values()) { checks++; if (w.last !== w.now()) { wrong = w; break; } }
    if (wrong) { if (++bad < 3) console.log(`seed ${seed}: ${wrong.me} saw ${wrong.last.slice(0, 120)} and not ${wrong.now().slice(0, 120)}\n  ${log.join("\n  ")}`); break; }
  }
  subs.forEach((w) => w.stop());
}
console.log(A.split("/").slice(-2).join("/"), COUNT, "programs,", checks, "checks,", bad, "wrong");

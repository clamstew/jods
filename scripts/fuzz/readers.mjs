// Does every subscriber always hold the newest value, while others come and go?
//
//   node scripts/fuzz/readers.mjs <folder with dist> [seconds=60] [first seed=1]
//
// Stores inside stores, computed values that lose their last reader and get a new one, stops inside of a run, batches.
// After each step, what a subscriber saw last must be what it would see now, and a computed value what its function
// gives now. It needs no second build.
import path from "node:path";
import { pathToFileURL } from "node:url";

const [, , folder = ".", seconds = "60", first = "1"] = process.argv;
const load = (name) =>
  import(pathToFileURL(path.resolve(folder, "dist", name)).href);
const { store, computed, onUpdate, json, flush = () => {} } = await load("index.js");
const { batch } = await load("batch.js");
const text = JSON.stringify;
const result = (fn) => {
  try {
    return fn();
  } catch (error) {
    return String(error);
  }
};

function program(seed) {
  let x = ((seed * 7919) % 2147483646) + 1;
  const random = (n) => (x = (x * 48271) % 2147483647) % n;
  const inner = [0, 1, 2].map((n) =>
    store({ n, o: { p: 0 }, list: [{ v: 1 }] }),
  );
  const outer = [0, 1].map((i) =>
    store({
      a: inner[i],
      b: { deep: inner[2] },
      rows: [inner[0], { v: 2 }],
      n: 0,
    }),
  );
  const anyOuter = () => outer[random(2)];
  const anyInner = () => inner[random(3)];
  const values = [...outer, ...inner]
    .flatMap((s) => [
      () => text(s),
      () => text(json(s)),
      () => text(s.a ?? s.o),
      () => s.n + (s.rows ?? s.list).length,
      () => {
        if (json(s).n % 2) throw new Error("odd");
        return text(s);
      },
    ])
    .map((fn) => Object.assign(computed(fn), { now: fn }));
  // To take all of another store is not followed, on purpose. Parts of it are, and a computed value of it.
  const part = [
    (o) => o.a.n,
    (o) => text(o.b.deep.o),
    (o) => o.rows.length,
    (o) => text(o.rows.map((row) => row.v)),
    (o) => o.n,
    (o, i) => text(i.o),
    (o, i) => text(i.list),
    (o, i) => i.n,
    ...values.map((value) => () => result(value)),
  ];
  const whole = [
    (o) => text(o),
    (o) => text(o.a),
    (o) => text(o.b),
    (o) => text(o.rows),
    (o) => text(o.rows[0]),
    (o) => text(json(o)),
    (o) => text(json(o.a)),
    (o) => text(json(o.b)),
  ];

  const readers = new Map();
  const log = [];
  let id = 0;
  const come = () => {
    const me = ++id;
    const o = anyOuter();
    const i = anyInner();
    const own = random(2) ? o : i;
    const reads = own === o ? [...part, ...whole, ...whole] : part;
    const [a, b] = [reads[random(reads.length)], reads[random(reads.length)]];
    const flips = !random(3); // it does not read the same each time
    const stops = !random(6); // its second run stops another one
    const see = (run) =>
      text(flips && run % 2 ? [a(o, i)] : [a(o, i), b(o, i)]);
    const reader = { runs: 0, saw: "", now: () => see(reader.runs) };
    reader.stop = onUpdate(own, () => {
      reader.saw = see(++reader.runs);
      if (stops && reader.runs === 2)
        go([...readers.keys()].find((k) => k !== me));
    });
    readers.set(me, reader);
    log.push(
      `${me} comes: onUpdate(${own === o ? `outer[${outer.indexOf(o)}]` : `inner[${inner.indexOf(i)}]`}), ` +
        `o = outer[${outer.indexOf(o)}], i = inner[${inner.indexOf(i)}], reads ${a} and ${b}${flips ? ", flips" : ""}${stops ? ", stops" : ""}`,
    );
  };
  const go = (k = [...readers.keys()][random(readers.size || 1)]) => {
    readers.get(k)?.stop();
    readers.delete(k);
    log.push(`${k} goes`);
  };
  const writes = [
    () => anyInner().n++,
    () => anyInner().o.p++,
    () => (anyInner().o = { p: random(9) }),
    () => anyInner().list.push({ v: random(5) }),
    () => anyInner().list[0].v++,
    () => anyOuter().n++,
    () => (anyOuter().a = anyInner()),
    () => (anyOuter().b = { deep: anyInner() }),
    () => (anyOuter().b.deep = anyInner()),
    () => anyOuter().rows.push(anyInner()),
    () => anyOuter().rows.reverse(),
    () => {
      const { rows } = anyOuter();
      if (rows.length > 1) rows.pop();
    },
    () => {
      const [o, i] = [anyOuter(), anyInner()];
      batch(random(2) ? o : i, () => {
        i.n++;
        o.n++;
        i.list.push({ v: 0 });
        if (random(2)) o.a = i;
      });
    },
  ];

  try {
    for (let step = 0; step < 150; step++) {
      const kind = random(23);
      if (kind < 5) come();
      else if (kind < 10) go();
      else {
        log.push(String(writes[kind - 10]).replace(/\s+/g, " "));
        writes[kind - 10]();
      }
      if (!random(3)) {
        const value = values[random(values.length)];
        log.push(`value ${values.indexOf(value)} is read`);
        const [saw, now] = [value, value.now].map(result);
        if (saw !== now)
          return `seed ${seed}: a value is ${saw}\n  and its function gives ${now}\n  ${log.join("\n  ")}`;
      }
      flush(); // a computed value is right before that too, so it was read above
      for (const [k, reader] of readers) {
        const now = reader.now();
        if (reader.saw !== now)
          return `seed ${seed}: ${k} saw ${reader.saw}\n  and now it is ${now}\n  ${log.join("\n  ")}`;
      }
    }
  } finally {
    for (const reader of readers.values()) reader.stop();
  }
}

const end = Date.now() + +seconds * 1000;
let programs = 0;
let wrong = 0;
for (let seed = +first; Date.now() < end; seed++) {
  programs++;
  const problem = program(seed);
  if (problem && ++wrong === 1) console.log(problem);
}
console.log(`${programs} programs, ${wrong} wrong`);
process.exit(wrong ? 1 : 0);

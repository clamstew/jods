// node rand-br.mjs [seconds] [first seed] [7|6]
import { open, end } from "./br.mjs";
const [, , seconds = "20", first = "1", which = "7", max = "5"] = process.argv;
const b = await open(which);
const res = await b.run(async (j, { seconds, first, max, small }) => {
  const { program } = await import("/w4/rand.js");
  const stop = Date.now() + seconds * 1000, list = [];
  let n = 0, steps = 0, kept = 0, both = 0, wrong = 0;
  const kinds = new Map();
  for (let seed = first; Date.now() < stop; seed++) {
    const out = program(j, seed, { small, attach: seed % 2 });
    n++; steps += out.steps; kept += out.kept;
    if (out.both) { both++; const k = out.both.slice(0, 80); kinds.set(k, (kinds.get(k) || 0) + 1); }
    if (out.wrong) { wrong++; delete out.templates; list.push(out); }
  }
  const best = new Map();
  for (const o of list.sort((a, b) => a.size - b.size)) {
    const k = o.wrong.replace(/^seed \d+, step \d+: /, "").replace(/[\d]+/g, "0").slice(0, 14);
    const l = best.get(k) || []; best.set(k, l);
    if (l.length < max) l.push(o);
  }
  return { list: [...best.values()].flat(), sum: { programs: n, steps, kept, both, wrong }, kinds: [...kinds] };
}, { seconds: +seconds, first: +first, max: +max, small: !process.env.BIG });
for (const o of res.list) console.log(o.wrong.slice(0, 500) + "\n   page: " + o.html.slice(0, 500) + "\n   " + o.used.join("\n   ") + "\n" + o.data.slice(0, 2500) + "\n");
console.log(process.env.BROWSER || "chromium", res.sum, JSON.stringify(res.kinds), b.log.slice(0, 5));
await b.close(); end();

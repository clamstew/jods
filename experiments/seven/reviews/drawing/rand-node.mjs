// node rand-node.mjs [seconds] [first seed] [7|6]
import { load, seven, six } from "./dom.mjs";
import { program } from "./rand.js";
const [, , seconds = "20", first = "1", which = "7", max = "5"] = process.argv;
const j = await load(which === "6" ? six : seven);
const end = Date.now() + seconds * 1000;
const list = [];
let n = 0, steps = 0, kept = 0, both = 0, wrong = 0;
const kinds = new Map();
for (let seed = +first; Date.now() < end; seed++) {
  const out = program(j, seed, { small: !process.env.BIG });
  n++; steps += out.steps; kept += out.kept;
  if (out.both) { both++; const k = out.both.slice(0, 80); kinds.set(k, (kinds.get(k) || 0) + 1); }
  if (out.wrong) { wrong++; list.push(out); }
}
const best = new Map();
for (const o of list.sort((a, b) => a.size - b.size)) {
  const k = o.wrong.replace(/^seed \d+, step \d+: /, "").replace(/[\d]+/g, "0").slice(0, 14);
  const l = best.get(k) || []; best.set(k, l);
  if (l.length < +max) l.push(o);
}
for (const [k, l] of best) for (const o of l) console.log(o.wrong.slice(0, 500) + "\n   page: " + o.html.slice(0, 500) + "\n   " + o.used.join("\n   ") + "\n" + o.data.slice(0, 2500) + "\n");
console.log({ programs: n, steps, kept, both, wrong }, kinds);

// node in-out.mjs <jods.mjs> [seconds] [first]: stores that go into others and out again, and history() for each
const [, , lib, seconds = 15, first = 1] = process.argv; const { store, history, flush, onUpdate } = await import(lib);
const NODE = Symbol.for("jods.n"); let n; const pick = (m) => (n = (n * 48271) % 2147483647) % m;
const kinds = {}, shortest = {}; let programs = 0, steps = 0;
for (let seed = +first, end = Date.now() + seconds * 1000; Date.now() < end; seed++, programs++) {
  n = (seed * 7919) % 2147483647; const log = []; let stop = 0;
  const wrong = (what, more) => { if (stop) return; stop = 1; kinds[what] = (kinds[what] || 0) + 1; if (!shortest[what] || log.length < shortest[what][0]) shortest[what] = [log.length, `${what} (${seed}):\n  ${log.join("\n  ")}\n   ${more}`]; };
  const all = [0, 1, 2].map((i) => store({ n: 0, in: null, l: [{ n: 0, in: null }] })), names = "ABC", order = [0, 1, 2].sort(() => pick(3) - 1);
  const nr = (v) => { const x = v?.[NODE]; return x && x.s.x === x ? all.findIndex((s) => s[NODE] === x) : -1; };
  const own = (i) => JSON.stringify((function show(v, top) { const k = top ? -1 : nr(v); if (k >= 0) return "@" + names[k]; if (Array.isArray(v)) return v.map((x) => show(x)); return v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, show(v[k])])) : v; })(all[i], 1));
  const has = (states, i, seen = new Set()) => { if (!seen.has(i)) { seen.add(i); for (const [, x] of states[i].matchAll(/@(\w)/g)) has(states, names.indexOf(x), seen); } return seen; };
  const now = () => all.map((_, i) => own(i)); let last = now();
  const models = all.map((s, i) => ({ i, h: history(s), steps: [], at: 0 })), heard = all.map(() => ""); all.forEach((s, i) => onUpdate(s, () => { heard[i] = JSON.stringify(s); }));
  /** A turn is over. by: this history did it */
  const see = (by) => { const is = now(); for (const m of models) if (m !== by) { const mine = new Set([...has(last, m.i), ...has(is, m.i)]), diff = [...mine].filter((i) => last[i] !== is[i]); if (diff.length) { m.steps.length = m.at; m.steps.push(new Map(diff.map((i) => [i, last[i]]))); m.at++; } } last = is; };
  const check = (what) => { for (const m of models) if (m.h.currentIndex !== m.at || m.h.length !== m.steps.length) wrong("steps after " + what, `${names[m.i]}: is ${m.h.currentIndex} of ${m.h.length}, not ${m.at} of ${m.steps.length}`); all.forEach((s, i) => heard[i] !== JSON.stringify(s) && wrong("a subscriber after " + what, `${names[i]} heard ${heard[i]}\n   not ${JSON.stringify(s)}`)); };
  try {
    for (let t = 0; t < 14 && !stop; t++) {
      if (pick(3)) {
        for (let k = 1 + pick(3), start = 1; k--; start = 0) { const i = pick(3), s = all[i], o = pick(2) ? s : s.l[pick(s.l.length || 1)] || s, at = names[i] + (o === s ? "" : ".l[]"), w = pick(6), j = pick(3);
          if (w < 2) { o.n = pick(5); log.push(`${at}.n = ${o.n}`); } else if (w === 2) { if (!start || j === i || has(now(), j).has(i)) continue; log.push(`${at}.in = ${names[j]}`); o.in = all[j]; } else if (w === 3) { log.push(`${at}.in = null`); o.in = null; } else if (w === 4) { log.push(`${names[i]}.l.push()`); s.l.push({ n: pick(3), in: null }); } else { log.push(`${names[i]}.l.shift()`); s.l.shift(); } }
        flush(); log.push("|"); see(); check("a turn");
      } else {
        const m = models[pick(3)], back = pick(3); log.push(`${names[m.i]}.${back ? "undo" : "redo"}()`); steps++;
        const step = m.steps[back ? m.at - 1 : m.at]; back ? m.h.undo() : m.h.redo();
        if (step) { const want = [...last]; for (const [i, was] of step) { want[i] = was; step.set(i, last[i]); } m.at += back ? -1 : 1; const is = now(); if (all.some((_, i) => all.some((_, j) => i !== j && has(is, i).has(j) && has(is, j).has(i)))) break; if (is.join() !== want.join()) wrong(back ? "undo" : "redo", `is  ${is}\n   not ${want}`); }
        see(m); check(back ? "undo()" : "redo()");
      }
    }
  } catch (e) { wrong("an error: " + e.message, e.stack.split("\n").slice(1, 4).join("\n")); }
}
for (const [, t] of Object.values(shortest)) console.log(t.slice(0, 1200));
console.log(`${programs} programs, ${steps} times undo or redo. Wrong:`, JSON.stringify(kinds)); process.exit();

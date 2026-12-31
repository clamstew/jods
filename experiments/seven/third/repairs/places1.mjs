// node places.mjs <jods.mjs> [seconds] [first]: objects that go to other places, are kept by the app and come back. This page, another one and a reload have to be the same
const [, , lib, seconds = 15, first = 1] = process.argv;
const { store, history, flush, persist, sync } = await import(lib); globalThis.document = {};
const NODE = Symbol.for("jods.n"), bare = (v) => (v && typeof v === "object" && v[NODE]?.o) || v;
let n; const pick = (m) => (n = (n * 48271) % 2147483647) % m;
const show = (v) => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const kinds = {}, shortest = {}; let programs = 0, turns = 0;
for (let seed = +first, end = Date.now() + seconds * 1000; seed <= +(process.env.LAST || 1e9) && Date.now() < end; seed++, programs++) {
  n = (seed * 7919) % 2147483647; const log = []; let stop = 0, ids = 0;
  const wrong = (what, more) => { if (stop) return; stop = 1; kinds[what] = (kinds[what] || 0) + 1; if (!shortest[what] || log.length < shortest[what][0]) shortest[what] = [log.length, `${what} (${seed}):\n  ${log.join("\n  ")}\n   ${more}`]; };
  const rows = pick(2), row = () => ({ ...(rows ? { id: ++ids } : {}), n: pick(5), in: { n: pick(5) } });
  const begin = { a: { n: 0, l: [row(), row()] }, b: { l: [row()] }, c: null, l: [row(), row()] };
  const lines = [], news = [], tabs = [0, 1].map((k) => { const s = store(structuredClone(begin)); let fn; const h = history(s); sync(s, { postMessage: (d) => (lines.push(d), news.push([k, d])), addEventListener: (t, f) => (fn = f) }); return { s, h, hear: (d) => fn({ data: d }) }; });
  const tell = () => { for (let i = 0; i < 9 && news.length; i++) { for (const [k, d] of news.splice(0)) tabs[1 - k].hear(d); flush(); } };
  tell(); const kept = [], s = tabs[0].s;
  const find = (type, S = s) => { let o = S, at = "s"; for (let d = 1 + pick(5); d--; ) { const ks = Object.keys(o).filter((k) => typeof o[k] === "object" && o[k]); if (!ks.length) break; const k = ks[pick(ks.length)]; o = o[k]; at += "." + k; } return !type || Array.isArray(o) === (type === "list") ? [o, at] : [S, "s"]; };
  const inside = (v, x) => bare(v) === bare(x) || (typeof v === "object" && v && Object.values(v).some((y) => inside(y, x)));
  try {
    for (let t = 0; t < 8 && !stop; t++, turns++) {
      for (let m = 1 + pick(4); m--; ) {
        const [o, at] = find(), what = pick(9);
        if (what < 4) { // from somewhere in the store, or what the app has kept
          let [v, from] = kept.length && pick(2) ? kept[pick(kept.length)] : find(); if (v === s || inside(v, o)) continue;
          if (pick(3) === 0) kept.push([v, "kept " + from]);
          if (Array.isArray(o)) { if (rows && (!v.id || o.some((x) => x.id === v.id))) continue; log.push(`${at}.push(${from})`); o.push(v); }
          else { const k = ["a", "b", "c", "x"][pick(4)]; if (o === s && k === "x") continue; log.push(`${at}.${k} = ${from}`); o[k] = v; }
        } else if (what === 4) { const [v, from] = find(); if (v !== s) kept.push([v, "kept " + from]), log.push("keep " + from); }
        else if (what === 5) { if (Array.isArray(o)) { log.push(`${at}.shift()`); o.shift(); } else if (o !== s) { const k = ["a", "b", "c", "l"][pick(4)]; log.push(`delete ${at}.${k}`); delete o[k]; } }
        else if (what === 6 && Array.isArray(o)) { log.push(`${at}.push(new)`); o.push(row()); }
        else if (!Array.isArray(o) && o !== s) { o.n = pick(9); log.push(`${at}.n = ${o.n}`); }
      }
      const back = pick(6) === 0; if (back) { log.push("undo()"); tabs[0].h.undo(); }
      flush(); tell(); log.push("|"); if (pick(4) === 0) { const [o, at] = find("object", tabs[1].s); if (o !== tabs[1].s) { o.n = pick(9); log.push(`other tab: ${at}.n = ${o.n} |`); flush(); tell(); } }
      const is = show(s), b = show(tabs[1].s);
      const seen = new Map(), look = (v, at) => { v = bare(v); if (typeof v !== "object" || !v) return; if (seen.has(v)) wrong("one object at two places", `${seen.get(v)} and ${at}`); else { seen.set(v, at); for (const k in v) look(v[k], at + "." + k); } };
      if (is !== b) wrong("the other tab has something else", `here  ${is}\n   there ${b}`); look(s, "s");
      if (stop) break;
      const again = store(structuredClone(begin)); let k = 0; const off = sync(again, { postMessage() {}, addEventListener: (t, f) => t === "message" && lines.forEach((data) => f({ data })), removeEventListener() {} }); flush();
      if (show(again) !== is) wrong("after a reload", `here  ${is}\n   later ${show(again)}`); off();
    }
  } catch (e) { wrong("an error: " + e.message, e.stack.split("\n").slice(1, 4).join("\n")); }
}
for (const [, t] of Object.values(shortest)) console.log(t.slice(0, 1500));
console.log(`${programs} programs, ${turns} turns. Wrong:`, JSON.stringify(kinds));

process.exit()

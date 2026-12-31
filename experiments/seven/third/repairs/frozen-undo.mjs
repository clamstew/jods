// node frozen-undo.mjs <folder with dist> [seconds] [first]: a store and a plain graph of objects side by side
import { pathToFileURL } from "node:url";
const [, , dir, seconds = 20, first = 1, only] = process.argv, d = pathToFileURL(dir + "/dist/");
const { store, onUpdate, flush, json } = await import(d + "index.js"), { history } = await import(d + "history.js");
const SAVE = process.env.SAVE; // small: jods/persist, live: persist() of jods/live
const save = SAVE && (await import(d + (SAVE === "small" ? "persist.js" : "live.js"))).persist;
if (SAVE) globalThis.document = {};
const disk = () => { const m = new Map(); return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }; };
const NODE = Symbol.for("jods.n"), bare = (v) => (v && typeof v === "object" && v[NODE]?.o) || v;
let seed; const r = (n) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), (seed >> 8) % n);
// the graph as text: which object is the same as which. Keys sorted
const canon = (v, ids = new Map(), alias = true) => {
  v = bare(v);
  if (typeof v !== "object" || !v) return JSON.stringify(v);
  if (ids.has(v)) { if (alias) return "#" + ids.get(v); }
  else ids.set(v, ids.size);
  return Array.isArray(v) ? `[${v.map((x) => canon(x, ids, alias))}]` : `{${Object.keys(v).sort().map((k) => k + ":" + canon(v[k], ids, alias))}}`;
};
const text = (v) => canon(v, new Map(), false);
const cyclic = (v, up = []) => { v = bare(v); return typeof v === "object" && v && (up.includes(v) || (up = [...up, v], Object.values(v).some((x) => cyclic(x, up)))); };
const clone = (v, seen = new Map()) => { v = bare(v); if (typeof v !== "object" || !v) return v; if (seen.has(v)) return seen.get(v); const o = Array.isArray(v) ? [] : {}; seen.set(v, o); for (const k in v) o[k] = clone(v[k], seen); return o; };
const kinds = {}, shortest = {}; let programs = 0, turns = 0, steps = 0;
for (let id = +first, end = performance.now() + seconds * 1000; performance.now() < end && (!only || id < +first + +only); id++, programs++) {
  seed = id * 7919 + 1;
  const log = []; let stop = 0;
  const wrong = (what, more) => { if (stop) return; stop = 1; kinds[what] = (kinds[what] || 0) + 1; if (!shortest[what] || log.length < shortest[what][0]) shortest[what] = [log.length, `${what} (program ${id}):\n  ${log.join("\n  ")}\n   ${more}`]; };
  let ids = 0;
  const pool = []; // values that the app holds on to: [value, its text at that time, was it given out frozen or by json()]
  const value = (depth = 0) => {
    if (depth > 2 || !r(3)) return r(4);
    let v;
    if (pool.length && !r(5)) return pool[r(pool.length)].v;
    v = r(2) ? Array.from({ length: r(4) }, () => value(depth + 1)) : Object.fromEntries(["a", "b", "c"].slice(r(3)).map((k) => [k, value(depth + 1)]));
    if (r(2)) { Object.freeze(v); }
    return v;
  };
  const deepFrozen = (v) => typeof v !== "object" || !v || (Object.isFrozen(v) && Object.values(v).every(deepFrozen));
  const start = { a: [{ a: 1 }, { a: 2 }], b: { a: { b: 1 } }, c: 0 };
  const s = store(clone(start)); let model = clone(start);
  const place = SAVE && disk(), early = r(2); let h = early && history(s, { maxEntries: 1000 });
  const end = SAVE ? save(s, "x", place) : () => {};
  h ||= history(s, { maxEntries: 1000 });
  let heard = ""; onUpdate(s, () => { heard = JSON.stringify(s); });
  const states = [text(model)]; let at = 0;
  const given = []; // results of json(): they may not change
  /** What the store promises: what is cold is copied, once for each write. `v` for the store, the result for the model */
  const thaw = (v, seen = new Map()) => clone(v, seen);
  try {
    for (let t = 0; t < 10 && !stop; t++, turns++) {
      const many = 1 + r(3); let again = 0;
      for (let m = 0; m < many && !stop; m++) {
        // a place in both
        let A = s, B = model, k = ["a", "b", "c"][r(3)], where = "s." + k;
        for (let d = r(4); d-- && typeof B[k] === "object" && B[k]; ) { const ks = Object.keys(B[k]); if (!ks.length) break; A = A[k]; B = B[k]; k = ks[r(ks.length)]; where += "." + k; }
        const list = Array.isArray(B[k]) && r(3) ? 1 : 0, how = r(10);
        if (list) {
          const la = A[k], lb = B[k];
          const x = value(), y = clone(x);
          const op = r(8), by = (a, b) => (JSON.stringify(a) ?? "") < (JSON.stringify(b) ?? "") ? -1 : 1;
          log.push(`${where} ${["push", "unshift", "splice(0,1,x)", "sort", "reverse", "pop", "shift", "fill"][op]} ${Object.isFrozen(x) ? "frozen " : ""}${JSON.stringify(x)}`);
          [(l, x) => l.push(x), (l, x) => l.unshift(x), (l, x) => l.splice(0, 1, x), (l) => l.sort(by), (l) => l.reverse(), (l) => l.pop(), (l) => l.shift(), (l, x) => l.fill(x, 0, 1)].map((f, i) => i === op && (f(la, x), f(lb, y)));
          if (op < 3 || op === 7) again = 1;
        } else if (how < 4) {
          const v = value(); log.push(`${where} = ${Object.isFrozen(v) ? "frozen " : ""}${canon(v)}`);
          if (r(2) && typeof v === "object" && deepFrozen(v)) pool.push({ v, t: text(v), frozen: true });
          B[k] = clone(v); A[k] = v; again = 1;
        } else if (how < 7) { // something that is in the store, at another place
          let F = s, G = model, q = ["a", "b", "c"][r(3)], from = "s." + q;
          for (let d = r(4); d-- && typeof G[q] === "object" && G[q]; ) { const ks = Object.keys(G[q]); if (!ks.length) break; F = F[q]; G = G[q]; q = ks[r(ks.length)]; from += "." + q; }
          const inside = (v, x) => v === x || (typeof v === "object" && v && Object.values(v).some((y) => inside(y, x)));
          const way = r(4);
          if (way < 3 && inside(G[q], B)) continue; // no circles
          if (way < 3) { log.push(`${where} = ${from}`); B[k] = G[q]; A[k] = F[q]; }
          else if (way === 3) { log.push(`${where} = json(${from})`); const c = json(F[q]); if (typeof c === "object" && c) { given.push([c, text(c), log.length]); pool.push({ v: c, t: text(c), frozen: true }); } B[k] = clone(JSON.parse(JSON.stringify(G[q]))); A[k] = c; again = 1; }
          else { log.push(`${where} = immer(${from})`); const o = F[q]; if (typeof o === "object" && o) { const n = Array.isArray(o) ? [...o] : { ...o };  
              // what stays in the store is frozen then. So all of it is replaced
              log.pop(); continue; } }
        } else if (how < 8 && !Array.isArray(B)) { log.push(`delete ${where}`); if (B !== model) { delete B[k]; delete A[k]; } }
        else { const n = r(5); log.push(`${where} = ${n}`); A[k] = n; B[k] = n; }
        if (r(6) === 0) { const j = json(s); given.push([j, text(j), log.length]); if (JSON.stringify(j) !== JSON.stringify(s)) wrong("json() is not JSON.stringify()", `${JSON.stringify(j)}\n   ${JSON.stringify(s)}`); }
        if (text(s) !== text(model)) wrong("the state after a write", `is  ${text(s)}\n   not ${text(model)}`);
        else if (canon(s) !== canon(model)) { if (!again) wrong("which object is the same as which", `is  ${canon(s)}\n   not ${canon(model)}`); model = clone(s); }
      }
      if (stop) break;
      log.push("|"); flush(); if (SAVE === "live") model = JSON.parse(JSON.stringify(model)); if (text(s) !== text(model)) { wrong("the state after a turn", `is  ${text(s)}\n   not ${text(model)}`); break; }
      if (heard !== JSON.stringify(s)) wrong("the subscriber has something old", `${heard}\n   ${JSON.stringify(s)}`);
      const now = text(model);
      if (now !== states[at]) { states.length = ++at; states.push(now); steps++; }
      if (h.currentIndex !== at || h.length !== states.length - 1) { wrong("the number of steps", `is ${h.currentIndex} of ${h.length}, not ${at} of ${states.length - 1}\n   ${states[at - 1]}\n   ${now}`); break; }
      for (let n = r(3) ? 0 : 1 + r(3); n-- && !stop; ) {
        const back = r(3); log.push(back ? "undo()" : "redo()"); back ? h.undo() : h.redo();
        at = back ? Math.max(0, at - 1) : Math.min(states.length - 1, at + 1);
        if (text(s) !== states[at]) wrong(back ? "undo()" : "redo()", `is  ${text(s)}\n   not ${states[at]}`);
        if (heard !== JSON.stringify(s)) wrong("the subscriber after undo()", `${heard}\n   ${JSON.stringify(s)}`);
        if (JSON.stringify(json(s)) !== JSON.stringify(s)) wrong("json() after undo()", "");
        model = clone(s);
      }
      for (const [j, was, n] of given) if (text(j) !== was) wrong("what json() gave has changed", `of line ${n}: is ${text(j)}\n   was ${was}`);
      for (const p of pool) if (p.frozen && text(p.v) !== p.t) wrong("what was frozen has changed", `is ${text(p.v)}\n   was ${p.t}`);
    }
    while (!stop && at > 0) { h.undo(); at--; log.push("undo()"); if (text(s) !== states[at]) wrong("undo() at the end", `is  ${text(s)}\n   not ${states[at]}`); }
  } catch (e) { wrong("an error: " + e.message, e.stack.split("\n").slice(1, 4).join("\n")); }
  if (SAVE && !stop) { flush(); const was = text(s); end(); const again = store(clone(start)), off = save(again, "x", place); if (text(again) !== was) wrong("after a reload", `is  ${text(again)}\n   not ${was}`); off(); }
  h.destroy();
}
for (const [, t] of Object.values(shortest)) console.log(t);
console.log(`${programs} programs, ${turns} turns, ${steps} steps. Wrong:`, JSON.stringify(kinds));

// node shared-undo.mjs [seconds] [mode ...]: random programs with up to 3 people who write, undo and redo in one shared store.
//   same   everybody writes everywhere: all end with the same data, and the tree says what the store shows
//   own    everybody has a part of the data: undo of all gives the start of my part and nothing else, redo of all brings it back
//   one    one person: undo() and redo() against a list of JSON texts
//   mark   the test writes down who changed each value last, as this side saw it: undo() and redo() never change a value of somebody else
import { store, history, record, build, flush } from "./jods.mjs";
import { begin as program, change, coin, int, norm, pick, start } from "./programs.mjs";
const [, , seconds = 10, ...chosen] = process.argv, modes = chosen.length ? chosen : ["same", "own", "one", "mark"];
let clock = 1.8e12; Date.now = () => (clock += 1);
const LOG = process.env.LOG, say = (...x) => LOG && console.log(...x);
const wrongs = {}; let programs = 0, undos = 0, told = 0, skips = 0;
const bad = (what, info) => { wrongs[what] = (wrongs[what] || 0) + 1; if (told < +(process.env.SHOW || 1)) { told++; console.log(what, "seed", first, info); } throw what; };
let first;
const run = async (mode) => {
  let c = 0, who = "";
  program(+first.split(" ")[0], () => who + "-" + ++c);
  const n = mode === "one" ? 1 : 2 + int(2), begin = mode === "own" ? Object.fromEntries([0, 1, 2].map((i) => ["p" + i, start()])) : start(), pipes = new Map(), any = coin(); // any: messages can overtake each other
  const sides = Array.from({ length: n }, (_, i) => { const s = store(structuredClone(begin)), r = record(s), out = [], me = (ops) => out.push(...ops); r.sides.add(me); return { i, s, r, out, me, h: history(s, { maxEntries: 1000 }), mine: () => (mode === "own" ? s["p" + i] : s), by: new Map(), at: new Map(), was: new Map() }; }); // was: what was gone. It can come back, with what was changed in it while nobody saw it: then the test does not know who it was

  // who changed what: compares what this side shows with what it showed before
  const mark = (a, who, check) => { const now = leaves(JSON.parse(norm(a.s))); for (const [p] of a.at) if (!now.has(p)) a.was.set(p, 1); for (const [p, v] of now) if (!a.at.has(p) && a.was.has(p)) a.by.delete(p); else if (a.at.get(p) !== v) { if (check && a.at.has(p) && a.by.has(p) && a.by.get(p) !== a.i) bad("mark: changed a value of somebody else", p + ": " + a.at.get(p) + " is " + v); a.by.set(p, who); } a.at = now; };
  const send = (a) => { flush(); const ops = JSON.stringify(a.out.splice(0)); if (ops !== "[]") for (const b of sides) if (b !== a) { const k = a.i + ">" + b.i; (pipes.get(k) || pipes.set(k, []).get(k)).push(ops); } };
  const deliver = () => { const full = [...pipes].filter(([, q]) => q.length); if (!full.length) return false; const [k, q] = pick(full); const to = sides[+k.split(">")[1]]; if (mode === "mark") mark(to, to.i); to.r.take(JSON.parse(q.splice(any ? int(q.length) : 0, 1)[0]), to.me); if (mode === "mark") mark(to, -1); say(k, "arrives", "\n     ", norm(to.s)); return true; };
  const right = (a, when) => { flush(); const x = norm(a.s), y = norm(build(a.r.root)); if (x !== y) bad("the store shows something else than the tree, " + when, "\n store " + x + "\n tree  " + y); };
  const model = [norm(sides[0].s)], steps = []; let at = 0;
  function leaves(v, path = [], out = new Map()) { if (v && typeof v === "object") { if (Array.isArray(v)) v.forEach((x, i) => leaves(x, [...path, x?.id !== undefined ? "#" + x.id : i], out)); else for (const k in v) leaves(v[k], [...path, k], out); } else out.set(path.join("/"), v); return out; };
  const doUndo = (a) => { const { h } = a, k = int(5), can = h.canUndo; undos++;
    if (mode === "one") { flush(); if (k < 3) { h.undo(); at = Math.max(0, at - 1); } else { h.redo(); at = Math.min(model.length - 1, at + 1); } 
      // Known: this step deleted something, all have forgotten that since, and then the same key or the whole list was written anew. Undo of that cannot say
      // any more that it was deleted before. So it does not come back with this step. In the library that takes 999 later deletions, here only 2
      const since = (op) => op[2].at(-1) === true && !op[3] && op[2].some((_, i) => a.r.place(op[2].slice(0, i + 1))?.o?.[0] > op[0]);
      if (process.env.FORGET && k < 3 && norm(a.s) !== model[at] && steps[at + 1]?.some(since)) { skips++; throw "known"; }
      if (norm(a.s) !== model[at]) bad("one: not the state of that step", "\n is  " + norm(a.s) + "\n not " + model[at]); return; }
    if (k < 3) { const was = norm(a.s); h.undo(); const then = norm(a.s); if (coin(0.4) && can) { h.redo(); if (then !== was && norm(a.s) !== was) bad("undo and redo is not where it was", "\n was  " + was + "\n then " + then + "\n is   " + norm(a.s)); if (coin()) h.undo(); } } else h.redo();
  };
  for (let k = 6 + int(20); k--; ) {
    const a = pick(sides); who = String(a.i);
    if (coin(0.65)) { const q0 = a.out.length; for (let q = 1 + int(3); q--; ) change(a.mine(), mode !== "mark"); flush(); say(a.i, "writes", JSON.stringify(a.out.slice(q0)), "\n     ", norm(a.s)); if (mode === "one") { const now = norm(a.s); if (now !== model[at]) { model.length = ++at; model.push(now); steps[at] = a.out.slice(q0); } } } else { const q0 = a.out.length; if (mode === "mark") mark(a, a.i); doUndo(a); if (mode === "mark") mark(a, a.i, 1); say(a.i, "undo/redo", a.h.currentIndex + " of " + a.h.length, JSON.stringify(a.out.slice(q0)), "\n     ", norm(a.s)); }
    if (coin(0.15)) right(a, "in between");
    if (coin(0.6)) send(a); for (let q = int(4); q--; ) deliver();
    // Who remembers only 2 deletions must not wait for long: otherwise a row comes from somebody who did not hear yet that it is gone
    if (process.env.FORGET) { for (const a of sides) send(a); while (deliver()); }
  }
  for (const a of sides) send(a); while (deliver());
  for (const a of sides) right(a, "in the end");
  const end = norm(sides[0].s); for (const a of sides) if (norm(a.s) !== end) bad("two sides end different", "\n 0 " + end + "\n " + a.i + " " + norm(a.s));
  if (mode === "own") for (const a of sides) { const was = norm(a.s), h = a.h, len = h.length, i = h.currentIndex; const b = JSON.parse(was); h.travelTo(0); const s = JSON.parse(norm(a.s)); if (h.canUndo) bad("own: canUndo after all is undone", ""); for (const k in begin) if (norm(s[k]) !== norm(k === "p" + a.i ? begin[k] : b[k])) bad("own: all undone, " + (k === "p" + a.i ? "my part is not the start" : "the part of somebody else changed"), "\n is  " + norm(s[k]) + "\n not " + norm(k === "p" + a.i ? begin[k] : b[k])); h.travelTo(i); if (norm(a.s) !== was) bad("own: all made again, but not as it was", "\n is  " + norm(a.s) + "\n not " + was); send(a); }
  while (deliver()); const last = norm(sides[0].s); for (const a of sides) if (norm(a.s) !== last) bad("two sides end different after travelTo()", "\n 0 " + last + "\n " + a.i + " " + norm(a.s));
};
const stop = performance.now() + seconds * 1000, from = +(process.env.SEED || process.env.FROM || 1), least = +(process.env.LEAST || 0); // so many programs in any case
for (let k = from; performance.now() < stop || programs < least; k++) { for (const mode of modes) { first = k + " " + mode; programs++; try { await run(mode); } catch (e) { if (typeof e !== "string") { try { bad("error: " + e.message, e.stack.split("\n").slice(0, 7).join("\n")); } catch {} } } } if (process.env.SEED) break; }
console.log(`${programs} programs, ${undos} times undo or redo${skips ? `, ${skips} left early: what was deleted and forgotten does not come back, if it was written anew since` : ""}, wrong:`, wrongs);

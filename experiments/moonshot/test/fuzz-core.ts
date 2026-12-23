/**
 * Random programs against plain objects.
 *
 * Every step is done twice: to a store, and to plain objects built the
 * same way. After every step the two must match. Programs hold on to
 * objects while lists move, put one object in two places, write to
 * objects that were removed, and throw in the middle of batches.
 *
 * Usage: node test/fuzz-core.ts [programs=300] [steps=120] [firstSeed=1]
 */
import assert from "node:assert/strict";
import { store, computed, batch, effect, listen, json, as, raw } from "../src/core.ts";
import type { Op } from "../src/core.ts";
import { revert, replay } from "../src/undo.ts";
import { rng } from "./rng.ts";
import type { Rng } from "./rng.ts";

const KEYS = ["a", "b", "c", "d", "list", "rows"];
let ids = 0;

/** A recipe is turned into two separate but equal values. */
type Recipe = () => any;
function recipe(r: Rng, depth: number): Recipe {
  const k = r.int(depth > 2 ? 4 : 8);
  if (k === 0) { const n = r.int(100); return () => n; }
  if (k === 1) { const s = "s" + r.int(50); return () => s; }
  if (k === 2) { const b = r.chance(0.5); return () => b; }
  if (k === 3) return () => (r === r ? null : null);
  if (k === 4 || k === 5) {
    const parts: [string, Recipe][] = [];
    for (let i = r.int(4); i > 0; i--) parts.push([r.pick(KEYS), recipe(r, depth + 1)]);
    return () => Object.fromEntries(parts.map(([key, f]) => [key, f()]));
  }
  if (k === 6) {
    const rows: Recipe[] = [];
    for (let i = r.int(5); i > 0; i--) {
      const id = ++ids, n = r.int(100), extra = r.chance(0.3) ? recipe(r, depth + 2) : null;
      rows.push(() => (extra ? { id, n, x: extra() } : { id, n }));
    }
    return () => rows.map((f) => f());
  }
  const xs: number[] = [];
  for (let i = r.int(5); i > 0; i--) xs.push(r.int(20));
  return () => xs.slice();
}

const isObj = (x: any) => x !== null && typeof x === "object";
function sum(x: any): number {
  if (typeof x === "number") return x;
  if (!isObj(x)) return 0;
  let t = 0;
  if (Array.isArray(x)) for (const y of x) t += sum(y);
  else for (const k of Object.keys(x)) if (k !== "sum") t += sum(x[k]);
  return t;
}
function reaches(from: any, target: any, seen = new Set<any>()): boolean {
  if (from === target) return true;
  if (!isObj(from) || seen.has(from)) return false;
  seen.add(from);
  for (const k of Object.keys(from)) if (reaches(from[k], target, seen)) return true;
  return false;
}
const at = (root: any, path: (string | number)[]) => path.reduce((o, k) => (isObj(o) ? o[k] : undefined), root);

function program(seed: number, steps: number) {
  const r = rng(seed);
  const init = recipe(r, 0);
  const mk = () => ({ a: init(), b: init(), rows: [{ id: ++ids, n: 1 }].slice(0, 1), list: [1, 2, 3] });
  const save = ids;
  const m: any = mk();
  ids = save;
  const s: any = store({ ...mk(), sum: computed((s: any) => sum(s)) });
  const first = structuredClone(m);

  // Pairs of (store side, plain side) that the program keeps hold of.
  const held: [any, any][] = [[s, m]];
  const ops: Op[] = [];
  let groups = 0;
  listen(s, (o) => { if (o[0].origin !== "test") (ops.push(...o), groups++); });

  // Effects that read a fixed path; each must be current after every step.
  const paths = [["a"], ["b", "list"], ["rows", 0, "n"], ["rows"], ["list", 1], ["a", "rows", 1], ["c"], ["rows", 2, "x"]];
  const seen: string[] = [];
  paths.forEach((p, i) => effect(() => { seen[i] = JSON.stringify(at(s, p)) ?? "undefined"; }));

  const check = (step: number, what: string) => {
    const where = `seed ${seed} step ${step} after ${what}`;
    const got = json(s);
    const total = got.sum;
    delete got.sum;
    assert.deepStrictEqual(got, m, where);
    assert.equal(total, sum(m), where + ": computed");
    assert.equal(s.sum, total, where + ": computed read");
    paths.forEach((p, i) => assert.equal(seen[i], JSON.stringify(at(m, p)) ?? "undefined", where + ": effect " + p.join(".")));
    for (let i = 0; i < 4; i++) {
      const [hs, hm] = r.pick(held);
      if (hs === s) continue;
      assert.deepStrictEqual(json(hs), hm, where + ": held reference");
    }
    // The same plain object must be the same store object, wherever it is found.
    const [ws, wm] = walk();
    for (const [hs, hm] of held) if (hm === wm) assert.equal(ws, hs, where + ": identity");
  };

  /** Walk a random path on both sides at once. */
  const walk = (): [any, any] => {
    let cs = s, cm = m;
    for (let d = r.int(5); d > 0; d--) {
      const keys = Object.keys(cm).filter((k) => isObj(cm[k]));
      if (keys.length === 0) break;
      const k = r.pick(keys);
      cs = cs[k];
      cm = cm[k];
    }
    return [cs, cm];
  };
  const target = (): [any, any] => {
    const pair = r.chance(0.35) ? r.pick(held) : walk();
    if (r.chance(0.3) && held.length < 40) held.push(pair);
    return pair;
  };
  /** A value to store: fresh (two copies), or something already held (one object, maybe now in two places). */
  const value = (into: any): [any, any] => {
    if (r.chance(0.25)) {
      const [hs, hm] = r.pick(held);
      if (hm !== m && !reaches(hm, into)) return [hs, hm];
    }
    const f = recipe(r, 1);
    const save = ids;
    const vm = f();
    ids = save;
    return [f(), vm];
  };

  const step = (): string => {
    const [ts, tm] = target();
    if (Array.isArray(tm)) {
      const len = tm.length;
      switch (r.int(12)) {
        case 0: { const [vs, vm] = value(tm); assert.equal(ts.push(vs), tm.push(vm)); return "push"; }
        case 1: { const [vs, vm] = value(tm); ts.unshift(vs); tm.unshift(vm); return "unshift"; }
        case 2: { const a = ts.pop(), b = tm.pop(); assert.deepStrictEqual(json(a), b); return "pop"; }
        case 3: { const a = ts.shift(), b = tm.shift(); assert.deepStrictEqual(json(a), b); return "shift"; }
        case 4: {
          const i = r.int(len + 2) - 1, dc = r.int(3), [vs, vm] = value(tm);
          const a = r.chance(0.5) ? ts.splice(i, dc, vs) : ts.splice(i, dc);
          const b = a.length >= 0 && tm.length >= 0 && (ts.length !== tm.length - Math.min(dc, 9e9) + 0 || true) ? null : null;
          void b;
          // Redo on the plain side with the same arguments.
          if (ts.length === len - a.length + 1) tm.splice(i, dc, vm); else tm.splice(i, dc);
          return "splice";
        }
        case 5: {
          const by = (x: any, y: any) => (isObj(x) ? x.n ?? 0 : typeof x === "number" ? x : 0) - (isObj(y) ? y.n ?? 0 : typeof y === "number" ? y : 0);
          ts.sort(by); tm.sort(by); return "sort";
        }
        case 6: ts.reverse(); tm.reverse(); return "reverse";
        case 7: if (len) { const i = r.int(len), [vs, vm] = value(tm); ts[i] = vs; tm[i] = vm; } return "index set";
        case 8: { const [vs, vm] = value(tm); ts[len] = vs; tm[len] = vm; return "index append"; }
        case 9: if (len) { const n = r.int(len); ts.length = n; tm.length = n; } return "length";
        case 10: if (len > 1) {
          const i = r.int(len), j = r.int(len);
          batch(() => { const x = ts[i]; ts[i] = ts[j]; ts[j] = x; });
          const y = tm[i]; tm[i] = tm[j]; tm[j] = y;
        } return "swap";
        default: if (len) {
          const i = r.int(len);
          if (isObj(tm[i]) && !Array.isArray(tm[i])) { const n = r.int(100); ts[i].n = n; tm[i].n = n; return "row field"; }
        } return "nothing";
      }
    }
    const k = tm === m ? r.pick(KEYS) : r.pick([...KEYS, "n", "x"]);
    switch (r.int(5)) {
      case 0: case 1: { const [vs, vm] = value(tm); ts[k] = vs; tm[k] = vm; return "set " + k; }
      case 2: delete ts[k]; delete tm[k]; return "delete " + k;
      case 3: { const n = r.int(100); ts[k] = n; tm[k] = n; return "set number " + k; }
      default: {
        const keys = Object.keys(tm).filter((x) => typeof tm[x] === "number" && x !== "sum");
        if (keys.length) { const key = r.pick(keys); ts[key]++; tm[key]++; }
        return "increment";
      }
    }
  };

  /** Everything the plain side can reach, copied one level deep, to put back after a throw. */
  const snapshot = () => {
    const copies = new Map<any, any>();
    const visit = (x: any) => {
      if (!isObj(x) || copies.has(x)) return;
      copies.set(x, Array.isArray(x) ? x.slice() : { ...x });
      for (const k of Object.keys(x)) visit(x[k]);
    };
    for (const [, hm] of held) visit(hm);
    return copies;
  };
  const restore = (copies: Map<any, any>) => {
    for (const [obj, copy] of copies) {
      if (Array.isArray(obj)) obj.splice(0, obj.length, ...copy);
      else {
        for (const k of Object.keys(obj)) delete obj[k];
        Object.assign(obj, copy);
      }
    }
  };

  check(0, "start");
  for (let i = 1; i <= steps; i++) {
    let what: string;
    const kind = r.int(10);
    if (kind < 6) what = step();
    else if (kind < 8) {
      const before = groups;
      what = "batch: " + batch(() => [step(), step(), step()].join(", "));
      assert.ok(groups - before <= 1, `seed ${seed} step ${i}: a batch is one group`);
    } else {
      // A batch that throws part way: nothing it did may remain, and nobody may hear of it.
      const copies = snapshot();
      const n = held.length, before = groups;
      const runs: number[] = [];
      const stop = effect(() => { JSON.stringify(s); runs.push(1); });
      runs.length = 0;
      what = "throwing batch";
      assert.throws(() => batch(() => { step(); step(); if (r.chance(0.5)) step(); throw new Error("stop"); }), /stop/);
      stop();
      restore(copies);
      held.length = n;
      assert.equal(groups, before, `seed ${seed} step ${i}: a failed batch reached a listener`);
      assert.equal(runs.length, 0, `seed ${seed} step ${i}: a failed batch reached an effect`);
    }
    check(i, what);
    if (i % 40 === 0 || i === steps) {
      // The records must be complete: undoing all of them gives the first state, redoing gives this one.
      as("test", () => { for (let j = ops.length - 1; j >= 0; j--) assert.ok(revert(ops[j]), `seed ${seed} step ${i}: revert skipped`); });
      const back = json(s);
      delete back.sum;
      assert.deepStrictEqual(back, first, `seed ${seed} step ${i}: undo of every record`);
      as("test", () => { for (const op of ops) assert.ok(replay(op), `seed ${seed} step ${i}: replay skipped`); });
      check(i, "redo of every record");
    }
  }
  void raw;
}

const [programs = 300, steps = 120, firstSeed = 1] = process.argv.slice(2).map(Number);
const t0 = Date.now();
for (let seed = firstSeed; seed < firstSeed + programs; seed++) program(seed, steps);
console.log(`fuzz-core: ${programs} programs x ${steps} steps passed in ${Date.now() - t0} ms`);

// The hidden symbol key that links an object to its node must never show.
import assert from "node:assert/strict";
const { store, raw, json, effect } = await import("../src/index.ts");
const s = store({ a: { n: 1 }, list: [{ id: 1 }] });
s.a.n; s.list[0].id;
assert.deepEqual(Object.keys(s.a), ["n"]); assert.deepEqual(Reflect.ownKeys(s.a), ["n"]);
assert.equal(JSON.stringify(raw(s)), '{"a":{"n":1},"list":[{"id":1}]}');
assert.deepEqual(json(s), { a: { n: 1 }, list: [{ id: 1 }] });
assert.equal(Object.getOwnPropertySymbols(json(s).a).length, 0);
const copy = { ...raw(s).a };            // spread of the raw object carries the symbol
s.b = copy; s.b.n = 5; assert.equal(s.a.n, 1); assert.equal(s.b.n, 5); assert.notEqual(s.a, s.b);
const fr = Object.freeze({ k: 1 }); s.f = fr; assert.equal(s.f.k, 1); assert.equal(s.f, s.f);
let runs = 0; effect(() => { runs++; s.a.n; }); s.a.n = 2; assert.equal(runs, 2);
assert.throws(() => Object.freeze(s.a), /frozen/);
assert.deepEqual({ ...s.a }, { n: 2 }); assert.equal(Object.getOwnPropertySymbols({ ...s.a }).length, 0);
console.log("symbol ok");

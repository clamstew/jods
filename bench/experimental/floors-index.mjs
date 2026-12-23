// Why is `proxy[i]` so much slower than `proxy.name`?  Probe the index path.
import { run, print, fresh } from "./harness.mjs";
const N = 256;
const env = { N };
const v = (body) => () => ({ f: fresh(["env"], body)(env), ops: N });
const arr = `const arr = Array.from({length:1024}, (_, i) => i);`;
const loopR = (expr, pre = "") =>
  `${pre} return () => { let s = 0; for (let i = 0; i < env.N; i++) s += ${expr}; return s; };`;
const tests = {
  "index path": {
    "plain arr[i]": v(`${arr} ${loopR("arr[(i * 7) & 1023]")}`),
    "proxy[i] number key, get trap": v(`${arr} const p = new Proxy(arr, { get(t, k) { return t[k]; } }); ${loopR("p[(i * 7) & 1023]")}`),
    "proxy[str] prebuilt index strings": v(`${arr} const strs = arr.map(String); const p = new Proxy(arr, { get(t, k) { return t[k]; } }); ${loopR("p[strs[(i * 7) & 1023]]")}`),
    "proxy['k'+i] named keys on object": v(`const o = {}; for (let i = 0; i < 1024; i++) o['k' + i] = i; const keys = Object.keys(o); const p = new Proxy(o, { get(t, k) { return t[k]; } }); ${loopR("p[keys[(i * 7) & 1023]]")}`),
    "proxy.at(i) via cached closure": v(`${arr} const at = (i) => arr[i]; const p = new Proxy(arr, { get(t, k) { return k === 'at' ? at : t[k]; } }); ${loopR("p.at((i * 7) & 1023)")}`),
    "proxy.length": v(`${arr} const p = new Proxy(arr, { get(t, k) { return t[k]; } }); ${loopR("p.length")}`),
    "trap only: String(i) + t[k] in JS": v(`${arr} const get = (t, k) => t[k]; ${loopR("get(arr, String((i * 7) & 1023))")}`),
  },
  "iterate 1024 numbers (per element)": {
    "plain for-of": () => ({ f: fresh(["env"], `${arr} return () => { let s = 0; for (const x of arr) s += x; return s; };`)(env), ops: 1024 }),
    "proxy for-of (generic traps)": () => ({ f: fresh(["env"], `${arr} const p = new Proxy(arr, { get(t, k) { return t[k]; } }); return () => { let s = 0; for (const x of p) s += x; return s; };`)(env), ops: 1024 }),
    "proxy for-of (instrumented iterator)": () => ({ f: fresh(["env"], `${arr}
        const it = function () { return arr[Symbol.iterator](); };
        const p = new Proxy(arr, { get(t, k) { return k === Symbol.iterator ? it : t[k]; } }); return () => { let s = 0; for (const x of p) s += x; return s; };`)(env), ops: 1024 }),
    "proxy.forEach (generic traps)": () => ({ f: fresh(["env"], `${arr} const p = new Proxy(arr, { get(t, k) { return t[k]; } }); return () => { let s = 0; p.forEach(x => { s += x; }); return s; };`)(env), ops: 1024 }),
    "proxy.forEach (instrumented, raw loop)": () => ({ f: fresh(["env"], `${arr}
        const fe = function (fn) { for (let i = 0; i < arr.length; i++) fn(arr[i], i, this); };
        const p = new Proxy(arr, { get(t, k) { return k === 'forEach' ? fe : t[k]; } }); return () => { let s = 0; p.forEach(x => { s += x; }); return s; };`)(env), ops: 1024 }),
    "proxy index loop p[i], i<p.length": () => ({ f: fresh(["env"], `${arr} const p = new Proxy(arr, { get(t, k) { return t[k]; } }); return () => { let s = 0; for (let i = 0; i < p.length; i++) s += p[i]; return s; };`)(env), ops: 1024 }),
  },
};
const out = run(tests, { rounds: 11, ms: 4 });
print(out);
console.log(JSON.stringify(out));

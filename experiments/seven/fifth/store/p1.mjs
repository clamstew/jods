import { store, onUpdate, flush, json, rng } from "./lib.mjs";
import { canon, makeOp, fresh, flags } from "./ops.mjs";
const SEEDS = +process.argv[2] || 2000, STEPS = 25, FROM = +process.argv[3] || 0;
const mode = process.argv[4] || "plain";
const opt = { plain: { roots: 1 }, two: { roots: 2 }, nest: { roots: 3, nest: 1 }, special: { roots: 2, special: 1, sym: 1, define: 0 }, define: { roots: 1, define: 1 }, frozen: { roots: 1, frozen: 1 } }[mode];
const ids = true;
let steps = 0, bad = 0; const t0 = Date.now();
console.warn = () => {}; 
const tr = (f, R) => { try { return [0, f(R)]; } catch (e) { return [1, (e.message.includes("circular")||e.message.includes("stack")?"":e.constructor.name) + (e.message.includes("circular")||e.message.includes("stack")?"cyc":e.message.slice(0,40))]; } };
for (let seed = FROM; seed < FROM + SEEDS && bad < 8; seed++) {
  const r = rng(seed), log = [];
  const M = [fresh(), fresh(1), fresh(2)].slice(0, opt.roots), S = [store(fresh()), store(fresh(1)), store(fresh(2))].slice(0, opt.roots);
  for (let i = 0; i < STEPS; i++) {
    const op = makeOp(r, opt); log.push(op.s); steps++;
    flags.thaw = true; const a = tr(op.f, M); flags.thaw = false; const b = tr(op.f, S);
    const ca = a[0] ? a[1] : canon([a[1]], { ids }), cb = b[0] ? b[1] : canon([b[1]], { ids });
    const x = canon(M, { ids }), y = canon(S, { ids });
    let why = ca !== cb ? "result" : x !== y ? "state" : "";
    if (!why && r() < 0.2) { flush(); }
    if (why) { bad++; console.log(`seed ${seed} step ${i} ${why} op: ${op.s}\n  plain: ${(why === "result" ? ca : x).slice(0, 600)}\n  store: ${(why === "result" ? cb : y).slice(0, 600)}`); break; }
    if (x.length > 3000) break;
  }
}
console.log(mode, "steps", steps, "bad", bad, Date.now() - t0, "ms");

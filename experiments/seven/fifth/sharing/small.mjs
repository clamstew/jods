// finds the smallest world that is bad with these options
import { run } from "./sim1.mjs";
const o = JSON.parse(process.argv[2]), n = +process.argv[3] || 300; let best;
for (const steps of (o.sizes || [12, 20, 30, 50])) { for (let seed = 1; seed <= n; seed++) { let res; try { res = run(seed, { ...o, steps }); } catch (e) { res = { problems: [e.stack], trace: [], log: [] }; } if (res.problems.length && (!best || res.log.length < best.res.log.length)) best = { seed, steps, res }; } if (best) break; }
if (best) console.log(best.seed, best.steps, "\n" + best.res.trace.join("\n"), "\n" + best.res.problems.slice(0, 3).join("\n")); else console.log("none");
process.exit();

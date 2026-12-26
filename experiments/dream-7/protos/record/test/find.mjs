// The writes to one cell, and the records of one user id.
import { session, kinds } from "./random.mjs"; import { World } from "./world.mjs";
const [kind, seed, id] = process.argv.slice(2); const { open } = World.prototype; let w; const recs = [];
World.prototype.open = function (d) { w = this; const t = open.call(this, d); t.log.readers.add(([r, to], mine) => recs.push([t.log.me.slice(0, 3), mine ? "writes" : "hears", r])); return t; };
const [o, e] = Object.values(kinds)[kind];
try { session(+seed, o, e); console.log("fine"); } catch (x) { console.log(x.message.slice(0, 300)); }
const names = new Set(); for (const [, , r] of recs) for (const x of r) if (x[1]?.id == id) names.add(x[0]);
for (const [me, what, r] of recs) for (const x of r) if ([...names].some((n) => JSON.stringify(x.slice(0, 2)).includes(n))) console.log(me, what, JSON.stringify(x).slice(0, 200));

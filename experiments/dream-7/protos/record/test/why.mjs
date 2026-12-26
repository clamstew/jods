// node test/why.mjs <kind> <seed>: one session, with every record that names a word
import { session, kinds } from "./random.mjs";
import { World } from "./world.mjs";
const [kind, seed, ...find] = process.argv.slice(2), { log } = console;
const all = []; const { open } = World.prototype; let world;
World.prototype.open = function (d) { world = this; const t = open.call(this, d); t.log.readers.add(([recs, to], mine) => all.push([mine ? "writes" : "hears", t.log.me.slice(0, 3), recs])); return t; };
const [options, extra] = Object.values(kinds)[kind];
try { session(+seed, options, extra); log("fine"); } catch (e) { log(e.message); }
for (const [what, me, recs] of all) for (const r of recs) { const s = JSON.stringify(r); if (find.some((f) => s.includes(f))) log(me, what, s.slice(0, 260)); }

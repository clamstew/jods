// A person packs, adds another pair of socks, and later sees: the first socks are not packed any more.
import { lastChanges, recording, replay } from "../../lib/dev";
import { state } from "../../lib/state";
import { add, addBag, pack, rename, trip } from "./trip";

const turn = () => new Promise((done) => setTimeout(done));
const text = recording(trip);
for (const name of ["Tent", "Socks", "Map"]) { add(name); await turn(); }
pack(trip.items[0]); await turn();
pack(trip.items[1]); await turn();
rename(trip.items[2], "Road map"); await turn();
add("socks"); await turn();
addBag(); await turn();
pack(trip.items[2]); await turn();

console.log("lastChanges():");
lastChanges();
console.log('\nlastChanges(20, "[1].packed"):');
lastChanges(20, "[1].packed");

// The same as a bug report: which turn broke it?
const report = text();
const again = () => state({ items: [] as typeof trip.items, bags: 1 });
const turns = replay(again(), report);
const packed = Array.from({ length: turns + 1 }, (_, n) => { const old = again(); replay(old, report, n); return old.items[1]?.packed; });
console.log(`\nThe report: ${report.length} letters, ${turns} turns. "packed" of the socks after each turn: ${packed.join(" ")}`);

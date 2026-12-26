// Finds sessions of one kind that go wrong: node test/differ.mjs <kind> <from> <count>
import { session, kinds } from "./random.mjs";
const [name, [options, extra]] = Object.entries(kinds)[+process.argv[2]], from = +process.argv[3];
for (let s = from; s < from + +process.argv[4]; s++) try { session(s, options, extra); } catch (e) { console.log(name, s, e.message.slice(0, 2500)); }

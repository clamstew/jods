// node full/size-pieces.cjs      the gzip bytes of each missing piece, in the packing app and in all three
const { app, code } = require("../size.cjs"), F = __dirname, P = __dirname + "/../../protos/objects", B = __dirname + "/../../protos/base-jods";
const names = ["COMPUTED", "SUBSCRIBE", "JSON", "FAST", "SMALL", "STEPS", "TRAVEL", "DIFF", "PERSIST", "SAFE", "BUILD", "HYDRATE", "KEYS"];
const def = (on) => Object.fromEntries(names.map((n) => [`__${n}__`, String(on.includes(n))]));
const three = (d, on) => ["packing", "orders", "timers"].map((a) => app(d, a, def(on), F)), sum = (a) => a.reduce((x, y) => x + y);
const s = (a) => `packing ${a[0]}   orders ${a[1]}   timers ${a[2]}   three ${sum(a)}`;
const none = three(F, []), all = three(F, names.slice(0, -1));
console.log("the prototype".padEnd(22), s(three(P, []))); console.log("my copy, all flags off".padEnd(22), s(none)); console.log("jods 5".padEnd(22), s(three(B, []))); console.log("my copy, all but KEYS".padEnd(22), s(all));
let on = [], was = none; for (const n of names) { on.push(n); const now = three(F, on); console.log(("+ " + n).padEnd(22), s(now), `  +${now[0] - was[0]} packing, +${sum(now) - sum(was)} three`); was = now; }

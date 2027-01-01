import { World, Disk, Server, Tab, clean, json, flush } from "./world.mjs";
import { join } from "node:path";
const begin = () => ({ title: "", tasks: [] });
// 1: the clock of a device jumps ahead (sleep, a wrong time from the network), the connection is renewed later
for (const [name, go] of Object.entries({
  "device: clock one hour ahead after it had connected, then a new connection": (w, d) => { d.skew = 36e5; },
  "server: its clock is set back by one hour": (w, d) => { d.back = -36e5; },
  "device: one hour ahead, one change, and then set right": (w, d) => { d.skew = 36e5; d.later = () => { d.skew = 0; }; },
})) for (const persist of [false, true]) {
  const w = new World(1), d = { skew: 0, back: 0 }, disk = new Disk(w), disk2 = new Disk(w);
  let server = new Server(w, join(w.dir, "f"), begin); server.skew = () => d.back;
  const a = new Tab(w, disk, begin, { name: "a", persist, server: () => server, skew: () => d.skew }), b = new Tab(w, disk2, begin, { name: "b", persist, server: () => server });
  w.run(10e3); a.do((s) => { s.tasks.push({ id: "1", t: 0 }); }); w.run(10e3);
  go(w, d); w.run(10e3);
  a.do((s) => { s.title = "while the clock is wrong"; }); w.run(10e3); d.later?.(); w.run(1e3);
  a.pipe.cut(); w.run(120e3);
  a.do((s) => { s.title = "later"; s.tasks.push({ id: "2" }); }); const own = clean(json(a.s)); w.run(5e3);
  const res = [clean(json(a.s)), clean(json(b.s)), clean(json(server.s))].map((x) => x.title + " " + x.tasks.length);
  w.run(30 * 60e3); a.do((s) => { s.title = "half an hour later"; }); w.run(5e3); const res2 = [a, b, server].map((x) => x.s.title); w.end();
  console.log(name, persist ? "(saved)" : "", "\n  ", res, res2, a.net.waiting, w.errors);
}
process.exit()

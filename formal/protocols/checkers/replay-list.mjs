// Model-to-code conformance for jods/sync on arrays (SyncList.tla): the
// real sync() with throttle: 0, driven through every transition of the
// model, comparing both lists (holes included) and the diffs in flight.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { HERE } from "./tlc.mjs";
import { conformance } from "./graph.mjs";

const DIST = process.env.JODS_DIST || path.resolve(HERE, "../../../dist");
const { store } = await import(pathToFileURL(path.join(DIST, "index.js")).href);
const { sync } = await import(pathToFileURL(path.join(DIST, "sync.js")).href);

function world(c) {
  const [A, B] = c.Peers;
  const sent = { [A]: [], [B]: [] };
  const peers = {};
  for (const name of c.Peers) {
    const socket = { onmessage: null, send: (payload) => sent[name].push(payload) };
    const s = store({ l: Array.from({ length: c.InitLen }, (_, i) => i + 1) });
    sync(socket, s, { throttle: 0 });
    peers[name] = { s, socket };
  }
  const other = (p) => (p === A ? B : A);
  return {
    step([kind, p, x]) {
      if (kind === "Push") peers[p].s.l.push(x);
      else if (kind === "RemoveAt") peers[p].s.l.splice(x - 1, 1);
      else if (kind === "Deliver") peers[other(p)].socket.onmessage({ data: sent[p].shift() });
      else throw new Error("unknown action " + kind);
    },
    view() {
      const list = {}, chan = {};
      for (const n of c.Peers) {
        const l = peers[n].s.l;
        list[n] = Array.from({ length: l.length }, (_, i) => (i in l ? l[i] : 0));
        chan[n] = sent[n].map((m) => {
          const d = {};
          for (const [i, ch] of Object.entries(JSON.parse(m).changes.l)) d[Number(i) + 1] = "__removed" in ch ? 0 : "__added" in ch ? ch.__added : ch.__new;
          return d;
        });
      }
      return { list, chan };
    },
  };
}
// TLC prints a function on 1..n as a tuple and any other as (k :> v @@ ...)
const diffOf = (d) => Array.isArray(d) ? Object.fromEntries(d.map((v, i) => [i + 1, v])) : Object.fromEntries([...d].map(([k, v]) => [JSON.parse(k), v]));
const modelView = (st) => ({ list: st.list, chan: Object.fromEntries(Object.entries(st.chan).map(([p, q]) => [p, q.map(diffOf)])) });

const base = { Peers: ["A", "B"], InitLen: 2, MaxEdits: 3, Isolated: false, CloseGaps: false, Shrink: true, ...JSON.parse(process.env.JODS_MODEL || "{}") };
// JODS_MODEL='{"CloseGaps":true}' checks a build that has the repair.
await conformance("replay-list", {
  module: "SyncList", makeWorld: world, modelView,
  configs: [["concurrent edits", base], ["one at a time", { ...base, Isolated: true, MaxEdits: 4 }], ["from empty", { ...base, InitLen: 0 }]],
  wrong: [["patch() keeps trailing holes", { ...base, Shrink: false }]],
});

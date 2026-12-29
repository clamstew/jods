// Rule C3 ("a change that the server refuses is answered with a newer change that has the old value"), played on the real
// jods/live. The server refuses an empty title. Its answer is put in by hand through a third wire ("judge"), with the
// number that the rule gives it: the time of the server.
import { store, sync } from "./jods.mjs";
import { as, act, settle, wire, pass } from "./net.mjs";
const run = async (label, play) => {
  const mk = (name, skew = 0) => ({ name, skew, store: store({ title: "Milk" }) }), S = mk("S"), A = mk("A"), B = mk("B"), J = { name: "judge" };
  const wa = wire(A, S), wb = wire(B, S), wj = wire(J, S), refused = [];
  const check = (path, value, incoming) => !incoming || value !== "" || (refused.push(path), false);
  sync(wa.ends[1], S.store, { source: true, check }); sync(wb.ends[1], S.store, { check }); sync(wj.ends[1], S.store); sync(wa.ends[0], A.store); sync(wb.ends[0], B.store);
  await settle([wa, wb]);
  const toServer = async (w) => { while (w.one()) { await settle([]); for (const path of refused.splice(0)) { wj.ends[0].send(JSON.stringify({ ops: [[Date.now(), "judge", path, S.store.title]] })); wj.deliver(); } } };
  await play({ S, A, B, wa, wb, toServer });
  await settle([wa, wb]);
  console.log(label + "\n   S " + JSON.stringify(S.store) + "  A " + JSON.stringify(A.store) + "  B " + JSON.stringify(B.store) + "\n");
};
await run("1. A (clock 2 s behind) empties the title, then types 'Eggs' before the answer is there: 'Eggs' is gone", async ({ A, wa, toServer }) => {
  A.skew = -2000;
  await act(A, () => (A.store.title = ""));      // sent
  pass(150); await act(A, () => (A.store.title = "Eggs")); // sent 150 ms later, both still on the way
  await toServer(wa);                             // the server refuses "", answers with "Milk" and its own time, then sees "Eggs" with an older number
});
await run("2. B writes 'Bread' (allowed). A empties the title a moment later. B's message arrives after the server's answer to A: 'Bread' is gone", async ({ A, B, wa, wb, toServer }) => {
  await act(B, () => (B.store.title = "Bread")); // on the way, slow
  pass(50); await act(A, () => (A.store.title = ""));
  pass(50); await toServer(wa);                   // refused, answered with "Milk" at the server's time
  pass(50); await toServer(wb);                   // "Bread" arrives: its number is older than the answer
});

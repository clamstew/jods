// Rule C4 ("the server forgets deletions after 30 days, a side that was away gets everything anew, and its unsent changes
// are made again on top"), played by hand on the real jods/live. Forgetting = the server starts again from its file
// without the lines of old deletions. The phone has saved() in real life, here a link that is always open, so its
// changes get their numbers when they are made.
import { store, sync } from "./jods.mjs";
import { act, settle, wire, pass, DAY } from "./net.mjs";
const quiet = { send() {}, addEventListener() {}, removeEventListener() {} };
const str = (x) => JSON.stringify(x.store);
const run = async (phoneComesBackOnDay) => {
  const first = { tasks: [{ id: 8, title: "Call Pip" }] }, mk = (name) => ({ name, store: store(JSON.parse(JSON.stringify(first))) });
  let lines = [];
  const file = { send: (text) => { const m = JSON.parse(text); if (m.hi) lines = []; lines.push(text); }, addEventListener: (t, hear) => t === "message" && lines.forEach((data) => hear({ data })), removeEventListener() {} };
  let S = mk("server"); const L = mk("laptop"), P = mk("phone");
  let wl = wire(L, S), wp = wire(P, S);
  sync(file, S.store, { source: true }); sync(wl.ends[1], S.store); sync(wp.ends[1], S.store); sync(wl.ends[0], L.store); sync(wp.ends[0], P.store); sync(quiet, P.store);
  await settle([wl, wp]);
  await act(L, () => L.store.tasks.unshift({ id: 7, title: "Buy milk" })); await settle([wl, wp]); // a row with a change of its own
  wp.close();                                                                   // day -1: the phone is offline,
  let row; await act(P, () => (row = JSON.parse(JSON.stringify(P.store.tasks.splice(0, 1)[0])))); pass(1000);
  await act(P, () => P.store.tasks.unshift(row));                               // removes "Buy milk" and takes that back (undo)
  pass(DAY); await act(L, () => L.store.tasks.splice(0, 1)); await settle([wl]); // day 0: the laptop removes "Buy milk", later than the phone
  pass(phoneComesBackOnDay * DAY);
  if (phoneComesBackOnDay > 30) {
    // the server forgets: it starts again from its file, without deletions that are older than 30 days
    const old = Date.now() - 30 * DAY, kept = lines.flatMap((l) => JSON.parse(l).ops).filter((op) => 3 in op || op[0] > old);
    lines = [JSON.stringify({ ops: kept })]; wl.close();
    S = mk("server"); S.store.tasks = []; wl = wire(L, S); const wp2 = wire(P, S);
    sync(file, S.store); sync(wl.ends[1], S.store); sync(wp2.ends[1], S.store);
    // the laptop was never away for long: it keeps its copy and connects again. The phone was: but what it has not sent counts
    sync(wl.ends[0], L.store, { check: (path, value, incoming) => incoming }); // C1: the server has all of the laptop, so it sends nothing again
    sync(wp2.ends[0], P.store); await settle([wl, wp2]);
  } else { wp.open(); await settle([wl, wp]); }
  console.log(`phone is back on day ${phoneComesBackOnDay}:`.padEnd(28), "server", str(S), "\n".padEnd(29), "laptop", str(L), "\n".padEnd(29), "phone ", str(P));
};
await run(29);
await run(31);

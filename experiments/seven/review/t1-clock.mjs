// A phone whose clock is 3 days ahead. Shown: (1) the server refuses all it writes, and the phone does not know.
// (2) Two days later the same old change is accepted, and wins over what the others wrote in between.
import { store, sync } from "./jods.mjs";
import { as, act, pass, settle, wire, show, DAY } from "./net.mjs";
const errors = [];
const skewOpen = () => as(P, () => w1.open());
const mk = (name, skew = 0) => ({ name, skew, store: store({ title: "start" }) });
const S = mk("server"), P = mk("phone", 3 * DAY), L = mk("laptop");
const w1 = wire(P, S), w2 = wire(L, S), wires = [w1, w2];
as(S, () => { sync(w1.ends[1], S.store, { source: true, onError: (e) => errors.push(e.message) }); sync(w2.ends[1], S.store, { onError: (e) => errors.push(e.message) }); });
as(P, () => sync(w1.ends[0], P.store)); as(L, () => sync(w2.ends[0], L.store));
await settle(wires); show("start", S, P, L);
await act(P, () => (P.store.title = "from the phone")); await settle(wires);
show("phone writes (clock +3 days)", S, P, L); console.log("  server said:", errors.splice(0).join(" | ").slice(0, 90), " <- only the server's console knows");
pass(1 * DAY); await act(L, () => (L.store.title = "laptop, a day later")); await settle(wires); show("day 1: laptop writes", S, P, L);
P.skew = 0; // somebody sets the clock of the phone right. Its numbers stay
pass(1.5 * DAY); await act(L, () => (L.store.title = "laptop, day 2.5")); await settle(wires); show("day 2.5: laptop writes again", S, P, L);
w1.close(); skewOpen(); await settle(wires); // the phone connects again and sends what it has, as on every connect
show("day 2.5: phone connects again", S, P, L); console.log("  errors:", errors.length);
await act(P, () => (P.store.title = "phone, clock is right now")); await settle(wires); show("phone writes with a right clock", S, P, L);

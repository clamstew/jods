// Several history() at once: one for a store, and one for each store inside of it. First `node bundle.mjs`, then `node histories.mjs [seconds]`, SEED for one program, FROM for the first.
// The model: every turn that changes what is in a store is one step for its history, also when another history made it. undo() gives back the state before.
import { flush, history, store } from "./jods.mjs";
const seconds = +process.argv[2] || 20, only = +process.env.SEED, end = Date.now() + seconds * 1000;
/** The data with its keys in order: another order of the keys is no change */
const show = (v) => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
class Model {
  constructor(s) { Object.assign(this, { s, h: history(s), all: [show(s)], at: 0 }); }
  /** A turn is over */
  see() { const is = show(this.s); if (is !== this.all[this.at]) (this.all.length = this.at + 1), this.all.push(is), this.at++; }
  wrong() {
    const { h, all, at } = this, is = [show(this.s), h.canUndo, h.canRedo, h.currentIndex, h.length], want = [all[at], at > 0, at < all.length - 1, at, all.length - 1];
    return is.findIndex((x, i) => x !== want[i]) < 0 ? "" : `${show(is)}\n      not ${show(want)}`;
  }
}
let programs = 0, steps = 0, wrong = 0;
for (let seed = only || +process.env.FROM || 1; only ? seed === only : Date.now() < end; seed++) {
  let n = (seed * 7919) % 2147483647, id = 0;
  const pick = (most) => (n = (n * 48271) % 2147483647) % most, log = [];
  const row = () => ({ id: ++id, t: pick(3), tags: Array.from({ length: pick(3) }, () => pick(4)) });
  const cart = store({ items: [row(), row()], n: 0 }), user = store({ name: "a", more: { x: 1 } }), app = store({ page: 0, rows: [row()], cart, user });
  let runs = 0;
  if (pick(2)) app.on ||= 0; // one more key in some of them
  const models = [new Model(app), new Model(cart), new Model(user)];
  const lists = [() => app.rows, () => cart.items];
  const acts = {
    page: () => (app.page = pick(4)), n: () => cart.n++, name: () => (user.name = "abc"[pick(3)]), x: () => (user.more.x = pick(3)), more: () => (user.more = { x: pick(3), y: pick(2) }), gone: () => delete user.more.y,
    push: () => lists[pick(2)]().push(row()), front: () => lists[pick(2)]().unshift(row()), out: () => { const l = lists[pick(2)](); l.splice(pick(l.length + 1), 1 + pick(2)); }, turn: () => lists[pick(2)]().reverse(), sort: () => lists[pick(2)]().sort((a, b) => a.t - b.t),
    move: () => { const l = lists[pick(2)](); if (l.length) l.splice(pick(l.length), 0, ...l.splice(pick(l.length), 1)); }, swap: () => { const l = lists[pick(2)](); if (l.length > 1) [l[0], l[l.length - 1]] = [l[l.length - 1], l[0]]; },
    text: () => { const l = lists[pick(2)](), r = l[pick(l.length || 1)]; if (r) r.t = pick(5); }, tag: () => { const l = lists[pick(2)](), r = l[pick(l.length || 1)]; if (r) pick(2) ? r.tags.push(pick(4)) : r.tags.pop(); },
    filter: () => { const t = pick(3); pick(2) ? (app.rows = app.rows.filter((r) => r.t !== t)) : (cart.items = cart.items.filter((r) => r.t !== t)); }, fresh: () => (cart.items = JSON.parse(JSON.stringify(cart.items))), empty: () => (lists[pick(2)]().length = 0),
  }, names = Object.keys(acts);
  const bad = (what) => { wrong++; console.log(`WRONG seed ${seed} after ${log.length}: ${what}\n   ${log.slice(-6).join(" | ")}`); };
  programs++;
  for (let step = 0; step < 30; step++) {
    const way = pick(10), m = models[pick(3)], who = ["app", "cart", "user"][models.indexOf(m)];
    if (way < 3) { log.push(who + ".undo"); m.h.undo(); if (m.at) m.at--; }
    else if (way < 5) { log.push(who + ".redo"); m.h.redo(); if (m.at < m.all.length - 1) m.at++; }
    else if (way < 6) { const to = pick(m.all.length); log.push(`${who}.travelTo(${to})`); m.h.travelTo(to); m.at = to; }
    else for (let k = 1 + pick(3); k--; ) { const name = names[pick(names.length)]; log.push(name); acts[name](); }
    if (pick(2)) flush(); else await 0;
    models.forEach((x) => (x !== m || way > 5) && x.see());
    steps++;
    const w = models.map((x) => x.wrong()), at = w.findIndex(Boolean);
    if (at >= 0) { bad(["app", "cart", "user"][at] + ": " + w[at]); break; }
  }
  models.forEach((x) => x.h.destroy());
  if (wrong > 3) break;
}
console.log(`${programs} programs, ${steps} steps, ${wrong} wrong`);
process.exitCode = +!!wrong;

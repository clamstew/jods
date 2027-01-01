import { store, computed, json, onUpdate } from "./lib.mjs"; import { produce } from "immer";
const t = (name, fn) => { try { console.log(name, "=>", JSON.stringify(fn())); } catch (e) { console.log(name, "THREW", e.message.slice(0, 110)); } };
const mk = () => { const s = store({ rows: [{ id: 1, t: "a", tags: [{ n: 1 }] }], first: computed(() => s.rows[0]), open: computed(() => s.rows.filter((x) => x.id)) }); return s; };
t("before.first after a write (right: a)", () => { const s = mk(), before = json(s); s.rows[0].t = "b"; return [before.rows[0].t, before.first.t, before.open[0].t]; });
t("json(s.first), not through the root", () => { const s = mk(), before = json(s.first); s.rows[0].t = "b"; return before.t; });
t("json(s.open)", () => { const s = mk(), before = json(s.open); s.rows[0].t = "b"; return before[0].t; });
t("Immer with a copy, as the docs say, then read the store", () => { const s = mk(); const next = produce(json(s), (d) => { d.x = 1; }); return [next.x, s.rows[0].tags[0].n]; });
t("copy put into another store, written there", () => { const s = mk(), b = store({ x: null }); b.x = json(s).open; b.x[0].t = "b"; return s.rows[0].t; });

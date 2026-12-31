import { store, json, flush, onUpdate, computed } from "jods";
import { history } from "jods/history";
const order = s => s.cards.map(c => c.id + "@" + c.column).join(" ");
const jorder = s => json(s).cards.map(c => c.id + "@" + c.column).join(" ");
const mk = () => store({ cards: [1, 2, 3].map(i => ({ id: "c" + i, column: "a", tags: [] })) });
for (const useHistory of [0, 1]) for (const readJson of [0, 1]) for (const [from, to] of [[0, 2], [0, 0], [2, 0], [1, 1], [0, 1]]) {
  const s = mk(); const h = useHistory && history(s); let seen; onUpdate(s, () => (seen = order(s))); let all = 0; onUpdate(s, () => { all++; json(s); });
  if (readJson) json(s);
  flush();
  const [c] = s.cards.splice(from, 1); c.column = "b"; s.cards.splice(to, 0, c);
  flush();
  const ok = order(s) === jorder(s) && seen === order(s);
  console.log({ useHistory, readJson, from, to }, ok ? "ok" : ["WRONG raw", order(s), "json", jorder(s), "seen", seen]);
  if (h) { h.undo(); if (order(s) !== "c1@a c2@a c3@a" || jorder(s) !== order(s)) console.log("  undo WRONG", order(s), jorder(s)); h.redo(); if (!order(s).includes("@b") || jorder(s) !== order(s)) console.log("  redo WRONG", order(s), jorder(s)); }
}

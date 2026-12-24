// Two or more copies of one state, without a server. Each value carries [clock, client]; the newest wins.
// Rows are found by `id`, their order is a text key between the keys of the neighbours.
// Node: _t clock, _c client, _k kind (0 gone, 1 value, 2 object, 3 list of rows), _v value or order key, _m children.
import { byId, diff } from "../rec-diff/diff.js";
const node = () => ({ _t: 0, _c: "", _k: 0, _v: undefined, _m: new Map(), _s: undefined });
const D = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz", num = (s, i) => D.indexOf(s[i] ?? "0");
/** A key between two others. The random end keeps two people who insert at one place apart. */
const between = (a, b, random) => {
  if (!(b > a)) b = undefined;
  for (let i = 0, k = ""; ; i++) {
    const x = num(a, i), y = b === undefined ? 62 : num(b, i);
    if (y - x > 1) return k + D[b === undefined ? x + 1 : (x + y) >> 1] + D[(random() * 62) | 0] + D[1 + ((random() * 61) | 0)];
    k += D[x]; if (y > x) b = undefined;
  }
};
const order = ([i, a], [j, b]) => (a._v < b._v ? -1 : a._v > b._v ? 1 : String(i) < String(j) ? -1 : 1);
/** Plain state of a node. Parts that did not change stay the same object. */
const view = (n) => n._k === 1 ? n._v : (n._s ??= n._k === 3 ? [...n._m].filter(([, k]) => k._k).sort(order).map(([, k]) => view(k)) : Object.fromEntries([...n._m].filter(([, k]) => k._k).map(([i, k]) => [i, view(k)])));
export const replica = (client, send, change = () => {}, random = Math.random) => {
  const root = node(), seen = {}; let clock = 0, state = {}, out;
  root._k = 2;
  const find = (p) => { let n = root; n._s = undefined; for (const k of p) { let c = n._m.get(k); if (!c) n._m.set(k, (c = node())); (n = c)._s = undefined; } return n; };
  const set = (p, k, v) => { const n = find(p); n._t = clock; n._c = client; n._k = k; n._v = v; out.push([p, clock, client, k, v]); return n; };
  const put = (p, v, at) => {
    const rows = v && byId(v), kind = v === undefined ? 0 : rows ? 3 : v && typeof v === "object" && !Array.isArray(v) ? 2 : 1, n = set(p, kind, kind === 1 ? v : at);
    if (!kind) return; // The children stay: someone may bring the row back by moving it later.
    const now = rows || new Map(kind === 2 ? Object.entries(v) : []); let last = "";
    for (const [k, c] of n._m) if (c._k && !now.has(k)) put([...p, k]);
    for (const [k, c] of now) if (c !== undefined) put([...p, k], c, rows && (last = between(last, undefined, random)));
  };
  /** An order key after row `a`. */
  const after = (list, a) => {
    const from = a === undefined ? undefined : [a, list._m.get(a)]; let to;
    for (const e of list._m) if (e[1]._k && e[1]._v !== undefined && (!from || order(from, e) < 0) && e[0] !== a && (!to || order(e, to) < 0)) to = e;
    return between(from?.[1]._v ?? "", to?.[1]._v, random);
  };
  const post = (m) => send(JSON.stringify({ c: client, ...m })), hello = () => post({ h: seen });
  const all = (n, p, have, list) => { if (n._t > (have[n._c] ?? 0)) list.push([p, n._t, n._c, n._k, n._v]); for (const [k, c] of n._m) all(c, [...p, k], have, list); return list; };
  return {
    get state() { return state; },
    /** The app changed its state to `next`, a snapshot. */
    save(next) {
      const recs = diff(state, next); if (!recs.length) return;
      out = []; const from = { ...seen }; clock++;
      for (const { p, v, o, a, l } of recs) {
        if (!l) put(p, v);
        else { const list = find(p.slice(0, -1)); if (v === undefined && o !== undefined) put(p); else { const at = after(list, a); if (v === undefined) set(p, 2, at); else put(p, v, at); } }
      }
      seen[client] = clock; state = view(root); post({ from, to: { [client]: clock }, e: out });
    },
    receive(text) {
      const { c, h, e, from, to } = JSON.parse(text); if (c === client) return;
      if (h) {
        const more = Object.keys(seen).some((k) => seen[k] > (h[k] ?? 0));
        if (more) post({ from: h, to: seen, e: all(root, [], h, []) });
        if (Object.keys(h).some((k) => h[k] > (seen[k] ?? 0))) hello();
        return;
      }
      // Something from before is missing: half a row could show. Ask, and drop this one.
      if (Object.keys(from).some((k) => (seen[k] ?? 0) < from[k])) return hello();
      for (const [p, t, c, k, v] of e) { clock = Math.max(clock, t); const n = find(p); if (t > n._t || (t === n._t && c > n._c)) Object.assign(n, { _t: t, _c: c, _k: k, _v: v }); }
      for (const k in to) seen[k] = Math.max(seen[k] ?? 0, to[k]);
      const old = state; state = view(root); const d = diff(old, state); if (d.length) change(state, d);
    },
    /** Call when joining, and now and then: finds messages that were lost. */
    hello,
  };
};

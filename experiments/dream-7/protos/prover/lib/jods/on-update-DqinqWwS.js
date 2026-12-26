import { bare as k, storeOf as W, G as o, copiesOf as z, followed as B, isPlain as N, raw as E } from "./engine.js";
const q = Symbol.for("jods.cv");
let x, O, d;
const C = (t) => t.old || !t.in ? !1 : (t.r !== o.round && (t.r = o.round, t.ok = !1, t.ok = t.in.every(C)), t.ok);
function H(t) {
  let n = t;
  const f = k(n), s = W(n), e = s && o.cur, i = !o.cur && f && f !== n, c = i && U.get(f);
  if (c && c[0] === o.gen) return c[1];
  f === n && typeof n?.getState == "function" && (n = n.getState()), x = z();
  const a = o.gen, h = O, y = d;
  let b;
  e && (n.getState(), o.cur = null), d = e && B(e, s) === s ? e : 0, O = !o.cur && f !== n;
  try {
    b = V(n, /* @__PURE__ */ new Map(), n);
  } finally {
    O = h, d = y, e && (o.cur = e);
  }
  return i && U.set(f, [a, b]), b;
}
const U = /* @__PURE__ */ new WeakMap();
function V(t, n, f, s) {
  if (typeof t != "object" || !t || s && !N(k(t))) return t;
  if (t instanceof Date) return t.toJSON();
  const e = k(t);
  if (n.has(e)) return n.get(e);
  const i = x.get(e);
  if (O && !s && i && C(i)) return n.set(e, i.c), i.c;
  const c = i?.c, a = Array.isArray(t), h = a ? t : Object.keys(o.cur ? t : e), y = a ? [] : {}, b = h.length;
  n.set(e, y);
  let l = O && !s && N(e) && [], G, A = s && e === t, D = c && b === (a ? c : G = Object.keys(c)).length;
  for (let g = 0; g < b; g++) {
    const p = a ? g : h[g], M = !a && (l || d) && Object.getOwnPropertyDescriptor(e, p), S = M.value;
    let u, r;
    if (o.cur || S == null || typeof S == "function" || typeof S == "object") {
      const P = M && (M.get || S?.[q]), J = P && d && !o.cur;
      J && (o.cur = d), r = u = t[p];
      let m = s;
      const j = !P && l && i?.in && typeof u == "object" && u && i.in[l.length];
      if (j && j.o === k(u) && C(j))
        r = j.c, l.push(j);
      else if (e[p] !== r && e[p]?.[q] && (m = 1), typeof r == "function" && r[q] && (m = 1, r = r.call("set" in r ? t : f)), r = V(o.cur ? r : E(r), n, f, m), J && (o.cur = null), l) {
        if (m || typeof u == "function" || P) l = !1;
        else if (typeof u == "object" && u) {
          const w = x.get(k(u));
          w && w.c === r ? (w.up = 1, l.push(w)) : l = !1;
        }
      }
    } else r = u = e[p];
    y[p] = r, A && !Object.is(r, u) && (A = !1), D && !(Object.is(c[p], r) && (a ? g in c : G[g] === p)) && (D = !1);
  }
  return A ? (n.set(e, t), t) : D ? (n.set(e, c), l && (i.in = l, i.old = 0), c) : (i && (i.old = 1, i.up && o.round++), x.set(e, { o: e, c: y, in: l }), y);
}
function I(t, n) {
  const f = t;
  if (typeof f.subscribe == "function") return f.subscribe(n);
  try {
    n();
  } catch (s) {
    console.error(s);
  }
  return () => {
  };
}
export {
  H as j,
  I as o
};
//# sourceMappingURL=on-update-DqinqWwS.js.map

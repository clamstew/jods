import { a as Z } from "./arrange-Cs2s1WzZ.js";
const ee = Symbol.for("jods.render"), y = "j" + Math.random().toString(36).slice(2, 8), I = /* @__PURE__ */ new RegExp(y + "(\\d+)_", "g"), z = /* @__PURE__ */ new WeakMap(), S = /* @__PURE__ */ new WeakMap(), K = /* @__PURE__ */ new WeakMap(), L = /* @__PURE__ */ new WeakMap(), k = /* @__PURE__ */ new Map();
class $ {
  constructor(t, s) {
    this.strings = t, this.values = s;
  }
  [ee](t) {
    Q(t, this);
  }
}
function ce(e, ...t) {
  return new $(e, t);
}
const te = (e, t) => {
  const s = document.createElement("template"), n = [], a = e.reduce((i, o, m) => i + y + (m - 1) + "_" + o), c = [t ? "svg" : ""];
  let f, r = 0, l = 0;
  const p = a.replace(
    new RegExp(`<!--[^]*?-->|<[!?][^>]*>|<(/?[a-z][^\\s/>]*)((?:"[^"]*"|'[^']*'|[^"'>])*)>|${y}(\\d+)_`, "gi"),
    (i, o, m, g, w) => {
      if (w < l || !(o || g)) return i.replace(I, "");
      if (g) return n.push({ i: +g, t: 0, el: g }), `<!--${y}${g}-->`;
      const h = o.toLowerCase(), N = h[0] === "/";
      if (/^\/?(svg|math|foreignobject)$/.test(h) && !m.endsWith("/") && (N ? h === "/" + c[0] && c.shift() : c.unshift(h)), N) return i;
      (h === "textarea" || /^(title|style|script)$/.test(h) && !/^[sm]/.test(c[0])) && (l = a.toLowerCase().indexOf("</" + h, w));
      const A = r++;
      return m.includes(y) ? (m = m.replace(/([^\s=]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]*))?/g, (X, x, T = "") => {
        if (x.includes(y)) throw new TypeError("html: a value cannot be an attribute name");
        if (!T.includes(y)) return X;
        const _ = /^["']/.test(T) ? "" : /\/?$/.exec(T)[0], M = T.replace(/^["']|["']$|\/$/g, "").split(I), W = M.filter((re, Y) => Y % 2).map(Number), v = M.join("") === "" + W[0];
        if (/^key$/i.test(x) && W.length < 2 && !A) return f = W[0], _;
        const D = /^key$/i.test(x) && v ? 5 : ".?@".indexOf(x[0]) + 2;
        return n.push({ i: W[0], t: D, el: "e" + A, n: D > 1 ? x.slice(1) : x, b: !v && M }), _;
      }), `<${o} ${y}=e${A}${m}>`) : i;
    }
  );
  s.innerHTML = t ? `<svg>${p}</svg>` : p;
  const u = t ? s.content.firstChild : s.content, b = document.createTreeWalker(u, 129), d = {};
  for (let i, o = b.nextNode(); i = o; ) {
    o = b.nextNode();
    const m = i.nodeType === 1 ? i.getAttribute(y) : i.data.startsWith(y) && i.data.slice(y.length);
    m && (d[m] = i), i.nodeType === 1 ? i.removeAttribute(y) : m && i.replaceWith(d[m] = J(""));
  }
  for (const i of n)
    for (let o = d[i.el]; o && o !== u; o = o.parentNode) (i.at || (i.at = [])).unshift([].indexOf.call(o.parentNode.childNodes, o));
  if (n.some((i) => !i.t && i.at?.length === 1 && !i.at[0])) {
    u.prepend("");
    for (const i of n) i.at && i.at[0]++;
  }
  return { root: u, key: f, parts: n.filter((i) => i.at), up: /<\w+-/.test(p) };
}, H = (e, t) => {
  var s;
  let n = z.get(e);
  return n || z.set(e, n = []), n[s = +t] || (n[s] = te(e, t));
}, U = (e) => e.namespaceURI?.endsWith("svg") && e.localName !== "foreignObject", B = (e) => e instanceof $ ? e.values[H(e.strings, !1).key] ?? void 0 : void 0, V = (e, t) => e.parts.map((s) => s.at.reduce((n, a) => {
  for (n = n.firstChild; a--; ) n = n.nextSibling;
  return n;
}, t)), q = (e, t) => {
  !e.up || !document.adoptNode || (document.adoptNode(t), customElements.initialize?.(t), customElements.upgrade(t));
}, se = /^(input|textarea|select)$/;
class G {
  // at: the node of each part, or its Content
  constructor(t, s, n) {
    const a = this.t = H(t.strings, s), c = this.root = a.root.cloneNode(!0);
    this.s = t.strings, this.k = t.values[a.key] ?? void 0, this.v = [], !n && !c.firstChild && c.append("");
    const f = [];
    for (let r = c.firstChild; r; r = r.nextSibling) f.push(r);
    this.n = f.slice(), this.at = V(a, c), q(a, c), this.set(t.values, 1);
  }
  // One listener for all its events, which calls the function of the last drawing.
  handleEvent(t) {
    const s = t.currentTarget;
    ne(this.v[this.t.parts.find((n, a) => n.t === 4 && this.at[a] === s && n.n === t.type).i], s, t);
  }
  set(t, s) {
    const n = this.v, { parts: a } = this.t, c = /* @__PURE__ */ new Set(), f = [];
    this.v = t, s || a.forEach(({ t: r, i: l }, p) => {
      if (r !== 5 || c.has(p) || Object.is(t[l], n[l])) return;
      const u = this.at[p], b = V(this.t, this.t.root.cloneNode(!0)), d = b[p];
      d.remove(), q(this.t, d), this.at.forEach((i, o) => u.contains(a[o].t ? i : i.end || i) && (this.at[o] = b[o], c.add(o))), this.n = this.n.map((i) => i === u ? d : i), f.push([u, d]);
    });
    for (let r = 0; r < 2; r++)
      for (let l = 0; l < a.length; l++) {
        const { t: p, b: u, i: b } = a[l], d = a[l].n, i = t[b], o = this.at[l], m = p === 1 && d === "value" && se.test(o.localName), g = s || c.has(l), w = g ? void 0 : n[b];
        if (!(p === 5 || r !== +(p === 2 || m))) {
          if (r && !m) {
            if (o[d] === i) continue;
            d === "value" ? F(o, i) : o[d] = i;
          } else if (u)
            (g || u.some((h, N) => N % 2 && t[+h] !== n[+h])) && o.setAttribute(d, u.map((h, N) => N % 2 ? E(t[+h]) : h).join(""));
          else if (p === 4) {
            const h = typeof i == "function";
            h !== (typeof w == "function") && o[h ? "addEventListener" : "removeEventListener"](d, this);
          } else if (g || i !== w) {
            const h = p > 2 ? !!i : i, N = /^aria-/i.test(d);
            p ? h == null || h === !1 && !N ? o.removeAttribute(d) : o.setAttribute(d, h === !0 && !N ? "" : h) : this.at[l] = oe(o, i), m && (g || o.value === "" + E(w)) ? (o.localName === "textarea" && (o.defaultValue = E(i)), o.value !== "" + E(i) && F(o, E(i))) : (d === "checked" || d === "selected") && p === 3 && (g || o[d] === !!w) && (o[d] = !!i);
          }
        }
      }
    for (const [r, l] of f) r.replaceWith(l);
  }
}
const J = (e) => document.createTextNode(e), E = (e) => e == null || e === !1 ? "" : e, ne = (e, t, s) => {
  const n = s.submitter;
  n !== void 0 && s.target == t && !["action", "method"].some((a) => t.hasAttribute(a) || n?.hasAttribute("form" + a)) && s.preventDefault(), e.call(t, s);
}, F = (e, t) => {
  const s = e.value, { selectionStart: n, selectionEnd: a, selectionDirection: c } = e;
  if (e.value = t, typeof s != "string" || n == null || n === s.length || e.getRootNode().activeElement !== e) return;
  const f = e.value, r = (l) => {
    if (f.startsWith(s.slice(0, l))) return l;
    if (f.endsWith(s.slice(l))) return f.length - s.length + l;
    let p = 0;
    for (let u = 0; u < l; u++) p += f.slice(p, p + 4).indexOf(s[u]) + 1 || 1;
    return p;
  };
  e.setSelectionRange?.(r(n), r(a), c);
}, P = (e, t) => (e == null || e === !0 || e === !1 || (Array.isArray(e) ? e.forEach((s) => P(s, t)) : e.nodeType === 11 ? (e.firstChild && K.set(e, [...e.childNodes]), t.push(...K.get(e) || [])) : t.push(e)), t), C = (e, t, s) => t instanceof $ ? e.s === t.strings && Object.is(e.k, s) : t.nodeType > 0 ? L.get(t) === e && t.parentNode : e.data != null, O = (e, t) => (e.s ? e.set(t.values) : !e.n && e.data !== String(t) && (e.data = t), e), R = (e) => e.s ? e.n[0] : e.n || e, j = (e, t, s) => {
  const { n, root: a } = e;
  if (!e.s)
    (!n || L.get(n) === e) && t(n || e);
  else if (s)
    for (const c of n) {
      for (const f of e.at) f.end === c && f.c.forEach((r) => j(r, t, s));
      (s === 1 || c.parentNode === s) && t(c);
    }
  else
    a.nodeType === 1 ? j(e, t, a) : t(a), e.root = 0;
}, ie = (e, t) => {
  if (e instanceof $) return new G(e, U(t.parentNode));
  if (!(e.nodeType > 0)) return J(e);
  const s = { n: e };
  return L.set(e, s), s;
}, oe = (e, t) => {
  let s = e.end || e;
  if (e === s) {
    if (t == null || typeof t != "object") return s.data = t === !0 ? "" : E(t), e;
    s.data = "", e = { end: s, c: [] };
  }
  let n = P(t, []), a = n.map(B), c = e.c, f = 0, r = c.length, l = n.length - r;
  const p = [], u = [], b = s.parentNode;
  for (; f < r && f < r + l && C(c[f], n[f], a[f]); ) p.push(O(c[f], n[f++]));
  for (; f < r && f < r + l && a[r + l - 1] != null && C(c[r - 1], n[r + l - 1], a[r + l - 1]); ) u.unshift(O(c[--r], n[r + l]));
  if (f === r && !l) return e;
  for (; u[0] && R(u[0]).parentNode !== b; r++) u.shift();
  u[0] && (s = R(u[0])), c = c.slice(f, r), n = n.slice(f, r + l), a = a.slice(f, r + l);
  const d = new Set(c), i = /* @__PURE__ */ new Map();
  for (const g of c) g.k != null && !i.has(g.k) && i.set(g.k, g);
  const o = n.map((g, w) => {
    const h = a[w] == null ? c[w] : i.get(a[w]);
    return d.has(h) && C(h, g, a[w]) && d.delete(h) && h;
  });
  d.forEach((g) => j(g, (w) => w.remove(), 1));
  const m = n.map((g, w) => o[w] ? O(o[w], g) : ie(g, s));
  return e.c = [...p, ...m, ...u], Z(b, c, m, s, R, j), e;
};
function Q(e, t) {
  if (!(t instanceof $)) throw new TypeError("html`...` result required");
  if (k.has(e)) return void k.set(e, t);
  k.set(e, 0);
  try {
    const s = S.get(e);
    if (s?.s === t.strings && Object.is(s.k, B(t)) && (s.n[0] ? s.n.every((n) => n.parentNode === e) : !e.firstChild)) s.set(t.values);
    else {
      S.delete(e);
      const n = new G(t, U(e), 1);
      (k.get(e) || t).strings === t.strings && (S.set(e, n), e.replaceChildren(...n.root.childNodes), n.root = 0);
    }
  } finally {
    const s = k.get(e);
    k.delete(e), s && Q(e, s);
  }
}
export {
  ce as html,
  Q as render
};
//# sourceMappingURL=html.js.map

import { a as Z } from "./arrange-Cs2s1WzZ.js";
const ee = Symbol.for("jods.render"), te = "http://www.w3.org/2000/svg", z = "j" + Math.random().toString(36).slice(2, 8), _ = "data-" + z, W = z + "#", F = "/" + W, x = new RegExp("^(/?)" + W + "(\\d+)$"), O = {}, D = /* @__PURE__ */ new WeakMap(), N = /* @__PURE__ */ new WeakMap(), I = /* @__PURE__ */ new WeakMap(), L = /* @__PURE__ */ new WeakMap(), w = /* @__PURE__ */ new Map();
function ne(e) {
  const n = [];
  let s, i = "", o = 0, h = "", t = 0, r = "", a = "", f = "", l = "", c = "", g = [], p = [""];
  const d = () => {
    if (!g.length)
      i += c;
    else if (/^key$/i.test(f) && g.length < 2 && t < 2)
      s = g[0];
    else {
      if (!f) throw new TypeError("html: a value cannot be an attribute name");
      a = " " + _ + '="' + t + '"';
      const u = "?.@".indexOf(f[0]) + 2;
      n.push({
        t: u,
        i: g[0],
        name: u > 1 ? f.slice(1) : f,
        el: t,
        holes: g,
        strs: p,
        whole: g.length < 2 && !p.join("")
      });
    }
    g = [], p = [""], f = c = "", o = 2;
  };
  return e.forEach((u, m) => {
    m && (o > 1 ? (o < 6 && (o = 5), g.push(m - 1), p.push("")) : !o && (!h || h[1] === "/") && (n.push({ t: 0, i: m - 1 }), i += "<!--" + W + (m - 1) + "--><!--" + F + (m - 1) + "-->"));
    for (let b = 0; b < u.length; b++) {
      const y = u[b], k = u.charAt(b + 1), C = y <= " ";
      o ? o === 6 ? (c += y, y === l ? d() : p[p.length - 1] += y) : y === ">" || y === "/" && k === ">" ? (o > 1 && d(), i += a + y, a = "", o = +(y === "/"), o ? r = "" : /^(textarea|title|style|script)$/i.test(r) && (h = "</" + r.toLowerCase() + ">")) : o < 2 ? (i += y, C && r[0] !== "/" ? (o = 2, c = y) : r += y) : (o === 3 && !C && y !== "=" && d(), c += y, C ? o > 4 ? d() : o < 3 && f && (o = 3) : o < 4 ? y === "=" ? o = 4 : f += y : o < 5 && /["']/.test(y) ? (l = y, o = 6) : (o = 5, p[p.length - 1] += y)) : (i += y, h ? i.slice(-h.length).toLowerCase() === h && (h = "") : y === "<" && (/[!?]/.test(k) ? h = u.startsWith("!--", b + 1) ? "-->" : ">" : /[a-z/]/i.test(k) && (o = 1, r = "", k !== "/" && t++)));
    }
  }), { markup: i, parts: n, k: s };
}
function $(e) {
  let n = D.get(e);
  return n || D.set(e, n = ne(e)), n;
}
function A(e) {
  const n = e;
  return n?.namespaceURI === te && n.localName !== "foreignObject";
}
const K = (e) => document.createTreeWalker(e, 129);
function B(e, n) {
  var s, i;
  const o = document.createElement("template");
  o.innerHTML = n ? "<svg>" + e.markup + "</svg>" : e.markup;
  const h = n ? o.content.firstChild : o.content, t = [], r = [], a = [], f = K(h);
  let l, c = 0;
  for (; l = f.nextNode(); c++)
    if (l.nodeType === 1) {
      const p = l.getAttribute(_);
      p != null && (t[+p] = c, l.removeAttribute(_));
    } else {
      const p = x.exec(l.data);
      p && (p[1] ? r[+p[2]] != null && (a[i = +p[2]] ?? (a[i] = c)) : r[s = +p[2]] ?? (r[s] = c));
    }
  const g = [];
  for (const p of e.parts)
    g.push((p.t ? t[p.el] : r[p.i]) ?? c, a[p.i] ?? c);
  return { root: h, at: g, n: c };
}
function G(e, n, s) {
  var i;
  const o = $(e.strings), h = o.tpl || (o.tpl = []), t = h[i = +n] || (h[i] = B(o, n)), r = t.root.cloneNode(!0), a = [], f = K(r);
  for (let m = 0; m < t.n; m++) a.push(f.nextNode());
  const l = t.at, c = [], g = Array.from(r.childNodes);
  let p;
  o.parts.forEach((m, b) => {
    const y = a[l[b * 2]], k = {
      t: m.t,
      i: m.i,
      c: m,
      prev: O,
      el: y,
      start: y,
      end: a[l[b * 2 + 1]],
      slots: [],
      handleEvent: U
    };
    c.push(k), !m.t && g.includes(y) && (p || (p = /* @__PURE__ */ new Map())).set(y, k);
  });
  const d = { strings: e.strings, nodes: g, parts: c, tops: p }, u = o.e ?? (o.e = /<\w+-/.test(o.markup));
  return u && (document.adoptNode && (document.adoptNode(r), customElements.initialize?.(r), customElements.upgrade(r)), S(d, e.values)), s(u ? n ? Array.from(r.childNodes) : [r] : g, d), u || S(d, e.values), d;
}
const E = (e) => e.nodeType > 0;
function H(e, n) {
  if (!(e == null || e === !0 || e === !1)) {
    if (Array.isArray(e)) return e.forEach((s) => H(s, n));
    if (E(e) && e.nodeType === 11) {
      let s = I.get(e);
      return e.firstChild && (s = Array.from(e.childNodes), I.set(e, s)), s?.forEach((i) => n.push(i));
    }
    n.push(e);
  }
}
function v(e) {
  return typeof e?.[ee] == "function";
}
function M(e) {
  return v(e) ? e.values[$(e.strings).k] : void 0;
}
function R(e, n) {
  for (const s of e)
    if (s.k === 2)
      for (const i of s.inst.nodes)
        n(i), R(s.inst.tops?.get(i)?.slots || [], n);
    else (!s.k || L.get(s.n) === s) && n(s.n);
}
function se(e, n) {
  const { start: s, end: i } = e, o = i && s.parentNode;
  if (!o) return;
  const h = [];
  H(n, h);
  const t = e.slots, r = A(o), a = /* @__PURE__ */ new Map(), f = new Set(t);
  for (const d of t) {
    const u = d.inst?.key;
    a.has(u) || a.set(u, d);
  }
  const l = h.map((d, u) => {
    const m = M(d), b = m == null ? t[u] : a.get(m);
    if (f.has(b) && (b.k === 2 ? v(d) && b.inst.strings === d.strings && (m != null || b.inst.key == null) : b.k ? b.n === d : !(E(d) || v(d))))
      return f.delete(b), b;
  });
  R(f, (d) => d.remove());
  const c = h.map((d, u) => {
    let m = l[u];
    if (v(d))
      if (m)
        S(m.inst, d.values);
      else {
        const b = G(d, r, (y) => i.before(...y));
        b.key = M(d), m = { k: 2, inst: b };
      }
    else if (E(d))
      L.set(d, m || (m = { k: 1, n: d }));
    else {
      const b = String(d);
      m || (m = { k: 0, n: document.createTextNode(b) }), m.n.data !== b && (m.n.data = b);
    }
    return m;
  }), g = /* @__PURE__ */ new Set(), p = [];
  R(c, (d) => g.add(d));
  for (let d = s.nextSibling, u; d && d !== i; d = u)
    u = d.nextSibling, g.has(d) || d.remove(), p.push(d);
  Z(o, p, [...g], i), e.slots = c;
}
function U(e) {
  const n = e.submitter;
  n !== void 0 && e.target == this.el && !["action", "method"].some((s) => this.el.hasAttribute(s) || n?.hasAttribute("form" + s)) && e.preventDefault(), this.handler.call(this.el, e);
}
function ie(e) {
  return e == null || e === !1 ? "" : String(e);
}
function oe(e, n) {
  const s = e.value, { selectionStart: i, selectionEnd: o, selectionDirection: h } = e;
  if (e.value = n, typeof s != "string" || i == null || i === s.length || e.getRootNode().activeElement !== e)
    return;
  const t = e.value, r = (a) => {
    if (t.startsWith(s.slice(0, a))) return a;
    if (t.endsWith(s.slice(a))) return t.length - s.length + a;
    let f = 0;
    for (let l = 0; l < a; l++) f += t.slice(f, f + 4).indexOf(s[l]) + 1 || 1;
    return f;
  };
  e.setSelectionRange?.(r(i), r(o), h);
}
function S(e, n) {
  for (let s = 0; s < 2; s++)
    for (const i of e.parts) {
      const { t: o, c: h } = i, t = i.el;
      if (+(o === 3) !== s || o && !t) continue;
      const { name: r, strs: a } = h, f = i.prev;
      let l = n[i.i];
      if (s)
        t[r] !== l && (r === "value" ? oe(t, l) : t[r] = l);
      else if (o === 1 && !h.whole) {
        const c = h.holes.map((g) => n[g]);
        (f === O || c.some((g, p) => g !== f[p])) && (i.prev = c, t.setAttribute(r, a.reduce((g, p, d) => g + ie(c[d - 1]) + p)));
      } else if (f !== l)
        if (i.prev = l, !o) se(i, l);
        else if (o === 4) {
          const c = typeof l == "function" ? l : null;
          !c != !i.handler && t[c ? "addEventListener" : "removeEventListener"](r, i), i.handler = c;
        } else {
          o === 2 && (l = !!l);
          const c = /^aria-/i.test(r);
          l == null || l === !1 && !c ? t.removeAttribute(r) : t.setAttribute(r, l === !0 && !c ? "" : String(l));
        }
    }
}
var re = Object.defineProperty, le = (e, n, s) => n in e ? re(e, n, { enumerable: !0, configurable: !0, writable: !0, value: s }) : e[n] = s, ae = (e, n, s) => le(e, typeof n != "symbol" ? n + "" : n, s), P;
const J = Symbol.for("jods.render"), fe = Symbol.for("jods.hydrate");
class ce {
  constructor(n, s) {
    this.strings = n, this.values = s, ae(this, P, 1);
  }
  // hyd: this result can adopt SSR nodes
  [(P = fe, J)](n, s) {
    if (s)
      return he(n, this) ? !0 : (j(n, this), !1);
    j(n, this);
  }
}
const Q = (e) => typeof e?.[J] == "function", T = (e, n) => {
  for (; e && e !== n && (e.nodeType === 3 && !e.data.trim() || e.nodeType === 8 && !x.test(e.data)); )
    e = e.nextSibling;
  return e;
}, V = (e, n, s) => {
  if (s?.nodeType === 8 && s.data === n) return s;
  const i = document.createComment(n);
  return e.insertBefore(i, s), i;
};
function X(e, n, s, i, o) {
  var h, t;
  const r = $(e.strings), a = (h = r.tpl || (r.tpl = []))[t = +n] || (h[t] = B(r, n)), f = [], l = Y(a.root, s, i, o, f);
  if (l === !1) return null;
  let c = i || s.firstChild;
  const g = (
    // fm: first proto node is a start marker
    a.root.firstChild?.nodeType === 8 && x.exec(a.root.firstChild.data)
  );
  g && !g[1] && c?.previousSibling && (c = c.previousSibling);
  const p = [];
  for (let u = c; u && u !== (i || o ? l : o); u = u.nextSibling)
    p.push(u);
  const d = de(e, r, a, f, p);
  for (const u of d.parts)
    if (!u.t && !ue(u, e.values[u.i], n || A(u.start?.parentNode)))
      return null;
  return d;
}
function de(e, n, s, i, o) {
  const h = s.at, t = [];
  let r;
  return n.parts.forEach((a, f) => {
    const l = i[h[f * 2]], c = {
      t: a.t,
      i: a.i,
      c: a,
      prev: O,
      el: l,
      start: l,
      end: i[h[f * 2 + 1]],
      slots: [],
      handleEvent: U
    };
    t.push(c), !a.t && o.includes(l) && (r || (r = /* @__PURE__ */ new Map())).set(l, c);
  }), { strings: e.strings, nodes: o, parts: t, tops: r };
}
function Y(e, n, s, i, o) {
  const h = e.childNodes;
  let t = s || n.firstChild;
  for (let r = 0; r < h.length; r++) {
    const a = h[r];
    if (a.nodeType === 8) {
      const f = x.exec(a.data);
      if (f && !f[1]) {
        let c = r + 1;
        for (; c < h.length; ) {
          const u = h[c].nodeType === 8 && x.exec(h[c].data);
          if (u && u[1] && u[2] === f[2]) break;
          c++;
        }
        let g = null;
        for (let u = c + 1; u < h.length; u++) {
          const m = h[u];
          if (!(m.nodeType === 3 && !m.data.trim()) && !(m.nodeType === 8 && x.test(m.data))) {
            g = m;
            break;
          }
        }
        t = T(t, i);
        const p = t && t !== i || g ? t : i;
        if (g) {
          for (; t && t !== i && !q(t, g); ) {
            if (t.nodeType === 3 && g.nodeType === 3) {
              const u = t.data.indexOf(g.data);
              if (u > 0) {
                t.splitText(u), t = t.nextSibling;
                break;
              }
            }
            t = t.nextSibling;
          }
          if (!t || t === i || !q(t, g)) return !1;
        } else for (; t && t !== i; ) t = t.nextSibling;
        o.push(V(n, a.data, p));
        const d = V(n, F + f[2], g ? t : i);
        o.push(d), t = d.nextSibling, r = c;
        continue;
      }
      if (f?.[1]) continue;
      const l = a.data;
      for (; t && t !== i && (t.nodeType === 3 && !t.data.trim() || t.nodeType === 8 && t.data !== l && !x.test(t.data)); )
        t = t.nextSibling;
      if (!t || t === i || t.nodeType !== 8 || t.data !== l)
        return !1;
      o.push(t), t = t.nextSibling;
      continue;
    }
    if (!(a.nodeType === 3 && !a.data.trim())) {
      if (t = T(t, i), a.nodeType === 1) {
        if (!t || t === i || t.nodeType !== 1 || t.localName !== a.localName || (o.push(t), Y(a, t, t.firstChild, null, o) === !1)) return !1;
        t = t.nextSibling;
      } else if (a.nodeType === 3) {
        if (!t || t === i || t.nodeType !== 3) return !1;
        const f = a.data, l = t.data;
        if (l === f) t = t.nextSibling;
        else if (l.startsWith(f))
          t.splitText(f.length), t = t.nextSibling;
        else return !1;
      }
    }
  }
  return s || i ? t : (t = T(t, i), t && !1);
}
function q(e, n) {
  return n.nodeType === 1 ? e.nodeType === 1 && e.localName === n.localName : n.nodeType === 3 ? e.nodeType === 3 && e.data.startsWith(n.data) : n.nodeType === 8 && e.nodeType === 8 && e.data === n.data;
}
function ue(e, n, s) {
  const { start: i, end: o } = e, h = i?.parentNode;
  if (!h || !o) return !1;
  const t = [];
  H(n, t);
  let r = i.nextSibling;
  const a = [];
  for (const f of t)
    if (r = T(r, o), Q(f)) {
      const l = X(f, s, h, r, o);
      if (!l) return !1;
      l.key = M(f), a.push({ k: 2, inst: l });
      const c = l.nodes[l.nodes.length - 1];
      r = c ? c.nextSibling : r;
    } else if (E(f)) {
      const l = { k: 1, n: f };
      L.set(f, l), a.push(l), r === f && (r = r.nextSibling);
    } else {
      if (!r || r === o || r.nodeType !== 3) return !1;
      a.push({ k: 0, n: r }), r = r.nextSibling;
    }
  return r = T(r, o), r && r !== o ? !1 : (e.slots = a, !0);
}
function he(e, n) {
  if (!e.firstChild) return !1;
  const s = X(n, A(e), e, null, null);
  return s ? (N.set(e, s), S(s, n.values), !0) : !1;
}
function ge(e, ...n) {
  return new ce(e, n);
}
function j(e, n) {
  if (!Q(n))
    throw new TypeError("html`...` result required");
  if (w.has(e)) return void w.set(e, n);
  w.set(e, void 0);
  try {
    const s = N.get(e);
    s?.strings === n.strings && (s.nodes[0] ? s.nodes.every((i) => i.parentNode === e) : !e.firstChild) ? S(s, n.values) : G(n, A(e), (i, o) => {
      if ((w.get(e) || n).strings !== n.strings)
        return void N.delete(e);
      N.set(e, o), e.replaceChildren(...i);
    });
  } finally {
    const s = w.get(e);
    w.delete(e), s && j(e, s);
  }
}
export {
  ge as html,
  j as render
};
//# sourceMappingURL=html-hydrate.js.map

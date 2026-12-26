import { untracked as P, stop as k, storeOf as j, NODE as _, changed as l, watch as A, again as S, settle as E } from "./engine.js";
Object.getOwnPropertyDescriptor(
  globalThis.HTMLFormElement?.prototype || {},
  "elements"
)?.get;
const u = Object.hasOwn;
function m(o) {
  return o.replace(/[A-Z]/g, "-$&").toLowerCase();
}
function g(o) {
  const t = typeof o;
  return t == "string" || t == "number" || t == "boolean";
}
function w(o, t) {
  if (typeof o == "boolean") return t != null;
  if (t == null || typeof o == "number" && t.trim() == "") return o;
  if (typeof o == "number") {
    const e = Number(t);
    return e != e ? o : e;
  }
  return t;
}
function f(o) {
  if (!o || o === HTMLElement || u(o, "_a2k"))
    return;
  f(Object.getPrototypeOf(o));
  const t = o.props, e = o._a2k = {};
  if (!t) return;
  const n = o.prototype, r = u(o, "props");
  for (const s in t)
    g(t[s]) && (e[m(s)] = s), !(!r || u(n, s)) && Object.defineProperty(n, s, {
      get() {
        return (this._pv || t)[s];
      },
      set(i) {
        const c = this, a = c._pv || (c._pv = { ...t });
        Object.is(a[s], i) || (a[s] = i, (c._pa || (c._pa = {}))[s] = 1, this.update());
      }
    });
}
function O(o) {
  const t = o, e = o.constructor;
  f(e);
  const n = e.props;
  if (!n) return;
  const r = t._pv || (t._pv = { ...n });
  for (const s in n)
    t._pa?.[s] || !g(n[s]) || (r[s] = w(
      n[s],
      o.getAttribute(m(s)) ?? o.getAttribute(s)
    ));
  for (const s in n) {
    if (!u(o, s)) continue;
    const i = t[s];
    delete t[s], t[s] = i;
  }
}
const p = (o) => [o.store, o.stores].flat(), y = /* @__PURE__ */ new Map();
function C(o) {
  if (typeof o != "string") return o;
  let t = y.get(o);
  return t || (y.set(o, t = new CSSStyleSheet()), t.replaceSync?.(o)), t;
}
class v extends HTMLElement {
  // any: `el?: this` would refuse `render({ size }: UserCard)`
  static get observedAttributes() {
    const t = this;
    return f(t), Object.keys(t._a2k || {});
  }
  static set observedAttributes(t) {
    Object.defineProperty(this, "observedAttributes", {
      value: t,
      configurable: !0,
      writable: !0
    });
  }
  static define(t) {
    return typeof customElements < "u" && T(t, this), this;
  }
  get signal() {
    var t;
    return this._s ? ((t = this._s).ac || (t.ac = new AbortController())).signal : AbortSignal.abort();
  }
  attributeChangedCallback(t, e, n) {
    if (t) {
      const r = this.constructor;
      f(r);
      const s = r._a2k?.[t], i = r.props;
      if (s && i) {
        const c = this._pv || (this._pv = { ...i }), a = w(i[s], n ?? null);
        if (Object.is(c[s], a)) return;
        c[s] = a;
      }
    }
    this._s && this.update();
  }
  setAttribute(t, e) {
    super.setAttribute(t, e), this._s || (this._hd = 1);
  }
  disconnectedCallback() {
    const t = this._s;
    this._end();
    try {
      this.ondisconnect?.();
    } finally {
      t?.ac?.abort();
    }
  }
  _end() {
    const t = this._s;
    this._s = this._subs = null, t && (k(t), t.u.forEach((e) => e()));
  }
  get root() {
    return this._root || this;
  }
  connectedCallback() {
    if (this._s) return;
    O(this);
    let t = !this._root, e;
    if (t) {
      const s = this.constructor.shadow;
      this._root = s ? this.shadowRoot || this.attachShadow(s == 1 ? { mode: "open" } : s) : this;
      const i = this.constructor.styles;
      if (i && s)
        try {
          this._root.adoptedStyleSheets = [i].flat(9).map(C);
        } catch (c) {
          console.error(c);
        }
      e = this.root.firstElementChild, this.build?.(this.root);
    }
    const n = this._s = {
      a: 1,
      on: 1,
      l: [],
      u: [],
      f: () => {
        n.r = 1, this.update(), n.r = 0;
      }
    };
    n.deep = p(this).map(j), n.n = t;
    const r = (s) => this._paint(s);
    try {
      for (const s of p(this)) if (s && !s[_]) {
        const i = s.subscribe(() => this._subs ? this.update() : n.again = n.p);
        this._s === n ? n.u.push(i) : i();
      }
    } catch (s) {
      throw r(e), this._s === n && this._end(), s;
    }
    e && this.constructor.hydrate && !this._hd ? (r(e), this.onconnect?.(), this._s === n && (this._hd || n.o || l(n)) && (n.o = 0, r())) : (this.onconnect?.(), this._s === n && r(e));
  }
  update() {
    const t = this._subs;
    if (!t) return void (this._hd = 1);
    t.o || (t.o = !t.r), !t.t && (t.t = 1, queueMicrotask(() => {
      t.t && (t.t = 0, this._s === t && (t.o || t.c || l(t)) && this._paint());
    }));
  }
  _paint(t) {
    const e = this._s || { l: [] };
    if ((e.p = (e.p || 0) + 1) > 8)
      return void (e.p = 0);
    e.o = 0;
    const n = e.l, r = e.n, s = this._queued;
    e.b = 1, e.n = 0;
    try {
      A(e, () => {
        const i = this.render?.(this);
        e.l[0] || (S(n, e), p(this).forEach((h) => h?.[_] && h.getState()));
        const c = this.root, a = i?.[Symbol.for("jods.render")], d = [], b = (h) => {
          h == null || typeof h == "boolean" || (Array.isArray(h) ? h.forEach(b) : d.push(h.nodeType ? h : h + ""));
        };
        t && this.constructor.hydrate && !this._hd ? i?.[Symbol.for("jods.hydrate")] && a.call(i, c, 1) : typeof a == "function" ? a.call(i, c) : i !== void 0 && i !== !0 && (i === null || i === !1 || i.nodeType || Array.isArray(i)) && (b(i), c.replaceChildren(...d)), e.b = 0, this._s === e && (this._subs = e, this.onrender?.());
      });
    } catch (i) {
      console.error(i);
    }
    e.b = 0, r && e.own && E(e, e.own), e.own = 0, this._s === e && (this._subs = e), e.on && (e.again || l(e)) && (e.again = 0, e.n = 1, this.update()), !e.t && (s || !this._queued) && (e.p = 0);
  }
}
const L = v;
function T(o, t) {
  customElements.get(o) || customElements.define(o, t);
}
export {
  L as JodsElement,
  T as define
};
//# sourceMappingURL=element.js.map

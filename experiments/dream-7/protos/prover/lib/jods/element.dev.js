import { untracked as P, stop as R, storeOf as $, NODE as k, changed as m, watch as q, again as D, settle as N } from "./engine.js";
const v = /* @__PURE__ */ new Set();
function b(e, t) {
  t = "[jods/element] <" + e.localName + "> " + t, v.has(t) || console.warn(t), v.add(t);
}
function z(e, t) {
  customElements.get(e) || (typeof t != "function" || !t.prototype) && console.warn(
    '[jods/element] define("' + e + '", ...) needs a class, not a function that renders. Write: class MyApp extends JodsElement { render() { return html`...`; } } MyApp.define("' + e + '");'
  );
}
const L = (e) => !!e?.[Symbol.for("jods.render")], E = /* @__PURE__ */ new WeakSet();
function _(e, t, s) {
  if (Array.isArray(t)) return [t[0], t[t.length - 1]].forEach((a) => _(e, a, s));
  if (!L(t) || !t.strings) return;
  const n = E.has(t.strings);
  E.add(t.strings), t.values.forEach((a, o) => {
    /=\s*["']?$/.test(t.strings[o]) || (typeof a != "function" ? _(e, a, s) : !n && a[Symbol.for("jods.cv")] && // cv: computed
    s.textContent.includes(Function.prototype.toString.call(a)) && b(e, "shows the source code of a computed. Call it in the template: ${total()}, not ${total}."));
  });
}
function H(e, t) {
  const s = e._root;
  P(() => {
    try {
      Array.isArray(t) && t.flat(9).some(L) && s.textContent.includes("[object Object]") ? b(
        e,
        "render() returned a list of html templates, which shows as [object Object]. Return html`${list}` instead."
      ) : typeof t == "string" && /^\s*<[a-z]/i.test(t) && !s.childNodes.length && b(e, "render() returned a string of HTML, which the element does not show. Return html`...` from jods/html instead."), _(e, t, s);
    } catch {
    }
  });
}
const O = /* @__PURE__ */ new WeakSet(), y = (e, t) => !!e && Element.prototype.hasAttribute.call(e, t), A = Object.getOwnPropertyDescriptor(
  globalThis.HTMLFormElement?.prototype || {},
  "elements"
)?.get;
function W(e) {
  if (!A) return;
  const t = e._root;
  t.addEventListener("submit", (s) => {
    const n = s.target, a = s.submitter;
    if (O.has(s) || a === void 0 || (O.add(s), a?.type == "image" || // sends where it was clicked
    ["action", "method", "target"].some((c) => y(n, c) || y(a, "form" + c)) || // A field with a name can be sent, now or another time. So can a custom element.
    [a, ...A.call(n)].some((c) => y(c, "name") || c?.localName.includes("-"))))
      return;
    const o = globalThis.navigation;
    let i, r;
    const h = (c) => {
      c.target === n && (i = c.formData);
    }, f = () => {
      clearTimeout(r), t.removeEventListener("formdata", h), o?.removeEventListener("navigate", l), o?.removeEventListener("navigatesuccess", f), o?.removeEventListener("navigateerror", f);
    }, l = (c) => {
      r = setTimeout(() => {
        f(), !s.defaultPrevented && !c.defaultPrevented && !o.transition && i && ![...i].length && b(
          e,
          'has a form that loaded the page again, so state that is not saved is lost. If you did not want that, add @submit=${...} to the form, or type="button" to the button.'
        );
      });
    };
    t.addEventListener("formdata", h), o?.addEventListener("navigate", l, { once: !0 }), o?.addEventListener("navigatesuccess", f), o?.addEventListener("navigateerror", f), setTimeout(() => r || f(), 100);
  });
}
const p = Object.hasOwn;
function w(e) {
  return e.replace(/[A-Z]/g, "-$&").toLowerCase();
}
function j(e) {
  const t = typeof e;
  return t == "string" || t == "number" || t == "boolean";
}
function C(e, t) {
  if (typeof e == "boolean") return t != null;
  if (t == null || typeof e == "number" && t.trim() == "") return e;
  if (typeof e == "number") {
    const s = Number(t);
    return s != s ? e : s;
  }
  return t;
}
function M(e, t) {
  if (!e || typeof e != "object" || typeof e.subscribe == "function") return;
  if (!Array.isArray(e)) {
    const n = Object.getPrototypeOf(e);
    if (n !== Object.prototype && n !== null) return;
  }
  if (!t.has(e)) {
    t.add(e);
    for (const n of Object.keys(e)) M(e[n], t);
    Object.freeze(e);
  }
}
function u(e) {
  if (!e || e === HTMLElement || p(e, "_a2k"))
    return;
  u(Object.getPrototypeOf(e));
  const t = e.props, s = e._a2k = {};
  if (!t) return;
  const n = e.prototype, a = p(e, "props");
  for (const o in t)
    j(t[o]) && (s[w(o)] = o), !(!a || p(n, o)) && Object.defineProperty(n, o, {
      get() {
        return (this._pv || t)[o];
      },
      set(i) {
        const r = this, h = r._pv || (r._pv = { ...t });
        Object.is(h[o], i) || (h[o] = i, (r._pa || (r._pa = {}))[o] = 1, this.update());
      }
    });
  if (a) {
    const o = /* @__PURE__ */ new WeakSet();
    for (const i in t) {
      const r = t[i];
      if (!r || typeof r != "object" || typeof r.subscribe == "function") continue;
      const h = Object.getPrototypeOf(r);
      !Array.isArray(r) && h !== Object.prototype && h !== null || (Object.isFrozen(r) || console.warn(
        '[jods/element] static props "' + i + '" is a shared mutable default. Replace it immutably (this.' + i + " = ...) or use a store() for mutable collections."
      ), M(r, o));
    }
  }
}
function F(e) {
  const t = e, s = e.constructor;
  u(s);
  const n = s.props;
  if (!n) return;
  const a = t._pv || (t._pv = { ...n });
  for (const o in n)
    t._pa?.[o] || !j(n[o]) || (a[o] = C(
      n[o],
      e.getAttribute(w(o)) ?? e.getAttribute(o)
    ));
  for (const o in n) {
    if (!p(e, o)) continue;
    const i = t[o];
    delete t[o], t[o] = i;
  }
}
const g = (e) => [e.store, e.stores].flat(), S = /* @__PURE__ */ new Map();
function J(e) {
  if (typeof e != "string") return e;
  let t = S.get(e);
  return t || (S.set(e, t = new CSSStyleSheet()), t.replaceSync?.(e)), t;
}
class V extends HTMLElement {
  // any: `el?: this` would refuse `render({ size }: UserCard)`
  static get observedAttributes() {
    const t = this;
    return u(t), Object.keys(t._a2k || {});
  }
  static set observedAttributes(t) {
    Object.defineProperty(this, "observedAttributes", {
      value: t,
      configurable: !0,
      writable: !0
    });
  }
  static define(t) {
    if (typeof customElements < "u" && B(t, this), typeof customElements < "u") {
      const s = this;
      u(s);
      const n = s.shadow, a = s._a2k, o = s.props;
      typeof queueMicrotask == "function" && queueMicrotask(() => {
        try {
          const r = s.props, h = s._a2k || a, f = [];
          if (r) {
            const T = r !== o;
            for (const d in r)
              (T || j(r[d]) && (!h || h[w(d)] != d)) && f.push(d);
          }
          const l = s.shadow !== n;
          if (!f.length && !l) return;
          const c = (f.length ? "static props (" + f.join(", ") + ")" : "") + (f.length && l ? " and " : "") + (l ? "static shadow" : "");
          console.warn(
            "[jods/element] <" + t + "> ran define() before " + c + ' finished initializing. Call MyEl.define("' + t + '") after the class body, or place static { this.define("' + t + '"); } below static props and static shadow.'
          );
        } catch {
        }
      });
    }
    return this;
  }
  get signal() {
    var t;
    return this._s ? ((t = this._s).ac || (t.ac = new AbortController())).signal : (console.warn(
      "[jods/element] this.signal read while disconnected (or inside build()). Read it in onconnect() or an event handler so listeners survive reconnects."
    ), AbortSignal.abort());
  }
  attributeChangedCallback(t, s, n) {
    if (t) {
      const a = this.constructor;
      u(a);
      const o = a._a2k?.[t], i = a.props;
      if (o && i) {
        const r = this._pv || (this._pv = { ...i }), h = C(i[o], n ?? null);
        if (Object.is(r[o], h)) return;
        r[o] = h;
      }
    }
    this._s && this.update();
  }
  setAttribute(t, s) {
    super.setAttribute(t, s), this._s || (this._hd = 1);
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
    this._s = this._subs = null, t && (R(t), t.u.forEach((s) => s()));
  }
  get root() {
    return this._root || this;
  }
  connectedCallback() {
    if (this._s) return;
    F(this), this.shadowRoot && !this.constructor.shadow && console.warn(
      "[jods/element] render() is targeting Light DOM while the Declarative Shadow DOM root hides it. Add static shadow = true."
    );
    let t = !this._root, s;
    if (t) {
      const o = this.constructor.shadow;
      this._root = o ? this.shadowRoot || this.attachShadow(o == 1 ? { mode: "open" } : o) : this;
      const i = this.constructor.styles;
      if (i)
        if (o)
          try {
            this._root.adoptedStyleSheets = [i].flat(9).map(J);
          } catch (r) {
            console.error(r);
          }
        else console.warn(
          "[jods/element] static styles needs static shadow = true. Without a shadow root, use the page's CSS."
        );
      W(this), s = this.root.firstElementChild, this.build?.(this.root);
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
    n.deep = g(this).map($), n.n = t;
    const a = (o) => this._paint(o);
    try {
      for (const o of g(this)) if (o && !o[k]) {
        const i = o.subscribe(() => this._subs ? this.update() : n.again = n.p);
        this._s === n ? n.u.push(i) : i();
      }
    } catch (o) {
      throw a(s), this._s === n && this._end(), o;
    }
    s && this.constructor.hydrate && !this._hd ? (a(s), this.onconnect?.(), this._s === n && (this._hd || n.o || m(n)) && (n.o = 0, a())) : (this.onconnect?.(), this._s === n && a(s));
  }
  update() {
    const t = this._subs;
    if (!t) return void (this._hd = 1);
    t.o || (t.o = !t.r), !t.t && (t.t = 1, queueMicrotask(() => {
      t.t && (t.t = 0, this._s === t && (t.o || t.c || m(t)) && this._paint());
    }));
  }
  _paint(t) {
    const s = this._s || { l: [] };
    if ((s.p = (s.p || 0) + 1) > 8)
      return console.warn("[jods/element] render spin cap"), void (s.p = 0);
    s.o = 0;
    const n = s.l, a = s.n, o = this._queued;
    s.b = 1, s.n = 0;
    try {
      q(s, () => {
        const i = this.render?.(this);
        s.l[0] || (D(n, s), g(this).forEach((c) => c?.[k] && c.getState()));
        const r = this.root, h = i?.[Symbol.for("jods.render")], f = [], l = (c) => {
          c == null || typeof c == "boolean" || (Array.isArray(c) ? c.forEach(l) : f.push(c.nodeType ? c : c + ""));
        };
        t && this.constructor.hydrate && !this._hd ? i?.[Symbol.for("jods.hydrate")] && h.call(i, r, 1) === !1 && console.warn(`[jods/element] <${this.localName}> static hydrate: the HTML did not match the template, so it was replaced.`) : typeof h == "function" ? h.call(i, r) : i !== void 0 && i !== !0 && (i === null || i === !1 || i.nodeType || Array.isArray(i)) && (l(i), r.replaceChildren(...f)), s.b = 0, this._s === s && (this._subs = s, this.onrender?.()), H(this, i);
      });
    } catch (i) {
      console.error(i);
    }
    s.b = 0, a && s.own && N(s, s.own), s.own = 0, this._s === s && (this._subs = s), s.on && (s.again || m(s)) && (s.again = 0, s.n = 1, this.update()), !s.t && (o || !this._queued) && (s.p = 0);
  }
}
const Z = V;
function B(e, t) {
  z(e, t), customElements.get(e) || customElements.define(e, t);
}
export {
  Z as JodsElement,
  B as define
};
//# sourceMappingURL=element.dev.js.map

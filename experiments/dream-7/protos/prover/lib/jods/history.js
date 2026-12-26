import { G as p, deliver as z, NODE as L, isOpen as k, untracked as T, assign as W, bare as E, isComputed as D, later as G } from "./engine.js";
import { i as g, d as S } from "./walk-DnVhFm8c.js";
import "./debug-gdDTw-7m.js";
function H(e) {
  const t = {
    w: /* @__PURE__ */ new Set(),
    n: 0,
    t: 0,
    ...e,
    v: (s) => [t.u, t.r, t.i, t.c][s]()
  };
  return t;
}
function K(e, t) {
  e.t = ++p.gen;
  const s = [], n = [];
  for (const i of e.w)
    i.fn || (t?.has(i) ? i.b || (n.push(i), i.b = 1) : (s.push(i, i.at), i.at = 1e15));
  p.dirty.set(e, /* @__PURE__ */ new Map([[e, /* @__PURE__ */ new Set([void 0])]]));
  try {
    z(e);
  } finally {
    for (const i of n) i.b = 0;
    for (let i = 0; i < s.length; i += 2) s[i].at === 1e15 && (s[i].at = s[i + 1]);
  }
}
const j = { fn: !1 };
function M(e) {
  return typeof e == "number" ? Number.isFinite(e) ? e + 0 : null : (typeof e == "bigint" && JSON.stringify(e), e === null || typeof e == "string" || typeof e == "boolean" ? e : void 0);
}
function I(e, t, s) {
  t === "__proto__" ? Object.defineProperty(e, t, {
    value: s,
    configurable: !0,
    enumerable: !0,
    writable: !0
  }) : e[t] = s;
}
function N(e, t, s) {
  const n = {};
  for (let i = 0; i < s; i++) I(n, t[i], e[t[i]]);
  return n;
}
const v = /* @__PURE__ */ new WeakMap();
let d;
function A(e, t) {
  const s = v.get(e);
  for (const n in s) {
    const i = s[n];
    t[n] = i === !0 ? A(e[n], t[n]) : g(i) ? i : new Date(i);
  }
  return t;
}
function m(e, t, s = 0) {
  const n = !s || d;
  if (d = null, !g(e))
    return typeof e == "function" && (j.fn = !0), M(e);
  const i = Array.isArray(e), h = i || Object.getPrototypeOf(e);
  if (s > 200 || typeof e.toJSON == "function" || !(i || h === Object.prototype || h === null)) {
    const o = e instanceof Date;
    let l = t;
    if (h !== Date.prototype || +e !== n) {
      const a = JSON.stringify(e);
      l = a && m(JSON.parse(a), t);
    }
    return o && (d = +e), (e instanceof Map || e instanceof Set) && (d = e), l;
  }
  (!g(t) || Array.isArray(t) !== i) && (t = void 0);
  let r, f;
  const u = n && v.get(t);
  if (i) {
    t?.length !== e.length && (r = []);
    for (let o = 0; o < e.length; o++) {
      const l = t?.[o];
      d = u?.[o];
      const a = m(e[o], l, s + 1) ?? null;
      d !== null && ((f || (f = {}))[o] = d), !r && a !== l && (r = t.slice(0, o)), r && (r[o] = a);
    }
  } else {
    const o = t ? Object.keys(t) : [];
    let l = 0;
    t || (r = {});
    for (const a of Object.keys(e)) {
      const x = t && Object.hasOwn(t, a) ? t[a] : void 0, b = e[a];
      s && typeof b == "function" && (j.fn = !0);
      let w = M(b);
      g(b) && (d = u?.[a], w = m(b, x, s + 1), d !== null && ((f || (f = {}))[a] = d)), w !== void 0 && (!r && (o[l] !== a || w !== x) && (r = N(t, o, l)), r && I(r, a, w), l++);
    }
    l < o.length && (r || (r = N(t, o, l)));
  }
  return r || (r = t), f && v.set(r, f), d = f ? !0 : null, r;
}
var U = Object.defineProperty, q = (e, t, s) => t in e ? U(e, t, { enumerable: !0, configurable: !0, writable: !0, value: s }) : e[t] = s, c = (e, t, s) => q(e, typeof t != "symbol" ? t + "" : t, s);
const _ = (e, t) => {
  e.flush();
  const s = e.idx + t;
  e.ents[s] && e.travelTo(s);
}, J = (e, t, s = [], n = [], i = /* @__PURE__ */ new Set()) => {
  if (e = E(e), D(e)) n.push([s, e]);
  else if (e && typeof e == "object" && !i.has(e) && (t || !s.length)) {
    i.add(e);
    for (const h of Object.keys(e))
      J(Object.getOwnPropertyDescriptor(e, h).value, t, [...s, h], n, i);
  }
  return n;
};
let P, O = 0, y = null, F = !1, R = !1;
const B = (e) => {
  const t = e.composedPath()[0], s = "" + (t.value ?? t.textContent);
  if (e.type === "beforeinput") {
    y = s;
    return;
  }
  R = [P, e].every((f) => /^d/.test(f?.inputType)), P = e, O++;
  let n = 0, i = 0;
  const h = y === null || e.isComposing ? 0 : y.length, r = Math.min(h, s.length);
  for (; n < r && y[n] === s[n]; ) n++;
  for (; i < r - n && y[h - 1 - i] === s[s.length - 1 - i]; ) i++;
  F = h - n - i > 1, y = null;
}, C = (e, t, s) => e === t ? t === s : !g(e) || !g(t) || !g(s) || (!Array.isArray(t) || e.length === t.length) && Object.keys({ ...t, ...s }).every(
  (n) => C(e[n], t[n], s[n])
);
class Q {
  // was: the state before that event, or before the letters that were deleted
  constructor(t, s = {}) {
    c(this, "ents", []), c(this, "idx", -1), c(this, "maxEntries"), c(this, "throttleMs"), c(this, "active"), c(this, "debugEnabled"), c(this, "unsubscribe", null), c(this, "store"), c(this, "isTimeTraveling", !1), c(this, "throttleTimer", null), c(this, "throttlePending", !1), c(this, "lastProcessedState"), c(this, "open", !1), c(this, "places", /* @__PURE__ */ new WeakMap()), c(this, "moved", H({
      u: () => !!this.ents[this.idx - 1],
      r: () => !!this.ents[this.idx + 1],
      i: () => this.idx,
      c: () => this.count
    })), c(this, "bump", (i) => T(() => {
      const h = p.gen;
      K(this.moved, i), this.at === h && p.gen === h + 1 && this.at++;
    })), c(this, "at", -1), c(this, "count", 0), c(this, "typed", null), c(this, "last", 0), c(this, "was", null), this.hideInternals(), this.store = t, this.maxEntries = s.maxEntries || 50;
    const n = s.throttleMs;
    if (this.throttleMs = Number.isFinite(n) && n > 0 ? n : 0, this.active = s.active ?? !0, this.debugEnabled = !1, this.active) {
      for (const l of ["beforeinput", "input"])
        globalThis.addEventListener?.(l, B, !0);
      const i = t.getState();
      this.lastProcessedState = m(i), this.addEntry(i, null, this.lastProcessedState);
      const h = t[L].s.w, r = () => {
        const l = E(t);
        for (const a in t)
          Object.getOwnPropertyDescriptor(l, a)?.get || D(l[a]) || t[a];
        this.commit();
      }, f = () => {
        const l = t.getState();
        T(() => {
          if (this.isTimeTraveling) return;
          if (k(t)) return G(t);
          this.commit();
          try {
            this.bump(h);
          } finally {
            this.open = !1;
          }
          if (this.dropEmpty(), this.throttleMs <= 0) return;
          const a = m(l, this.lastProcessedState);
          if (a === this.lastProcessedState) return this.recall();
          this.lastProcessedState = a, this.scheduleCapture();
        });
      }, u = t.subscribe(r), o = t.subscribe(f);
      this.unsubscribe = () => (u(), o());
    }
    globalThis.__jods?.history(this, t);
  }
  // Keep these off Object.keys() and JSON.stringify(). The methods are bound, so
  // that `const { undo } = h` and `@click=${h.undo}` work. `this[key]` finds the
  // method of a subclass first.
  hideInternals() {
    for (const t of [
      ...Object.keys(this),
      // the fields above that start with a value
      "undo",
      "redo",
      "travelTo",
      "flush",
      "clear",
      "destroy",
      "getEntries",
      "getCurrentIndex"
    ]) {
      const s = this[t];
      Object.defineProperty(this, t, {
        value: typeof s == "function" ? s.bind(this) : s,
        writable: !0,
        enumerable: !1,
        configurable: !0
      });
    }
  }
  /** Records what was written since the last entry. Inside `batch()` the store is half way, so that waits. */
  commit() {
    !this.active || this.isTimeTraveling || !this.unsubscribe || this.throttleMs > 0 || k(this.store) || this.at === p.gen || (this.at = p.gen, T(() => {
      const t = m(this.store.getState(), this.lastProcessedState);
      if (t === this.lastProcessedState) return this.recall();
      this.lastProcessedState = t, this.open && this.idx >= 0 ? this.replaceOpen(t) : (this.captureCurrentState(t), this.open = !0), this.moved.t = p.gen, this.moved.w.forEach((s) => s.z = p.gen);
    }));
  }
  replaceOpen(t) {
    const s = this.ents[this.idx];
    s.state = t, s.timestamp = Date.now();
    const n = this.ents[this.idx - 1]?.state, i = n && S(n, t);
    i ? s.diff = i : delete s.diff, this.remember(s);
  }
  remember(t) {
    this.count++, this.recall(t);
  }
  // Which computed values the store has. Also when only one of them was put in or replaced: that is no entry of its own.
  recall(t = this.ents[this.idx]) {
    t && this.places.set(t, J(this.store, j.fn));
  }
  // One entry when the window ends.
  scheduleCapture() {
    this.throttlePending = !0, this.throttleTimer === null && (this.throttleTimer = setTimeout(() => {
      this.throttleTimer = null, this.flush();
    }, this.throttleMs));
  }
  // Someone typed, and then took it back: a step that changes nothing goes.
  dropEmpty() {
    !this.typed || this.typed !== this.ents[this.idx] || this.typed.diff || !this.idx || (this.typed = null, this.ents.pop(), this.idx--, this.count++, this.bump());
  }
  /**
   * End the current undo step now, for example on blur. The next write is then
   * a new step, also when someone goes on typing.
   */
  flush() {
    this.commit(), this.typed = null, this.throttlePending && (this.cancelPendingCapture(), this.unsubscribe && (this.captureCurrentState(this.lastProcessedState), this.bump()));
  }
  cancelPendingCapture() {
    this.throttlePending = !1, this.throttleTimer && clearTimeout(this.throttleTimer), this.throttleTimer = null;
  }
  // Capture the current state and add it to history if it's different
  // `snap` is a snapshot the caller already took of the current state.
  captureCurrentState(t) {
    const s = t ?? this.store.getState(), n = this.ents[this.idx], i = n?.state;
    if (!i) {
      this.addEntry(s, null);
      return;
    }
    const h = t ?? m(s, i);
    let r = S(i, h);
    if (!r && m(h, i) === i) {
      this.recall();
      return;
    }
    const f = !this.throttleMs && !!P?.eventPhase && /^(ins|del)/.test(P.inputType);
    if (f && n === this.typed) {
      const u = O === this.last;
      if (u || !F && Date.now() - n.timestamp < 1e3) {
        const o = this.ents[this.idx - 1]?.state;
        if (!u && !(R && this.was) && (this.was = i), !this.was || S(o, h) && C(o, this.was, h)) {
          this.last = O, this.replaceOpen(h);
          return;
        }
        (u || C(o, this.was, h)) && (this.replaceOpen(this.was), r = S(this.was, h));
      }
    }
    this.addEntry(h, r, h), this.typed = f ? this.ents[this.idx] : null, this.last = O, this.was = void 0;
  }
  addEntry(t, s, n = m(t, this.ents[this.idx]?.state)) {
    const i = {
      // Detached from the store; shares unchanged parts with the last entry
      state: n,
      timestamp: Date.now()
    };
    s && (i.diff = s), this.idx < this.ents.length - 1 && (this.ents = this.ents.slice(0, this.idx + 1)), this.ents.push(i), this.idx = this.ents.length - 1, this.remember(i), this.ents.length > this.maxEntries && (this.ents = this.ents.slice(-this.maxEntries), this.idx = this.ents.length - 1);
  }
  /**
   * Travel to a specific point in history
   */
  travelTo(t) {
    if (this.flush(), !(t < 0 || t >= this.ents.length || t === this.idx || !this.active)) {
      this.open = !1, this.isTimeTraveling = !0;
      try {
        const s = this.ents[t], n = A(
          s.state,
          JSON.parse(JSON.stringify(s.state))
        ), i = Object.keys(this.ents[this.idx].state).filter(
          (u) => !Object.hasOwn(n, u)
        );
        for (const u of i) n[u] = void 0;
        this.idx = t;
        const h = this.places.get(s) || [];
        let r;
        const f = (u) => {
          try {
            u();
          } catch (o) {
            r || (r = [o]);
          }
        };
        f(() => W(this.store, n));
        for (const u of i) f(() => delete this.store[u]);
        for (const [u, o] of h) {
          const l = u[u.length - 1], a = u.slice(0, -1).reduce((x, b) => x?.[b], this.store);
          a && typeof a == "object" && E(a)[l] !== o && f(() => a[l] = o);
        }
        if (this.lastProcessedState = m(this.store.getState(), s.state), this.at = p.gen, r) throw r[0];
      } catch {
      } finally {
        this.isTimeTraveling = !1, this.bump();
      }
    }
  }
  /** Undo the last change: go back one entry. Does nothing at the first entry. */
  undo() {
    _(this, -1);
  }
  /** Redo what `undo()` took back: go forward one entry. Does nothing at the last entry. */
  redo() {
    _(this, 1);
  }
  /**
   * Get all history entries. Returns the live array, not a snapshot.
   */
  getEntries() {
    return this.look(), this.ents;
  }
  /**
   * Get the current index in history
   */
  getCurrentIndex() {
    return this.active ? this.look(2) : this.idx;
  }
  get entries() {
    return this.getEntries();
  }
  get currentIndex() {
    return this.getCurrentIndex();
  }
  get canUndo() {
    return this.look(0), !!this.ents[this.idx - 1];
  }
  get canRedo() {
    return this.look(1), !!this.ents[this.idx + 1];
  }
  /**
   * Record a live write first so a reader never sees an old index.
   * A tracked reader notes the pulse key; changed() peeks that key only.
   * rec() bumps the pulse after each write, so a reader on another store
   * still hears this one.
   */
  look(t = 3) {
    return this.commit(), p.cur?.l && p.cur.l.push(this.moved, t, this.moved.v(t)), this.idx;
  }
  /**
   * Clear all history entries except the current one
   */
  clear() {
    this.flush(), this.open = !1, this.ents[1] && (this.ents = [this.ents[this.idx]], this.idx = 0, this.count++, this.bump());
  }
  /**
   * Remove subscription to store updates
   */
  destroy() {
    this.cancelPendingCapture(), this.commit(), this.unsubscribe && (this.unsubscribe(), this.unsubscribe = null, this.bump());
  }
}
function $(e, t) {
  return new Q(e, t);
}
export {
  Q as History,
  $ as history
};
//# sourceMappingURL=history.js.map

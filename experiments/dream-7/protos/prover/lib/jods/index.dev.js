import { computed as c, isComputed as p, store as d, onUpdate as l } from "./index.js";
import { diff as x, isComputed as R, json as k } from "./index.js";
import { G as r, api as u, untracked as h, bare as m } from "./engine.js";
const a = /* @__PURE__ */ new Set();
function o(t) {
  a.has(t) || (a.add(t), console.warn("[jods] " + t));
}
function i(t) {
  h(() => {
    try {
      t();
    } catch {
    }
  });
}
function b(t) {
  if (Array.isArray(t))
    return o(
      "store() got an array, so push() and the other array methods are missing. Put it under a key: store({ items: [...] })."
    );
  const e = t === null ? "null" : typeof t != "object" ? typeof t : [Map, Set, Date, Promise].find((n) => t instanceof n)?.name;
  !e || t && typeof t != "string" && Object.keys(t).length || o(
    `store() needs an object with keys, but got ${e}. For example: store({ count: 0 }).` + (e === "Promise" ? " Await it first." : "") + (e === "function" ? " Call the function first." : "")
  );
}
r.hint = (t) => {
  !t.on || r.gen === t.g || i(() => {
    for (let e = 0; e < t.l.length; e += 3) {
      const [n, s, f] = t.l.slice(e, e + 3);
      if (!Object.is(n.v(s), f))
        return o(
          `A subscriber changes ${typeof s == "string" ? `"${s}", which it also reads` : "what it reads"}, each time it runs. It ran twice and then stopped, so it has not seen its last change. Write it only when it has to change.`
        );
    }
  });
};
const { subscribe: g } = u;
u.subscribe = (t, e, n) => (typeof e == "function" && e.length && o("The function of onUpdate() and subscribe() gets no arguments since 5.0. Read from the store itself: onUpdate(counter, () => console.log(counter.count))."), g(t, e, n));
const j = (t) => (i(() => b(t)), d(t));
function y(t, e) {
  return typeof t == "function" && // computed(5) has its own hint
  /^[\w$]+$/.test(e) && new RegExp(`[{,]\\s*(get\\s+)?${e.replace(/\$/g, "\\$")}\\s*[,:}(]`).test(
    Function.prototype.toString.call(t)
  );
}
const $ = new Proxy(Object.create(Object.getPrototypeOf(c)), {
  get(t, e, n) {
    return typeof e == "string" && !(e in t) && p(n) && (e === "value" ? o("A computed has no .value. Call it: total(), not total.value. As a key of a store it is a plain read: store.total.") : y(n.fn, e) && o(`A computed is a function, so its .${e} is undefined. Call it: view().${e}, not view.${e}. As a key of a store it is a plain read: store.view.${e}.`)), Reflect.get(t, e, n);
  }
}), A = (t) => (typeof t != "function" && o(`computed() needs a function, but got ${t === null ? "null" : typeof t}. For example: computed(() => cart.price * 2).`), Object.setPrototypeOf(c(t), $)), P = (t, e) => (i(() => {
  typeof t == "function" && typeof e != "function" && !t.subscribe ? o("onUpdate() takes the store first: onUpdate(store, () => ...).") : m(t) !== t && !t.subscribe ? o("onUpdate() got a part of a store, so it runs once and never again. Pass the store itself: onUpdate(store, ...).") : t && !t.subscribe && o("onUpdate() got something that is not a store, so it runs once and never again. Make one with store({ ... }), and pass that.");
}), l(t, e));
export {
  A as computed,
  x as diff,
  R as isComputed,
  k as json,
  P as onUpdate,
  j as store
};
//# sourceMappingURL=index.dev.js.map

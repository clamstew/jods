import { j as B, o as H } from "./on-update-DqinqWwS.js";
import { diff as J, store as q } from "./index.js";
import { persist as l, clearPersisted as x } from "./persist.js";
import { getPersisted as F, isPersisted as G } from "./persist.js";
import { isComputed as b } from "./engine.js";
import { computed as N } from "./engine.js";
import * as E from "react";
import { useState as p, useEffect as S } from "react";
function c() {
  return E;
}
function y() {
  return c().useState;
}
function P() {
  return c().useEffect;
}
function R() {
  return c().useMemo;
}
function U() {
  return c().useRef;
}
function M() {
  return {
    useState: y(),
    useEffect: P(),
    useMemo: R(),
    useRef: U()
  };
}
function h(e, r) {
  return new Proxy(e, {
    get(n, o) {
      const t = Reflect.get(n, o);
      return b(t) ? t.call(r) : t;
    }
  });
}
function A(e) {
  const { useState: r, useEffect: n, useMemo: o } = M(), [t, i] = r(() => e.getState());
  return n(() => e.subscribe(() => {
    i(e.getState());
  }), [e]), o(() => h(t, e), [t, e]);
}
function C(e, r, n) {
  const [o, t] = p(!0), [i, a] = p(null), m = {
    ...n,
    onError: (u, s) => {
      a(u), n?.onError?.(u, s);
    }
  }, g = () => x(e, n?.key);
  return S(() => {
    if (typeof window > "u" || typeof document > "u")
      return t(!1), () => {
      };
    let u, s = !1;
    const d = Array.isArray(r) ? l(e, r, m) : l(e, r, m);
    return d instanceof Promise ? d.then((f) => {
      if (s) return f();
      u = f, t(!1);
    }).catch((f) => {
      a(f), t(!1);
    }) : (u = d, t(!1)), () => {
      s = !0, u?.();
    };
  }, [e, r]), { isLoading: o, error: i, clear: g };
}
function D(e, r) {
  return function() {
    return null;
  };
}
export {
  x as clearPersisted,
  N as computed,
  D as createDebugger,
  J as diff,
  F as getPersisted,
  b as isComputed,
  G as isPersisted,
  B as json,
  H as onUpdate,
  l as persist,
  q as store,
  A as useJods,
  C as usePersist
};
//# sourceMappingURL=react.js.map

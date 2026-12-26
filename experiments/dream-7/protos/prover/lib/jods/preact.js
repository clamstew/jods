import { j, o as C } from "./on-update-DqinqWwS.js";
import { diff as v, store as J } from "./index.js";
import { persist as p, clearPersisted as g } from "./persist.js";
import { getPersisted as U, isPersisted as q } from "./persist.js";
import { useState as c, useEffect as d } from "preact/hooks";
import { isComputed as x } from "./engine.js";
import { computed as A } from "./engine.js";
function P(e, s) {
  return new Proxy(e, {
    get(r, u) {
      const o = Reflect.get(r, u);
      return x(o) ? o.call(s) : o;
    }
  });
}
function S(e) {
  const [s, r] = c(() => e.getState());
  return d(() => e.subscribe(() => {
    r(e.getState());
  }), [e]), P(s, e);
}
function h(e, s, r) {
  const [u, o] = c({
    isLoading: !0,
    error: null
  }), i = (t) => o((n) => ({ ...n, ...t })), l = {
    ...r,
    onError: (t, n) => {
      i({ error: t }), r?.onError?.(t, n);
    }
  }, m = () => g(e, r?.key);
  return d(() => {
    if (typeof window > "u") {
      i({ isLoading: !1 });
      return;
    }
    let t, n = !1;
    const a = p(
      e,
      s,
      l
    );
    return a instanceof Promise ? a.then((f) => {
      if (n) return f();
      t = f, i({ isLoading: !1 });
    }).catch((f) => {
      i({ isLoading: !1, error: f });
    }) : (t = a, i({ isLoading: !1 })), () => {
      n = !0, t?.();
    };
  }, [e, s]), {
    ...u,
    clear: m
  };
}
export {
  g as clearPersisted,
  A as computed,
  v as diff,
  U as getPersisted,
  x as isComputed,
  q as isPersisted,
  j as json,
  C as onUpdate,
  p as persist,
  J as store,
  S as useJods,
  h as usePersist
};
//# sourceMappingURL=preact.js.map

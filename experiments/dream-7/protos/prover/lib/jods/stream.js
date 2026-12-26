import { batch as q } from "./batch.js";
import "./debug-gdDTw-7m.js";
function H(e, r) {
  const t = typeof r == "string" ? r.split(".").filter(Boolean) : r;
  if (t.length === 0)
    throw new Error("jods.stream: `into` path must not be empty");
  let a = e;
  for (let c = 0; c < t.length - 1; c++) {
    const n = t[c];
    if (a == null || typeof a != "object")
      throw new Error(
        `jods.stream: cannot resolve into path "${t.join(".")}" at "${n}"`
      );
    a = a[n];
  }
  if (a == null || typeof a != "object")
    throw new Error(
      `jods.stream: cannot apply into "${t.join(".")}": parent is not an object`
    );
  return { parent: a, key: t[t.length - 1] };
}
function C(e, r) {
  if (!(r == null || typeof r != "object" || Array.isArray(r)))
    for (const t of Object.keys(r))
      e[t] = r[t];
}
function M(e, r, t) {
  if (typeof t == "function") {
    t(r, e);
    return;
  }
  if (t !== void 0) {
    const { parent: a, key: c } = H(e, t), n = a[c];
    Array.isArray(n) ? n.push(r) : a[c] = r;
    return;
  }
  C(e, r);
}
function j(e) {
  return !!e && typeof e.getReader == "function";
}
function k(e) {
  return !!e && typeof e[Symbol.asyncIterator] == "function";
}
function A(e) {
  return !!e && typeof e.on == "function" && (typeof e.off == "function" || typeof e.removeListener == "function");
}
function L(e) {
  return !!e && typeof e.addEventListener == "function";
}
function P(e) {
  return typeof e == "function" || j(e) || k(e) || A(e) ? !1 : L(e);
}
function N(e, r, t, a = "message") {
  if (typeof e == "function") {
    const n = e(r, t);
    return typeof n == "function" ? n : () => {
    };
  }
  if (j(e)) {
    const n = e.getReader();
    let s = !0;
    return (async () => {
      try {
        for (; s; ) {
          const { done: o, value: f } = await n.read();
          if (o) break;
          s && r(f);
        }
      } catch (o) {
        s && t(o instanceof Error ? o : new Error(String(o)));
      }
    })(), () => {
      s = !1;
      try {
        n.cancel().catch(() => {
        });
      } catch {
      }
    };
  }
  if (k(e)) {
    const n = e[Symbol.asyncIterator]();
    let s = !0;
    return (async () => {
      try {
        for (; s; ) {
          const { done: o, value: f } = await n.next();
          if (o) break;
          s && r(f);
        }
      } catch (o) {
        s && t(o instanceof Error ? o : new Error(String(o)));
      }
    })(), () => {
      s = !1;
      try {
        n.return?.();
      } catch {
      }
    };
  }
  if (L(e)) {
    const n = e, s = (f) => r(f), o = (f) => t(
      f instanceof Error ? f : new Error("Stream source error")
    );
    return n.addEventListener(a, s), n.addEventListener("error", o), () => {
      n.removeEventListener?.(a, s), n.removeEventListener?.("error", o);
    };
  }
  if (A(e)) {
    const n = e, s = (d) => r(d), o = (d) => t(d instanceof Error ? d : new Error(String(d)));
    n.on(a, s), n.on("error", o);
    const f = n.off?.bind(n) ?? n.removeListener?.bind(n);
    return () => {
      f?.(a, s), f?.("error", o);
    };
  }
  const c = new Error(
    "jods.stream: unsupported source. Expected a WebSocket, EventSource, BroadcastChannel, EventTarget, EventEmitter, ReadableStream, AsyncIterable, or function."
  );
  return t(c), () => {
  };
}
function D(e, r) {
  if (typeof e == "function")
    return { valid: e(r), value: r };
  if (typeof e.safeParse == "function") {
    const t = e.safeParse(r);
    return t.success ? { valid: !0, value: t.data ?? r } : { valid: !1, message: "schema validation failed" };
  }
  if (typeof e.parse == "function")
    try {
      return { valid: !0, value: e.parse(r) };
    } catch (t) {
      return {
        valid: !1,
        message: t instanceof Error ? t.message : "schema validation failed"
      };
    }
  return { valid: !0, value: r };
}
function W(e, r, t, a) {
  const c = typeof t == "function" ? { ...a, into: t } : t ?? {}, {
    into: n,
    filter: s,
    transform: o,
    schema: f,
    throttleMs: d = c.throttle ?? 0,
    batch: w = !1,
    parseJson: F = !1,
    eventName: x = "message",
    ssrSafe: R = !0,
    useRAF: I = !1,
    onMessage: b,
    onError: S
  } = c;
  if (R && typeof window > "u" && P(e))
    return () => {
    };
  let E = !0;
  const h = (l, i) => {
    if (S)
      try {
        S(l, i);
      } catch {
      }
  };
  let g = [], y = null, p = null;
  const O = I && typeof requestAnimationFrame == "function", T = d > 0 || w, v = () => {
    if (y = null, p = null, !E || g.length === 0) return;
    const l = g;
    g = [];
    const i = () => {
      for (const u of l)
        try {
          M(r, u, n);
        } catch (m) {
          h(m instanceof Error ? m : new Error(String(m)));
        }
    };
    T ? q(r, i) : i();
  }, B = () => {
    y !== null || p !== null || (d > 0 ? y = setTimeout(v, d) : O ? p = requestAnimationFrame(() => v()) : w ? y = setTimeout(v, 0) : v());
  }, J = (l) => {
    g.push(l), B();
  }, $ = N(
    e,
    (l) => {
      if (E)
        try {
          let i = l;
          if (F) {
            const u = i && typeof i == "object" && "data" in i ? i.data : i;
            if (typeof u == "string")
              try {
                i = JSON.parse(u);
              } catch (m) {
                h(
                  new Error(
                    `Failed to JSON.parse stream message: ${m instanceof Error ? m.message : String(m)}`
                  ),
                  l
                );
                return;
              }
          }
          if (s && !s(i))
            return;
          if (o && (i = o(i)), f) {
            const u = D(f, i);
            if (!u.valid) {
              h(
                new Error(u.message ?? "Event failed schema validation"),
                i
              );
              return;
            }
            i = u.value;
          }
          if (b)
            try {
              b(i);
            } catch {
            }
          J(i);
        } catch (i) {
          h(i instanceof Error ? i : new Error(String(i)), l);
        }
    },
    (l) => h(l),
    x
  );
  return () => {
    if (E) {
      E = !1, y !== null && (clearTimeout(y), y = null), p !== null && typeof cancelAnimationFrame == "function" && (cancelAnimationFrame(p), p = null), g = [];
      try {
        $();
      } catch {
      }
    }
  };
}
function V(e, r, t = {}) {
  const a = new BroadcastChannel(r), c = W(a, e, t);
  return () => {
    c(), a.close();
  };
}
async function* X(e) {
  const r = e.getReader(), t = new TextDecoder();
  let a = "";
  try {
    for (; ; ) {
      const { done: n, value: s } = await r.read();
      if (n) break;
      a += t.decode(s, { stream: !0 });
      let o = a.indexOf(`
`);
      for (; o !== -1; ) {
        const f = a.slice(0, o).trim();
        a = a.slice(o + 1), f && (yield JSON.parse(f)), o = a.indexOf(`
`);
      }
    }
    const c = a.trim();
    c && (yield JSON.parse(c));
  } finally {
    r.releaseLock();
  }
}
export {
  N as attachSource,
  X as fromLineStream,
  W as stream,
  V as streamFromBroadcastChannel
};
//# sourceMappingURL=stream.js.map

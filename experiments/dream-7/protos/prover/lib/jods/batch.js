import { G as h, close as s, isOpen as u, storeOf as r, deliver as d, open as p } from "./engine.js";
const { batches: e } = h, l = (t) => {
  const n = r(t);
  if (!n) throw new TypeError("batch expects a jods store root");
  return p(t), n;
};
function g(t) {
  l(t);
}
function m() {
  s();
}
function w() {
  return u();
}
function y(t, n) {
  const f = e.length, a = e.includes(r(t)), c = l(t);
  let o = 1;
  try {
    const i = n();
    return o = 0, i;
  } finally {
    if (o) for (; e.length > f; ) s();
    else {
      const i = e.lastIndexOf(c);
      i >= 0 && e.splice(i, 1), (!a || !e.includes(c)) && d(c);
    }
  }
}
export {
  y as batch,
  g as beginBatch,
  m as commitBatch,
  w as isBatchActive
};
//# sourceMappingURL=batch.js.map

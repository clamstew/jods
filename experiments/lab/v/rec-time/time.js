// Time travel by keeping every state. States share all parts that did not change. Undo is a step in a list.
const isObj = (v) => v && typeof v === "object";
/** Runs `change` on a draft of `s` and returns the next state. `s` and every part without a change stay the same objects. */
export const produce = (s, change) => {
  const info = new WeakMap(); // draft -> [original, copy, changed?, parent draft]
  const mark = (d) => { const i = info.get(d); if (i && !i[2]) { i[2] = true; mark(i[3]); } };
  const draft = (o, parent) => {
    const copy = Array.isArray(o) ? [...o] : { ...o }, kids = new Set();
    const d = new Proxy(copy, {
      get(t, k) { const v = t[k]; if (!isObj(v) || !Object.hasOwn(t, k) || info.has(v) || kids.has(v)) return v; const c = draft(v, d); kids.add(c); return (t[k] = c); },
      set(t, k, v) { if (t[k] !== v || !(k in t)) { t[k] = v; mark(d); } return true; },
      deleteProperty(t, k) { mark(d); return delete t[k]; },
    });
    info.set(d, [o, copy, false, parent]); return d;
  };
  const clean = (v) => {
    if (!isObj(v)) return v;
    const i = info.get(v); if (i && !i[2]) return i[0];
    const o = i ? i[1] : v; for (const k of Object.keys(o)) if (isObj(o[k])) { const c = clean(o[k]); if (c !== o[k]) o[k] = c; }
    return o;
  };
  const d = draft(s); change(d); return clean(d);
};
export const timeline = (state) => {
  const all = [state]; let i = 0;
  return {
    get state() { return all[i]; },
    change(fn) { const n = produce(all[i], fn); if (n !== all[i]) all.splice(++i, all.length, n); return n; },
    undo: () => all[(i = Math.max(0, i - 1))], redo: () => all[(i = Math.min(all.length - 1, i + 1))],
  };
};

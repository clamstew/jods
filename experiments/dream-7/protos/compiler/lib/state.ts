// Stores without proxies. The plugin writes `$s(object, key, value)` and `$t(change, object)` where the app changes an object, so a
// store is the plain object itself. It has the names of src/core/store/engine.ts, so jods/history, jods/persist/local and
// jods/batch run on it from the same source.
declare const HAS: { heard: boolean; within: boolean };

export const COMPUTED_SYMBOL: any = /*#__PURE__*/ Symbol.for("jods.cv");
export const NODE: any = /*#__PURE__*/ Symbol.for("jods.n");
export const isComputed = (v: any): boolean => !!v?.[COMPUTED_SYMBOL];

type Source = { o: any; w: Set<any> };
export const G: any = { gen: 0, dirty: /*#__PURE__*/ new Map(), batches: [] };

/** Elements on the page. They draw together, in one microtask after a change. */
export const live: Set<any> = /*#__PURE__*/ new Set();
let some: Set<any> | 0, all = 0; // some: those that asked for it. all: everybody, something was written
export const plan = (el?: any): void => {
  if (el) some ? some.add(el) : (some = new Set([el]));
  else all = 1;
  if (planned) return;
  planned = 1;
  queueMicrotask(() => {
    const els = all ? [...live] : some || [];
    planned = all = 0;
    if (!els.length) some = 0;
    for (const el of els) if (live.has(el)) el._paint();
  });
};
let planned = 0;
export const drawn = (el: any): any => some && some.delete(el);

const heard: Set<Source> = /*#__PURE__*/ new Set(); // heard: stores that jods/history or jods/persist listen to
const holds = (v: any, o: any, seen = new Set()): boolean =>
  v === o || (typeof v === "object" && !!v && !seen.has(v) && !!seen.add(v) && Object.values(v).some((x) => holds(x, o, seen)));
/** `o` was written, or without it: something was. */
const tell = (o?: any): void => {
  G.gen++;
  plan();
  if (HAS.heard) for (const s of heard) if (!o || (o[NODE] ? o === s.o : holds(s.o, o))) G.batches.includes(s) ? G.dirty.set(s, 1) : deliver(s);
};
/** object.key = value */
export const $s = (o: any, k: any, v: any): any => {
  if (!Object.is(o[k], v) || !(k in o)) {
    o[k] = v;
    tell(o);
  }
  return v;
};
/** Any other change, after it was made. */
export const $t = (v: any, o?: any): any => (tell(o), v);

export const store = (o: any): any => {
  if (HAS.within) for (const k in o) if (isComputed(Object.getOwnPropertyDescriptor(o, k)!.value)) Object.defineProperty(o, k, { get: o[k], enumerable: true });
  if (HAS.heard) {
    const s: Source = { o, w: new Set() };
    for (const [k, value] of [
      [NODE, { s, o }],
      ["getState", () => ({ ...o })],
      ["subscribe", (f: () => void) => {
        const w = { f };
        f();
        s.w.add(w);
        heard.add(s);
        return () => s.w.delete(w);
      }],
    ] as any)
      Object.defineProperty(o, k, { value });
  }
  return o;
};
export const createStore = store;
export const computed = (fn: () => any): any => {
  let at = -1, value: any;
  const c: any = () => {
    if (at !== G.gen) {
      const now = G.gen;
      value = fn();
      at = now;
    }
    return value;
  };
  c[COMPUTED_SYMBOL] = 1;
  return c;
};

// What jods/history, jods/persist/local and jods/batch take from the engine
export const storeOf = (o: any): Source | undefined => o?.[NODE]?.s;
export const bare = (o: any): any => o;
export const raw = bare;
export const untracked = (fn: () => any): any => fn();
export const isOpen = (o?: any): boolean => (o ? G.batches.includes(storeOf(o)) : !!G.batches[0]);
export const open = (o: any): void => void G.batches.push(storeOf(o));
export const later = (o: any): void => void G.dirty.set(storeOf(o), 1);
export const deliver = (s: any): void => {
  G.dirty.delete(s);
  if (!s.o) return plan(); // the place in jods/history that says if undo() can do something
  for (const w of [...s.w])
    if (!w.b) {
      w.b = 1;
      try {
        w.f();
      } finally {
        w.b = 0;
      }
    }
};
/** The code of jods wrote into the store meanwhile, and the plugin did not see that. */
export const close = (): void => {
  const s = G.batches.pop();
  G.gen++;
  plan();
  if (s && !G.batches.includes(s)) deliver(s);
};
export const assign = (o: any, part: any): void => {
  open(o);
  try {
    for (const k of Object.keys(part)) if (!Object.is(o[k], part[k])) o[k] = part[k];
  } finally {
    close();
  }
};

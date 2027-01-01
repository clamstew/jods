import { changed, G, link, NODE, stop, storeOf, tidy, top, type Watcher } from "../core/store/engine";

/** Plain object or array, also one of a store. */
export const kind = (v: any) =>
  !v || typeof v != "object" ? 0 : Array.isArray(v) || (v = Object.getPrototypeOf(v)) == Object.prototype || !v;

/** What one drawing reads. on: it still runs. g: when it began. m: one view for each object, so that `===` and indexOf() work. */
export type View = { l: any[]; on: number; g: number; m: WeakMap<object, any> };
export const view = (): View => ({ l: [], on: 1, g: G.gen, m: new WeakMap() });
/**
 * The view for the next drawing. As long as nothing was written that it read, it is the one of the last drawing: the same objects, so an
 * effect or a memo with `[state.rows]` runs only after a change. What was read before stays in the list, as a child in `memo` does not read it again.
 */
export const again = (me: { v?: View }): View => {
  const { v } = me;
  if (!v || changed(v)) return (me.v = view());
  v.on = 1;
  if (v.l.length > 3e3) tidy(v.l);
  return v;
};

/** `o`, and what is read through it while the component draws is written down in `b`. */
export function track(o: any, b: View): any {
  if (!kind(o)) return o;
  let x = b.m.get(o);
  if (x) return x;
  const read = <T>(fn: () => T): T => {
    if (!b.on) return fn();
    const before = G.cur;
    G.cur = b;
    try {
      return fn();
    } finally {
      G.cur = before;
    }
  };
  b.m.set(
    o,
    (x = new Proxy(o, {
      get(_, k) {
        const v = read(() => o[k]);
        if (k === NODE) return v && b.on && b.l.push(v.s, 0, G.gen), v; // json(state) and the like take the store out of it: they follow all of it
        return k === "toJSON" && v ? () => read(() => o.toJSON()) : track(v, b);
      },
      has: (_, k) => read(() => k in o),
      getOwnPropertyDescriptor: (_, k) => read(() => Reflect.getOwnPropertyDescriptor(o, k)),
      ownKeys: () => read(() => Reflect.ownKeys(o)),
    }))
  );
  return x;
}

/** One component. `draw` runs when something was written that it read last. It can be asked again before the next drawing: a component that waits for something never gets there. */
export function follower(store: any) {
  const w: Watcher = { l: [], f: () => {} }, s = storeOf(store)!;
  const me = {
    v: undefined as View | undefined, // v: what the last drawing read, and its objects
    /** It is in the page with what this drawing read. */
    take(b: View) {
      b.on = 0;
      w.l = b.l.length ? b.l : [s, 0, b.g]; // it read nothing of the state. Maybe it reads the store itself, so it hears of everything
      if (w.on) link(w);
    },
    /** `draw` can give what is read now, when that is known before the next drawing. */
    start(draw: () => any[] | void) {
      const hear = (w.f = () => {
        if (!changed(w)) return;
        me.v = undefined;
        const now = draw();
        if (now) {
          w.l = now;
          link(w);
        }
        for (let i = 2; i < w.l.length; i += 3) w.l[i] = G.gen;
      });
      w.on = 1;
      link(w);
      // Inside of the write too: React puts the old text back into a field when `onChange` is done, and then the caret jumps
      (top(s).e ||= new Set()).add(hear); // the write asks only the outermost store. See contains()
      hear(); // it was written after the drawing
      return () => {
        for (let x: typeof s | undefined = s; x; x = x.up) x.e?.delete(hear);
        stop(w);
      };
    },
  };
  return me;
}

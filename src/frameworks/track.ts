import { changed, G, link, NODE, stop, storeOf, type Watcher } from "../core/store/engine";

/** Plain object or array, also one of a store. */
export const kind = (v: any) =>
  !v || typeof v != "object" ? 0 : Array.isArray(v) || (v = Object.getPrototypeOf(v)) == Object.prototype || !v;

/** What one drawing reads. on: it still runs. g: when it began. m: one view for each object, so that `===` and indexOf() work. */
export type View = { l: any[]; on: number; g: number; m: WeakMap<object, any> };
export const view = (): View => ({ l: [], on: 1, g: G.gen, m: new WeakMap() });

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

/** One component. `draw` runs when something was written that it read last. When it returns true, not again before the next drawing. */
export function follower(store: any) {
  const w: Watcher & { told?: any } = { l: [], f: () => {} }, s = storeOf(store)!, e = (s.e ||= new Set());
  return {
    /** It is in the page with what this drawing read. */
    take(b: View) {
      b.on = w.told = 0;
      w.l = b.l.length ? b.l : [s, 0, b.g]; // it read nothing of the state. Maybe it reads the store itself, so it hears of everything
      if (w.on) link(w);
    },
    start(draw: () => unknown) {
      const hear = (w.f = () => {
        if (w.told || !changed(w)) return;
        w.told = draw();
        if (!w.told) for (let i = 2; i < w.l.length; i += 3) w.l[i] = G.gen;
      });
      w.on = 1;
      link(w);
      // Inside of the write too: React puts the old text back into a field when `onChange` is done, and then the caret jumps
      e.add(hear);
      hear(); // it was written after the drawing
      return () => {
        e.delete(hear);
        stop(w);
      };
    },
  };
}

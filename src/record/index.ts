// @ts-nocheck
// What undo, saving and sending all need: which objects changed, with a copy from before and one from after.
import { batch } from "../batch";
import { raw, watch } from "../core/store/engine";
import { store } from "../core/store";

const copy = (o) => (Array.isArray(o) ? [...o] : { ...o });
const same = (a, b) => {
  const k = Object.keys(a);
  return k.length === Object.keys(b).length && k.every((k) => k in b && Object.is(a[k], b[k])) && a.length === b.length;
};
/** Calls `fn` after each write or batch with [[object, before, after], ...]. */
export const record = (s, fn) => {
  const { s: of } = s[Symbol.for("jods.n")], all = (of.all ||= new Set()), before = new Map();
  let quiet;
  const note = (o) => quiet || before.has(o) || before.set(o, copy(o));
  const stop = s.subscribe(() => {
    const step = [...before].map(([o, was]) => [o, was, copy(o)]).filter(([, a, b]) => !same(a, b));
    before.clear();
    if (step[0]) watch(0, () => fn(step));
  }, { skipInitialCall: true });
  all.add(note);
  of.r = (o) => all.forEach((note) => note(o));
  const end = () => (stop(), all.delete(note));
  /** Writes in `fn` are not recorded. */
  end.quietly = (fn) => {
    quiet = 1;
    try {
      batch(s, fn);
    } finally {
      quiet = 0;
    }
  };
  return end;
};
/** Makes `o`, an object of `s`, the same as `to`. */
const put = (s, o, to) => {
  const x = s[Symbol.for("jods.n")].s.wrap(o);
  if (Array.isArray(o)) x.splice(0, o.length, ...to);
  else {
    for (const k in o) if (!(k in to)) delete x[k];
    for (const k in to) x[k] = to[k];
  }
};

export const history = (s, { limit = 100, throttleMs = 0 } = {}) => {
  // One step can hold the same object more than once: the first copy and the last one count.
  const steps = [], nav = store({ at: 0, end: 0 });
  let open, timer;
  const flush = () => (clearTimeout(timer), (open = 0));
  const go = (to) => {
    flush();
    if (to < 0 || to > nav.end) return;
    stop.quietly(() => {
        for (; nav.at > to; nav.at--) for (const [o, was] of [...steps[nav.at - 1]].reverse()) put(s, o, was);
        for (; nav.at < to; nav.at++) for (const [o, , is] of steps[nav.at]) put(s, o, is);
    });
  };
  const stop = record(s, (step) => {
    if (open) return void steps[nav.at - 1].push(...step);
    steps.length = nav.at;
    steps.push(step);
    if (steps.length > limit) steps.shift();
    batch(nav, () => (nav.at = nav.end = steps.length));
    if (throttleMs) (open = 1), (timer = setTimeout(flush, throttleMs));
  });
  return {
    undo: () => go(nav.at - 1),
    redo: () => go(nav.at + 1),
    go,
    flush,
    get index() { return nav.at; },
    get canUndo() { return nav.at > 0; },
    get canRedo() { return nav.at < nav.end; },
    clear: () => (flush(), (steps.length = 0), batch(nav, () => (nav.at = nav.end = 0))),
    destroy: () => (flush(), stop()),
  };
};

const isObj = (v) => v && typeof v === "object";
/** Sends each change as [path, start, how many go, what comes] for a list and [path, new values, deleted keys] for an object. */
export const sync = (s, socket) => {
  const root = raw(s);
  const stop = record(s, (step) => {
    const want = new Set(step.map(([o]) => o)), paths = new Map(), seen = new Set();
    const walk = (o, path) => {
      o = raw(o);
      if (!isObj(o) || seen.has(o)) return;
      seen.add(o);
      if (want.has(o)) paths.set(o, path);
      for (const k of Object.keys(o)) if (isObj(o[k])) walk(o[k], [...path, k]);
    };
    walk(root, []);
    const out = [], sent = new Set();
    // What goes as a whole needs no changes of its own.
    const whole = (v) => isObj((v = raw(v))) && !sent.has(v) && (sent.add(v), Object.values(v).forEach(whole));
    // From the top down, so that a path is right when its turn comes.
    for (const [o, path] of paths) {
      if (sent.has(o)) continue;
      const [, a, b] = step.find((x) => x[0] === o);
      if (Array.isArray(o)) {
        let i = 0, x = a.length, y = b.length;
        while (i < x && i < y && a[i] === b[i]) i++;
        while (x > i && y > i && a[x - 1] === b[y - 1]) x--, y--;
        out.push([path, i, x - i, b.slice(i, y)]);
        b.slice(i, y).forEach(whole);
      } else {
        const now = {};
        for (const k in b) if (!(k in a) || !Object.is(a[k], b[k])) if (typeof b[k] !== "function") whole((now[k] = b[k]));
        out.push([path, now, Object.keys(a).filter((k) => !(k in b) || (b[k] === undefined && a[k] !== undefined))]);
      }
    }
    if (out[0]) socket.send(JSON.stringify(out));
  });
  const get = ({ data }) => {
    try {
      stop.quietly(() => {
        for (const [path, at, gone, come] of JSON.parse(data)) {
          const o = path.reduce((v, k) => (Object.hasOwn(Object(raw(v)), k) ? v[k] : undefined), s);
          if (!isObj(o)) continue; // it is not here any more
          if (Array.isArray(o)) o.splice(at, gone, ...come);
          else {
            for (const k in at) if (k !== "__proto__" && typeof raw(o)[k] !== "function") o[k] = at[k];
            for (const k of gone) delete o[k];
          }
        }
      });
    } catch (e) {
      console.error(e);
    }
  };
  socket.addEventListener("message", get);
  return () => (stop(), socket.removeEventListener("message", get));
};

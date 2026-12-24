// Undo for any object or store: write through the returned `state`. Records point at the objects themselves,
// so other people's changes, made on the original, stay where they are.
const isObj = (v) => v && typeof v === "object", has = Object.hasOwn;
/** Where two lists differ: [start, removed, added, the item before]. */
const trim = (a, b) => {
  let i = 0, x = a.length, y = b.length;
  while (i < x && i < y && a[i] === b[i]) i++;
  while (x > i && y > i && a[x - 1] === b[y - 1]) x--, y--;
  return [i, a.slice(i, x), b.slice(i, y), a[i - 1]];
};
/** Take `now` out and put `old` back. Items that someone else removed meanwhile stay away. */
const swapBack = (list, [at, old, now, before]) => {
  const cur = [...list], mine = new Set(now); let next;
  if (now.every((v, i) => cur[at + i] === v) && (!at || cur[at - 1] === before)) (next = [...cur]).splice(at, now.length, ...old);
  else {
    next = cur.filter((v) => !isObj(v) || !mine.has(v));
    const i = next.indexOf(before);
    next.splice(at && i >= 0 ? i + 1 : at && Math.min(at, next.length), 0, ...old.filter((v) => isObj(v) && (!mine.has(v) || cur.includes(v))));
  }
  const [i, gone, come] = trim(cur, next);
  if (gone.length || come.length) list.splice(i, gone.length, ...come);
};
export const undoable = (root) => {
  const wraps = new WeakMap(), raws = new WeakMap(), before = new Map(), past = [], future = [];
  const un = (v) => raws.get(v) ?? v;
  const note = (t) => before.has(t) || (before.size || queueMicrotask(save), before.set(t, Array.isArray(t) ? [...t] : { ...t }));
  const wrap = (o) => {
    if (!isObj(o) || raws.has(o)) return o;
    let p = wraps.get(o);
    if (!p) {
      p = new Proxy(o, {
        // A store may have its own push() that writes past this proxy, so lists get the plain ones.
        get: (t, k) => typeof k === "string" && has(t, k) ? wrap(t[k]) : Array.isArray(t) && k in Array.prototype ? Array.prototype[k] : t[k],
        set: (t, k, v) => { v = un(v); if (t[k] !== v || !(k in t)) { note(t); t[k] = v; } return true; },
        deleteProperty: (t, k) => { note(t); return delete t[k]; },
      });
      wraps.set(o, p); raws.set(p, o);
    }
    return p;
  };
  /** Ends the step, true when there was one. Runs by itself in a microtask. */
  const save = () => {
    const step = [];
    for (const [t, old] of before) {
      if (Array.isArray(t)) { const d = trim(old, [...t]); if (d[1].length || d[2].length) step.push([t, d]); }
      else for (const k of new Set([...Object.keys(old), ...Object.keys(t)])) if (old[k] !== t[k] || has(old, k) !== has(t, k)) step.push([t, k, old[k], t[k], has(old, k), has(t, k)]);
    }
    before.clear();
    return !!step.length && ((future.length = 0), !!past.push(step));
  };
  const back = (from, to) => {
    save();
    const step = from.pop();
    if (!step) return false;
    to.push(step.reverse().map(([t, k, old, now, had, has]) => {
      if (isObj(k)) { swapBack(t, k); return [t, [k[0], k[2], k[1], k[3]]]; }
      // Someone else wrote this value after me: it stays.
      if (t[k] === now) { if (had) t[k] = old; else delete t[k]; }
      return [t, k, now, old, has, had];
    }));
    return true;
  };
  return { state: wrap(root), save, undo: () => back(past, future), redo: () => back(future, past) };
};

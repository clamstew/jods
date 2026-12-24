// One record of all changes, and undo, saving, sync and replay on top of it.
import { json, onUpdate } from "jods";
import { apply, diff, invert } from "../rec-diff/diff.js"; import { openLog } from "../rec-log/log.js"; import { replica } from "../rec-lww/lww.js";
const get = (s, p) => p.reduce((t, k) => (Array.isArray(t) ? t.find((r) => r?.id === k) : t?.[k]), s);
export const log = (s) => {
  let last = json(s), from = "me", queued, own = Math.random().toString(36).slice(2); const all = [], past = [], future = [], hear = new Set(), first = last;
  /** Writes down what changed since the last time. Runs by itself after each change. */
  const flush = () => {
    queued = 0; const next = json(s), r = diff(last, next), who = from; last = next;
    if (!r.length) return;
    all.push({ who, r }); if (who === "me") past.push(r), (future.length = 0);
    hear.forEach((f) => f(next, who));
  };
  const as = (who, recs) => { flush(); from = who; try { apply(s, recs); flush(); } finally { from = "me"; } };
  // A value that someone else changed after me stays.
  const move = (a, b, turn) => () => { flush(); const r = a.pop(); if (!r) return false; b.push(r); as("undo", turn(r).filter((q) => q.l || JSON.stringify(get(s, q.p)) === JSON.stringify(q.o))); return true; };
  const off = onUpdate(s, () => { if (!queued) { queued = 1; queueMicrotask(flush); } });
  const me = {
    flush, all, undo: move(past, future, invert), redo: move(future, past, (r) => r),
    save(key, storage = localStorage) { const l = openLog(storage, key, last); as("disk", diff(last, structuredClone(l.state))); const put = (n) => l.save(n); put(last); hear.add(put); return me; },
    /** `channel` is a BroadcastChannel, or anything with postMessage and onmessage. */
    sync(channel, id = own) { const p = replica(id, (t) => channel.postMessage(t), (_, d) => as("them", d)); channel.onmessage = (e) => p.receive(e.data); hear.add((n, who) => who !== "them" && p.save(n)); if (Object.keys(last).length) p.save(last); p.hello(); return me; },
    /** The state after the first `n` changes, plain. */
    replay: (n = all.length) => all.slice(0, n).reduce((t, { r }) => apply(t, r), structuredClone(first)),
    stop: off,
  };
  return me;
};

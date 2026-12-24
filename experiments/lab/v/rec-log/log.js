// State in localStorage as a snapshot plus one small key per change. Every value starts with its length,
// so a write that was cut off is seen and skipped. The snapshot has two places: the old one goes after the new one is in.
import { apply, diff } from "../rec-diff/diff.js";
export const openLog = (storage, key, state = {}) => {
  const get = (k) => { const t = storage.getItem(key + k), i = t?.indexOf("|"); return i > 0 && +t.slice(0, i) === t.length - i - 1 ? JSON.parse(t.slice(i + 1)) : undefined; };
  const put = (k, v) => { const t = JSON.stringify(v); storage.setItem(key + k, t.length + "|" + t); return t.length; };
  const drop = (k) => storage.removeItem(key + k);
  const [slot, base] = ["/a", "/b"].map((k) => [k, get(k)]).sort((x, y) => (y[1]?.[0] ?? -1) - (x[1]?.[0] ?? -1))[0];
  let now = slot, n = base?.[0] ?? 0, from = n, big = base ? JSON.stringify(base).length : 0, logged = 0, saved = base ? base[1] : state;
  for (let i = n; storage.getItem(key + "/" + i) !== null; i--) drop("/" + i); // left over from a stop during compaction
  if (base) for (let r; (r = get("/" + (n + 1))); n++) { apply(saved, r); logged += JSON.stringify(r).length; }
  /** Everything in one snapshot. */
  const compact = () => {
    const to = now === "/a" ? "/b" : "/a";
    drop(to); big = put(to, [n, saved]); drop(now); now = to;
    for (; from < n; ) drop("/" + ++from);
    logged = 0;
  };
  const log = {
    state: saved,
    /** Saves `next`, a snapshot. False: there was no room, what was saved before is still there. Call again later. */
    save(next) {
      const recs = diff(saved, next), before = saved;
      if (!recs.length && big) return true;
      try {
        if (!big) { saved = next; compact(); return true; }
        logged += put("/" + (n + 1), recs); n++; saved = next;
      } catch { saved = before; drop("/" + (n + 1)); return false; }
      if (logged > big) try { compact(); } catch { /* No room for two snapshots: go on with the log. */ }
      return true;
    },
  };
  return log;
};

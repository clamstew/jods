import { patch } from "./patch.js";
/** `allow(change, state)` may say no; the client then sees its change disappear. */
export const server = (state = {}, allow = () => true, keep = 100) => {
  let s = 1, log = []; const seen = {};
  /** `all` sends to every client, `back` only to the one that asked. */
  return { get state() { return state; }, receive(text, back, all) {
    const m = JSON.parse(text);
    if (m.r) {
      if (m.i !== (seen[m.c] ?? 0) + 1) return; // twice, or one before it is missing: it will come again
      seen[m.c] = m.i; const r = allow(m, state) ? m.r : []; state = patch(state, r); log.push({ s: ++s, c: m.c, i: m.i, r }); log = log.slice(-keep); all(JSON.stringify(log.at(-1)));
    } else if (m.from < s) { if (m.from >= s - log.length) for (const e of log) e.s > m.from && back(JSON.stringify(e)); else back(JSON.stringify({ s, state, seen })); }
  } };
};

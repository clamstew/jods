// The server puts all changes in one order. A client shows the server's state with its own waiting changes on top.
import { diff } from "../rec-diff/diff.js"; import { patch } from "./patch.js";
export const client = (me, send, change = () => {}) => {
  let base = {}, at = 0, n = 0, wait = [], state = {};
  const show = () => { const old = state; state = wait.reduce((s, w) => patch(s, w.r), base); const d = diff(old, state); if (d.length) change(state, d); };
  return {
    get state() { return state; }, get waiting() { return wait.length; },
    save(next) { const r = diff(state, next).map(({ o, b, ...q }) => (o !== undefined && q.v === undefined ? { ...q, o: 1 } : q)); if (r.length) { state = next; const w = { c: me, i: ++n, r }; wait.push(w); send(JSON.stringify(w)); } },
    receive(text) {
      const m = JSON.parse(text);
      if (m.state) { if (m.s <= at) return; base = m.state; at = m.s; wait = wait.filter((w) => w.i > (m.seen[me] ?? 0)); return show(); }
      if (m.s <= at) return;
      if (m.s > at + 1) return send(JSON.stringify({ from: at }));
      at++; base = patch(base, m.r);
      if (m.c === me) wait.shift();
      show();
    },
    /** Call when joining, after a reconnect, and now and then. */
    ask() { send(JSON.stringify({ from: at })); for (const w of wait) send(JSON.stringify(w)); },
  };
};

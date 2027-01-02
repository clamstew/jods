import { flush } from "../core/store/engine";
import { all, forget, gone, inside, isEnd, later, same, shared, type Op, type Recorder, type Side } from "./changes";
import type { Link } from "./index";
import { read, text, type Message } from "./message";

/** Nobody is the server here: each side has all, and tells it to who says hello. */
export const equal = (link: Link, r: Recorder): (() => void) => {
  if (r.o) throw Error("[jods] First persist(), then serve(): otherwise what is saved comes too late.");
  let told = 0, server: any; // server: what is saved there is from one. So it stays there what that has decided, also when it starts and nobody comes
  // What came from other tabs up to `r.h` is not in here. So this does not say that it has all of that
  const post = (m: Message, from = Math.max(told, r.h)): void => {
    link.postMessage!(text({ ...m, of: r.root.o![1], from, at: r.at, to: Math.max(r.at, r.h), ahead: r.ahead, out: r.x[0] ? r.x : undefined }));
    told = r.at;
  };
  const isServer = () => r.o || server;
  const done = (ops?: Op[]) => (isServer() ? [...r.n].filter(([who]) => !ops || ops.some((op) => op[1] === who)) : undefined);
  // What was in something that is gone leaves the device. Not the file of a server: somebody can take it back. And not what a server still has to hear of
  const whole = (hi?: 1): void => {
    const ops = all(r.root, isServer() ? undefined : shared(r) ? r.wait : 1), wait = shared(r) ? [...r.wait] : ops.filter((op) => r.wait.has(op));
    post({ hi, all: 1, sure: [...ops.filter((op) => !r.wait.has(op)), ...r.u], ops: wait, done: done() }, r.f);
  };
  const side: Side = (ops, sure, again) => {
    if (again) return whole();
    const more = isServer() ? [] : inside(r, ops), known = more.filter((op) => !r.wait.has(op)), wait = more.filter((op) => r.wait.has(op));
    post(sure ? { sure: [...ops, ...known], ops: wait[0] ? wait : undefined, done: done(ops) } : { sure: known[0] ? known : undefined, ops: [...ops, ...wait] });
  };
  const hear = ({ data }: any): void => {
    const m = read(data);
    if (r.ahead == null && m.ahead != null) r.clock(m.ahead);
    r.z(m.ops);
    r.z(m.sure);
    r.z(m.out);
    server ||= m.done;
    m.done?.forEach(([who, n]) => r.n.set(who, n));
    if (m.out) { // out: refused ops. Peers drop them, and a later load does too
      const had = r.x.length;
      r.y(m.out);
      if (r.x.length > had || m.out.some((op) => same(r.place(op[2])?.o, op))) r.take([], side, true, m.out);
    }
    // What the server had before its last start may be gone there. And without a server the oldest start counts
    if (m.of! >= r.root.o![1]) {
      if (m.of !== r.root.o![1]) r.at = r.h = 0; // of what the new start of the server has, we know nothing yet
      // It says all that it knows, and that is more than we do. What else we have was deleted, and it has forgotten that already
      const only = m.all && m.at! >= Math.max(r.at, r.h) && r.at < m.from!;
      r.h = Math.max(r.h, m.to || m.at || 0);
      // Do we know all that the server said until then? Then this is old, and what we do not know of it was deleted since. Two things in it still count:
      // that something is gone, and that the server has what we wait for. If that is not in something that is gone, we have forgotten that it is. So the server will say it
      const late = (op: Op) => isEnd(op) || (same(r.place(op[2])?.o, op) && op[2].some((_, i) => gone(r.place(op[2].slice(0, i + 1)))));
      if (m.sure) r.take(r.at && m.to! <= r.at ? m.sure.filter(late) : m.sure, side, true, [], only);
      if (only) r.f = m.from!;
      if (only || m.from! <= r.at) r.at = Math.max(r.at, m.at!);
    }
    // The server has decided about it since, or about a later one by the same tab. Another tab did not know that yet when it wrote this.
    // And before the last start of the server that tab knew that it is gone: the server can have forgotten that since
    const ends = new Map(m.of! < r.root.o![1] ? m.sure?.filter(isEnd).map((op) => [text(op[2]), op]) : []);
    if (m.ops) r.take(m.ops.filter((op) => !(op[0] <= r.n.get(op[1])! || later(ends.get(text([...op[2], true])), op))), side);
    if (m.hi) whole();
  };
  link.addEventListener("message", hear);
  link.start?.();
  forget(r);
  whole(1);
  r.sides.add(side);
  // A write is saved in the microtask after it. pagehide can come first, and the page may not run that microtask
  const hide = () => flush();
  globalThis.addEventListener?.("pagehide", hide);
  return () => {
    globalThis.removeEventListener?.("pagehide", hide);
    r.e();
    r.sides.delete(side);
    link.removeEventListener?.("message", hear);
  };
};

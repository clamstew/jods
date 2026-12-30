import { all, forget, inside, shared, type Op, type Recorder, type Side } from "./changes";
import type { Link } from "./index";
import { read, text, type Message } from "./message";

/** Nobody is the server here: each side has all, and tells it to who says hello. */
export const equal = (link: Link, r: Recorder): (() => void) => {
  if (r.host) throw Error("[jods] First persist(), then serve(): otherwise what is saved comes too late.");
  let told = 0, server: any; // server: what is saved there is from one. So it stays there what that has decided, also when it starts and nobody comes
  // What came from other tabs up to `r.heard` is not in here. So this does not say that it has all of that
  const post = (m: Message, from = Math.max(told, r.heard)): void => {
    link.postMessage!(text({ ...m, of: r.root.o![1], from, at: r.at }));
    told = r.at;
  };
  const isServer = () => r.host || server;
  const done = (ops?: Op[]) => (isServer() ? [...r.done].filter(([who]) => !ops || ops.some((op) => op[1] === who)) : undefined);
  // What was in something that is gone leaves the device. Not the file of a server: somebody can take it back. And not what a server still has to hear of
  const whole = (hi?: 1): void => {
    const ops = all(r.root, isServer() ? undefined : 1), wait = shared(r) ? [...r.wait] : ops.filter((op) => r.wait.has(op));
    post({ hi, all: 1, sure: [...ops.filter((op) => !r.wait.has(op)), ...r.under], ops: wait, done: done() }, 0);
  };
  const side: Side = (ops, sure, again) => {
    if (again) return whole();
    const more = isServer() ? [] : inside(r, ops), known = more.filter((op) => !r.wait.has(op)), wait = more.filter((op) => r.wait.has(op));
    post(sure ? { sure: [...ops, ...known], ops: wait[0] ? wait : undefined, done: done(ops) } : { sure: known[0] ? known : undefined, ops: [...ops, ...wait] });
  };
  const hear = ({ data }: any): void => {
    const m = read(data);
    r.heard = Math.max(r.heard, m.at || 0);
    server ||= m.done;
    m.done?.forEach(([who, n]) => r.done.set(who, n));
    // What the server had before its last start may be gone there. And without a server the oldest start counts
    if (m.of! >= r.root.o![1]) {
      if (m.of !== r.root.o![1]) r.at = 0; // of what the new start of the server has, we know nothing yet
      if (m.sure) r.take(m.sure, side, true);
      if (m.from! <= r.at) r.at = Math.max(r.at, m.at!);
    }
    // The server has decided about it since, or about a later one by the same tab. Another tab did not know that yet when it wrote this
    if (m.ops) r.take(m.ops.filter(([n, who]) => !(n <= r.done.get(who)!)), side);
    if (m.hi) whole();
  };
  link.addEventListener("message", hear);
  link.start?.();
  forget(r, isServer() ? undefined : 999);
  whole(1);
  r.sides.add(side);
  return () => {
    r.sides.delete(side);
    link.removeEventListener?.("message", hear);
  };
};

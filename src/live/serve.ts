import type { Store } from "../core/store";
import { all, gone, idOf, inside, record, same, type Op, type Recorder, type Side } from "./changes";
import type { Link } from "./index";
import { read, text, type Message } from "./message";

export interface ServeOptions {
  /**
   * May this person write that? `path` is for example `["tasks", 7, "title"]`, 7 is the id. `value` is `undefined` if it is deleted.
   * It has to answer at once. A Promise or an error counts as no.
   */
  canWrite?: (path: (string | number)[], value: any) => boolean;
  /** Hears of an error in `canWrite`, and of a message that is none of ours. If you do not say, it goes to the console. */
  onError?: (error: unknown) => void;
}

interface Host {
  at: number; // counts all changes
  seq: WeakMap<Op, number>; // which change had which number
}
const hosts = new WeakMap<Recorder, Host>();
const host = (r: Recorder) => {
  let h = hosts.get(r)!;
  if (!h) {
    r.clock(0); // it is ours
    // Pages take the content of the server for theirs. That of its last start counts, so the number has to be higher than all before.
    // Than that of the start before too: if the clock of a page is ahead, two starts in a short time would get the same one
    const was = r.root.o![1], at = Math.max(Date.now(), r.count + 1, was[0] === " " ? 0 : parseInt(was, 36) + 1), seq = new WeakMap<Op, number>();
    hosts.set(r, (h = { at, seq }));
    r.host = true;
    r.wait.clear();
    for (const [who, n] of r.done) if (n < Date.now() - 30 * 864e5) r.done.delete(who);
    r.root.o = [0, at.toString(36), [], r.root.o![3]];
    r.tell([], undefined, true, true); // for the file
    const { tell } = r, count = (ops: Op[]) => ops.forEach((op) => seq.set(op, ++h.at));
    r.tell = (ops, from, ...rest) => {
      // All in one message: who gets it says from then on that it knows all up to its number. And what is there again is on every device with all that is in it
      const more = inside(r, ops);
      count(ops);
      count(more);
      tell([...ops, ...more], from, ...rest);
      if (more[0] && r.sides.has(from!)) from!(more); // who told us may not know all of that either
    };
  }
  return h;
};
/**
 * The number of a change here. One from the future would win until then: the clock of that page is wrong. It was made now, and on top of
 * what we have, so its number is higher than all of these. A second tab can bring the same change again, much later too, and after a new
 * start of the server. So `r.done` says up to where we have the changes of that page, and it goes into the file with them.
 * One of now is new in any case: another page can use that name.
 */
const right = (r: Recorder, [n, who]: Op, now: number): number | undefined => {
  const had = n <= r.done.get(who)!;
  if (n <= now + 6e4) return had && n < now - 6e4 ? undefined : n;
  if (had) return;
  r.done.delete(who);
  if (r.done.set(who, n).size > 999) r.done.delete(r.done.keys().next().value!); // the oldest one
  return Math.max(now, r.count + 1e-3);
};
const word = (v: any) => (typeof v === "string" ? v !== "__proto__" : Number.isFinite(v));
/** Are there more levels in it than this? */
const deeper = (v: any, left: number): boolean => v && typeof v === "object" && (left < 1 || Object.values(v).some((x) => deeper(x, left - 1)));
/** What comes from a page can be anything. */
const valid = (op: any): boolean => {
  if (!Array.isArray(op) || !Array.isArray(op[2]) || !op[2].length || op[2].length > 99) return false;
  const [n, who, path, value, position] = op, end = path.at(-1), way = end === true || end === null ? path.slice(0, -1) : path, step = way.at(-1), row = Array.isArray(step);
  return typeof n === "number" && n > 0 && n < 1e15 && typeof who === "string" && typeof way[0] === "string" && way.every((s: any) => word(Array.isArray(s) && s.length === 1 ? s[0] : s)) &&
    (end === true ? value === 0 || value === 1 : end === null ? row && typeof value === "number" : value !== undefined && (!row || (idOf(value) === step[0] && typeof position === "number")));
};

/**
 * The server for one page: `server.on("connection", (socket) => serve(board, socket))`. What is in `board` counts, and the
 * server can change it like everybody else.
 */
export function serve(store: Store<any>, socket: Link, { canWrite, onError = console.error }: ServeOptions = {}): () => void {
  const r = record(store), h = host(r);
  let most = 4e6;
  const send = (m: Message): void => {
    const data = text({ ...m, at: h.at, now: Date.now() });
    // A browser can stop a page in the background, and then it reads nothing. What waits for it would fill the memory here. It comes again when it wakes up
    if (socket.bufferedAmount! > most) return end(), socket.close?.();
    most = Math.max(most, 4 * data.length);
    try {
      if (socket.readyState === undefined || socket.readyState === 1) socket.send!(data);
    } catch (e) {
      end(); // one that cannot be reached must not end the server for all
      onError(e);
    }
  };
  // While we take in what this page says, it hears of the others with the answer. Before that, `at` would say that it knows what became of its own
  let said: Op[] | undefined;
  const side: Side = (ops) => void (said ? (said = said.concat(ops)) : send({ ops }));
  const asked = new Set<string>();
  const may = (op: any): any => {
    if (!valid(op) || deeper(op[3], 99 - op[2].length) || !r.fits(op[2])) return false; // all that works on the data goes down level by level
    const path = op[2].filter((s: any) => s !== true && s !== null).flat(), end = op[2].at(-1);
    // That it is there, or where it stands: a page says this once for each place. canWrite() gets all that is in it, and that can be a long list
    if ((end === true || end === null) && asked.size === asked.add(text(op[2])).size) return;
    try {
      const yes: any = !canWrite || canWrite(path, end === true && !op[3] ? undefined : r.value(op));
      if (yes?.then) throw Error("[jods] canWrite() has to answer at once. A Promise counts as no.");
      return yes;
    } catch (e) {
      onError(e); // One wrong message must not end the server for all
    }
  };
  /** Another tab can have brought this one before. Then we have it, with this number, also if there is no such thing any more by now. */
  const known = (op: any): number | undefined => {
    const o = valid(op) ? r.place(op[2])?.o : undefined;
    return o && o[1] === op[1] && (o[0] === op[0] || (op[0] <= r.done.get(op[1])! && text(o[3]) === text(op[3]))) ? o[0] : undefined;
  };
  const hear = ({ data }: any): void => {
    let m: Message, ops: any[];
    const no = new Set<number>(), fix = new Map<number, number>(), now = Date.now();
    try {
      m = read(data);
      ops = [...(m.ops || [])];
    } catch (e) {
      onError(e); // that is none of our pages
      return end(), socket.close?.();
    }
    said = [];
    asked.clear();
    r.take((function* () {
      // One after the other: a change can be inside of something that came just before. After a reload they can be in another order
      for (const [i, op] of [...ops.entries()].sort(([, a], [, b]) => a?.[0] - b?.[0])) {
        const n = known(op) || (may(op) && right(r, op, now));
        if (!n) {
          no.add(i);
          continue;
        }
        if (n !== op[0]) fix.set(i, (op[0] = n));
        yield op;
      }
    })(), side);
    const back = new Set<Op>(said), looked = new Set<any>(), add = (op: Op) => back.add(op);
    said = undefined;
    ops.forEach((op, i) => {
      if (!valid(op)) return;
      const path: any[] = op[2], way = path.map((_, k) => r.place(path.slice(0, k + 1))), last = way.at(-1);
      // It is gone, or in something that is gone: that page may have forgotten that
      way.forEach((p) => gone(p) && all(p, 1).forEach(add));
      if (!same(last?.o, op)) no.add(i); // not taken, or something else is later
      else if (!fix.has(i)) return;
      if (way.some(gone)) return; // who comes now does not hear what was in there either
      const of = path.at(-1) === true ? way.at(-2) : last; // of a row that stays, that page may not know any more what is in it
      way.forEach((p) => p?.o && add(p.o));
      if (!looked.has(of)) all(of, 1).forEach(add);
      looked.add(of);
    });
    if (m.hi === undefined) return send({ ok: 1, no: no.size ? [...no] : undefined, fix: fix.size ? [...fix] : undefined, ops: [...back] });
    send({ ok: 1, hi: 1, ops: all(r.root, 1).filter((op) => m.hi !== r.root.o![1] || h.seq.get(op)! > m.at!) });
    r.sides.add(side);
  };
  const end = (): void => {
    r.sides.delete(side);
    socket.removeEventListener?.("message", hear);
  };
  socket.addEventListener("message", hear);
  socket.addEventListener("close", end);
  return end;
}

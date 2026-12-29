import { all, gone, newest, record, same, type Op, type Place, type Recorder, type Side } from "./changes";
import { read, text, type Link, type Message } from "./index";

export interface ServeOptions {
  /** May this person write that? `path` is for example `["tasks", 7, "title"]`, 7 is the id. `value` is `undefined` if it is deleted. */
  canWrite?: (path: (string | number)[], value: any) => boolean;
  onError?: (error: unknown) => void;
}

/** at: counts all changes. seq: which change had which number. */
const hosts = new WeakMap<Recorder, { at: number; seq: WeakMap<Op, number> }>();
const host = (r: Recorder) => {
  let h = hosts.get(r)!;
  if (!h) {
    // Pages take the content of the server for theirs. That of its last start counts, so the number has to be higher than before
    const from = Math.max(Date.now(), newest(r.root) + 1), seq = new WeakMap<Op, number>();
    hosts.set(r, (h = { at: from, seq }));
    r.host = true;
    r.wait.clear();
    r.root.o = [0, from.toString(36), [], r.root.o![3]];
    r.sides.add((ops) => ops.forEach((op) => seq.set(op, ++h.at)));
  }
  return h;
};
/** What a new page has to know: all changes, but not what was inside of something that is gone. */
const shown = (p: Place): Op[] => (gone(p) ? [p.c!.get(true)!.o!] : [...(p.o ? [p.o] : []), ...[...(p.c?.values() || []), ...(p.r?.values() || [])].flatMap(shown)]);
const word = (v: any) => (typeof v === "string" ? v !== "__proto__" : Number.isFinite(v));
/** What comes from a page can be anything. */
const valid = (op: any): boolean => {
  if (!Array.isArray(op) || !Array.isArray(op[2]) || !op[2].length) return false;
  const [n, who, path, value, position] = op, end = path.at(-1), way = end === true || end === null ? path.slice(0, -1) : path, step = way.at(-1), row = Array.isArray(step);
  return n > 0 && n < 1e15 && typeof who === "string" && typeof way[0] === "string" && way.every((s: any) => word(Array.isArray(s) && s.length === 1 ? s[0] : s)) &&
    (end === true ? value === 0 || value === 1 : end === null ? row && typeof value === "number" : value !== undefined && (!row || (value?.id === step[0] && typeof position === "number")));
};

/**
 * The server for one page: `server.on("connection", (socket) => serve(socket, board))`. What is in `board` counts, and the
 * server can change it like everybody else.
 */
export function serve(socket: Link, store: any, { canWrite, onError = console.error }: ServeOptions = {}): () => void {
  const r = record(store), h = host(r);
  const send = (m: Message): void => {
    if (socket.readyState === undefined || socket.readyState === 1) socket.send!(text({ ...m, at: h.at }));
  };
  const side: Side = (ops) => send({ ops });
  const may = (op: any): any => {
    if (!valid(op) || !r.fits(op[2])) return false;
    const path = op[2].filter((s: any) => s !== true && s !== null).flat();
    return !canWrite || canWrite(path, op[2].at(-1) === true && !op[3] ? undefined : r.value(op));
  };
  const hear = ({ data }: any): void => {
    let m: Message, ops: any[], no = new Set<number>();
    try {
      m = read(data);
      ops = [...(m.ops || [])];
    } catch (e) {
      onError(e); // that is none of our pages
      return end(), socket.close?.();
    }
    r.take((function* () {
      // One after the other: a change can be inside of something that came just before
      for (const [i, op] of ops.entries()) {
        const now = Date.now();
        if (!may(op)) no.add(i);
        else yield op[0] < now + 6e4 ? op : [now, ...op.slice(1)]; // from tomorrow: that would win until then
      }
    })(), side);
    const back = ops.flatMap((op, i) => {
      if (!valid(op)) return [];
      const path: any[] = op[2], at = r.place(path);
      // It is there again. Not everybody knows what was in it
      if (op[3] && path.at(-1) === true && !no.has(i)) r.tell(all(r.place(path.slice(0, -1))));
      if (same(at?.o, op)) return [];
      // Not taken, or something else is later: then this side has to know what
      no.add(i);
      const around = path.slice(1).map((_, k) => r.place(path.slice(0, k + 1))?.o);
      return [...(around.filter((x) => x) as Op[]), ...all(at)];
    });
    if (m.hi === undefined) return send({ ok: 1, no: no.size ? [...no] : undefined, ops: back });
    send({ ok: 1, now: Date.now(), ops: shown(r.root).filter((op) => m.hi !== r.root.o![1] || h.seq.get(op)! > m.at!) });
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

/**
 * One store for many people: `sync("/board", board)` on the page, `serve(socket, board)` from `jods/live/server` on the server.
 *
 * Everybody changes the store at once and waits for nobody. In the end all have the same. What was changed without a
 * connection arrives later, and `saved("board")` keeps it on the device until then. Undo takes back only what was done here.
 */
import { createStore, G } from "../core/store/engine";
import { all, record, type Op, type Recorder, type Side } from "./changes";
export { saved } from "./saved";

/** The other side, as text: a `WebSocket`, or with `postMessage` a `BroadcastChannel`, a `MessagePort` or a place to save. */
export interface Link {
  /** To a server. */
  send?: (text: string) => void;
  /** To somebody who is no server: all sides are equal. */
  postMessage?: (text: any) => void;
  addEventListener: (type: "message" | "open" | "close", fn: (event: any) => void) => void;
  removeEventListener?: (type: "message" | "open" | "close", fn: (event: any) => void) => void;
  readyState?: number | string;
  close?: () => void;
}
/** Ends it. Subscribers and `render()` can follow both values. */
export interface Stop {
  (): void;
  /** Is there a connection? */
  readonly open: boolean;
  /** How many changes are not with the server yet. */
  readonly waiting: number;
}
/**
 * hi: says hello. A page says which start of the server it knows, and all up to which number.
 * all: here is everything. ops: changes. sure: those that the server has, of: since this start. at: who knew all up to the number `from` and got this, knows all up to here.
 * now: the time of the server. done: in its file, see `right()` there.
 * ok: the oldest message without an answer has arrived. no: but not these of its changes. fix: and these have another number.
 */
export interface Message { hi?: string | 1; all?: 1; ops?: Op[]; sure?: Op[]; of?: string; from?: number; at?: number; now?: number; ok?: 1; no?: number[]; fix?: [index: number, n: number][]; done?: [who: string, n: number][]; }

export const text = JSON.stringify;
export const read = (data: any): Message => JSON.parse(data, (k, v) => (k === "__proto__" ? undefined : v));

/**
 * Shares a store. `to` is the address of a server that uses `serve()`, or a function that opens the connection. It is opened
 * again when it ends. Or it is `saved("key")`, or a channel to other tabs, windows and workers.
 */
export function sync(to: string | Link | (() => Link), store: any): Stop {
  const r = record(store), link = to as Link;
  if (!link.postMessage) return page(typeof to === "string" ? () => new WebSocket(new URL(to, globalThis.location?.href).href.replace(/^http/, "ws")) : typeof to === "function" ? to : () => link, r);
  if (r.host) throw Error("[jods] First sync(), then serve(): otherwise what is saved comes too late.");
  return equal(link, r);
}

const stop = (state: any, end: () => void): Stop =>
  Object.defineProperties(end, { open: { get: () => state.open }, waiting: { get: () => state.waiting } }) as Stop;

/** Nobody is the server here: each side has all, and tells it to who says hello. */
const equal = (link: Link, r: Recorder): Stop => {
  let told = 0;
  // What came from other tabs up to `r.heard` is not in here. So this does not say that it has all of that
  const post = (m: Message, from = Math.max(told, r.heard)): void => {
    link.postMessage!(text({ ...m, of: r.root.o![1], from, at: r.at }));
    told = r.at;
  };
  const done = (ops?: Op[]) => (r.host ? [...r.done].filter(([who]) => !ops || ops.some((op) => op[1] === who)) : undefined);
  const whole = (hi?: 1): void => post({ hi, all: 1, sure: [...all(r.root).filter((op) => !r.wait.has(op)), ...r.under], ops: [...r.wait], done: done() }, 0);
  const side: Side = (ops, sure, again) => (again ? whole() : post(sure ? { sure: ops, done: done(ops) } : { ops }));
  const hear = ({ data }: any): void => {
    const m = read(data);
    r.heard = Math.max(r.heard, m.at || 0);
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
  whole(1);
  r.sides.add(side);
  return stop({ open: true, waiting: 0 }, () => {
    r.sides.delete(side);
    link.removeEventListener?.("message", hear);
  });
};

/** The other side is a server. */
const page = (connect: () => Link, r: Recorder): Stop => {
  const state = createStore({ open: false, waiting: 0 });
  // flying: what the server was told, and did not answer yet. old: the oldest of it when we looked last
  // start: which start of the server this connection is about
  let link: Link | undefined, flying: Op[][] = [], old: any, pause = 500, timer: any, start: string;
  const send = (ops: Op[]): void => {
    flying.push(ops);
    link!.send!(text({ ops }));
  };
  const count = () => void (state.waiting = r.wait.size);
  const side: Side = (ops, sure) => {
    if (state.open && !sure) send(ops);
    if (!sure) G.live?.sent(ops);
    count();
  };
  const lost = (): void => {
    const last = link;
    link = undefined;
    state.open = false;
    flying = [];
    clearTimeout(timer);
    timer = setTimeout(dial, pause * (0.5 + Math.random()));
    pause = Math.min(pause * 2, 5e3); // so at most 7.5 seconds after the server is back
    last?.close?.();
  };
  const dial = (): void => {
    clearTimeout(timer);
    const own = (link = connect()), hello = () => own.send!(text({ hi: (start = r.root.o![1]), at: r.at }));
    flying = [[]];
    own.addEventListener("message", ({ data }) => {
      if (link !== own) return;
      // The server started again, and another tab has told us already. What still comes from the start before does not count
      const m = read(data), first = m.ops![0], name = first && !first[2].length ? first[1] : start;
      if (r.root.o![1] !== start && r.root.o![1] !== name) return lost();
      start = name;
      const sent = (m.ok && flying.shift()) || [], done = (i: number) => (r.done.set(sent[i][1], sent[i][0]), sent[i]);
      const no = (m.no || []).map(done), fix = (m.fix || []).map(([i, n]) => ((done(i)[0] = n), sent[i]));
      r.at = m.at!;
      r.count = Math.max(r.count, m.now!);
      r.take([...sent.filter((op) => !no.includes(op)), ...m.ops!], side, true, [...no, ...fix]);
      if (no[0]) G.live?.refused(no, (path) => r.place(path)?.o);
      if (m.hi) {
        pause = 500;
        state.open = true;
        if (r.wait.size) send([...r.wait]);
      }
      count();
    });
    own.addEventListener("close", () => link === own && lost());
    if (own.readyState) hello();
    else own.addEventListener("open", hello);
  };
  // A connection can be dead for minutes before anybody says so, for example in a tunnel. So ask now and then
  const beat = setInterval(() => {
    if (flying[0] && flying[0] === old) return lost();
    if (state.open && !flying[0]) send([]);
    old = flying[0];
  }, 15e3);
  const online = () => state.open || (link && lost(), dial());
  globalThis.addEventListener?.("online", online);
  dial();
  r.sides.add(side);
  count();
  return stop(state, () => {
    r.sides.delete(side);
    globalThis.removeEventListener?.("online", online);
    clearInterval(beat);
    lost();
    clearTimeout(timer);
  });
};

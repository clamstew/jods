import { isObject, onChange, replace, snap } from "./core.ts";

// Every field is a register that remembers who wrote it and when. The later
// write wins, and the peer id breaks ties. Peers that got the same writes, in
// any order and any number of times, therefore hold the same state.
// Rows in a list are named by id, so "row 3" never means two things.

type Key = string | number;
type Value =
  | { v: unknown } // a plain value, or a list whose rows have no ids
  | { o: 1 } // an object: its fields are registers of their own
  | { l: 1 } // a list of rows with ids
  | { at: number } // a row in the list above it, and where
  | { x: 1 }; // removed
interface Register {
  is: Value;
  clock: number;
  peer: string;
  kids: Map<Key, Register>;
  up?: Register;
  built?: any; // the plain value, until something below changes
}
type Write = [path: Key[], is: Value, clock: number, peer: string];
interface Message {
  peer: string;
  writes?: Write[];
  after?: number; // the sender's message before this one, so a gap shows
  to?: string; // a reply to this peer, with everything it had not seen
  seen?: Record<string, number>; // what the sender has from each peer
  start?: string; // the state before any write, in case the peers began differently
  ask?: 1 | 2; // 1: send me what I miss; 2: and ask me the same
}

export interface Channel {
  send(data: string): void;
  addEventListener(type: "message" | "open", fn: (event: any) => void): void;
  removeEventListener(type: "message" | "open", fn: (event: any) => void): void;
}

const GONE: Value = { x: 1 };
const same = (a: Value, b: Value) => JSON.stringify(a) === JSON.stringify(b);
const hasIds = (list: any[]) =>
  list.every((row) => isObject(row) && !Array.isArray(row) && row.id != null) &&
  new Set(list.map((row) => row.id)).size === list.length;
const register = (up?: Register): Register => ({ is: GONE, clock: -1, peer: "", kids: new Map(), up });
const pos = (r?: Register): number => (r && "at" in r.is ? r.is.at : NaN);

export function sync<T extends object>(
  state: T,
  channel: Channel,
  {
    wait = 50,
    only,
    onError = console.error as (err: unknown) => void,
    peer = Math.random().toString(36).slice(2),
  }: {
    wait?: number;
    only?: (keyof T & string)[]; // the keys to send and accept
    onError?: (err: unknown) => void;
    peer?: string;
  } = {}
): () => void {
  const root = register();
  root.is = { o: 1 };
  const seen: Record<string, number> = {}; // the last write we have from each peer
  let clock = 0;
  let sent = 0; // the clock of our last message
  let last: any; // the state the registers describe
  let out: Write[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;

  const child = (r: Register, key: Key) => {
    let kid = r.kids.get(key);
    if (!kid) r.kids.set(key, (kid = register(r)));
    return kid;
  };
  const put = (r: Register, is: Value, at: number, by: string) => {
    Object.assign(r, { is, clock: at, peer: by });
    for (let up: Register | undefined = r; up; up = up.up) up.built = undefined;
  };
  const set = (r: Register, path: Key[], is: Value) => {
    if (r.clock >= 0 && same(r.is, is)) return;
    put(r, is, clock, clock ? peer : "");
    if (clock) out.push([path, is, clock, peer]);
  };

  /** Record what differs between a value and its registers. */
  const scan = (r: Register, path: Key[], value: any, old: any, row?: boolean): void => {
    if (value === old && r.clock >= 0) return;
    if (value === undefined) return set(r, path, GONE);
    const list = Array.isArray(value);
    if (!isObject(value) || (list && !hasIds(value))) return set(r, path, { v: value });
    if (!row) set(r, path, list ? { l: 1 } : { o: 1 });
    const left = new Set(r.kids.keys());
    if (list) {
      const before = new Map(Array.isArray(old) ? old.map((o: any) => [o?.id, o]) : []);
      place(r, path, value);
      for (const v of value) {
        left.delete(v.id);
        scan(child(r, v.id), [...path, v.id], v, before.get(v.id), true);
      }
    } else
      for (const key of Object.keys(value)) {
        left.delete(key);
        scan(child(r, key), [...path, key], value[key], isObject(old) ? old[key] : undefined);
      }
    for (const key of left) set(child(r, key), [...path, key], GONE);
    r.built = value; // the store already has this object: keep it
  };

  /** Give new and moved rows a position between their neighbours. */
  const place = (r: Register, path: Key[], list: any[]) => {
    const at = (i: number) => pos(i < list.length ? r.kids.get(list[i].id) : undefined);
    let floor = 0;
    let next = 0;
    list.forEach((row, i) => {
      let here = at(i);
      if (!(here > floor) || (at(i + 1) > floor && here > at(i + 1))) {
        while (next < list.length && (next <= i || !(at(next) > floor))) next++;
        const top = at(next);
        // The first state has the same positions on every peer
        here = clock ? floor + ((top || floor + 2) - floor) * (0.3 + Math.random() * 0.4) : i + 1;
        if (!(here > floor && !(here >= top))) here = floor + 1; // no room: later rows move up
        set(child(r, row.id), [...path, row.id], { at: here });
      }
      floor = here;
    });
  };

  const build = (r: Register): any => {
    if (r.built !== undefined) return r.built;
    if ("v" in r.is) return r.is.v;
    if ("x" in r.is) return undefined;
    if ("l" in r.is)
      return (r.built = [...r.kids]
        .filter(([, kid]) => "at" in kid.is && kid.kids.get("id")?.clock! >= 0) // not yet whole: wait
        .sort(([a, x], [b, y]) => pos(x) - pos(y) || (String(a) < String(b) ? -1 : 1))
        .map(([, kid]) => build(kid)));
    const value: Record<string, any> = {};
    for (const [key, kid] of r.kids) if (!("x" in kid.is)) value[key] = build(kid);
    return (r.built = value);
  };

  const mine = (value: any) => (only ? Object.fromEntries(only.map((key) => [key, value[key]])) : value);

  /** Bring the registers up to date with this tab's own edits. */
  const collect = () => {
    const now = snap(state);
    if (now === last) return;
    clock++;
    scan(root, [], mine(now), last && mine(last));
    last = now;
  };
  const post = (message: Omit<Message, "peer">) => channel.send(JSON.stringify({ peer, ...message }));
  const flush = () => {
    clearTimeout(timer);
    timer = undefined;
    try {
      collect();
      if (!out.length) return;
      post({ writes: out, after: sent });
      sent = clock;
      out = [];
    } catch (err) {
      onError(err); // `out` is kept for the next try, or for the next "open"
    }
  };
  const all = (want: (r: Register) => boolean, r = root, path: Key[] = [], found: Write[] = []) => {
    if (r !== root && r.clock >= 0 && want(r)) found.push([path, r.is, r.clock, r.peer]);
    r.kids.forEach((kid, key) => all(want, kid, [...path, key], found));
    return found;
  };
  const start = () => JSON.stringify(all((r) => !r.clock).map(([path, is]) => [path, is]));

  const receive = ({ data }: { data: string }) => {
    try {
      const message: Message = JSON.parse(data);
      if (message.peer === peer) return;
      collect();
      const { writes, after, seen: has = {}, ask: asks } = message;
      if (writes) {
        for (const [path, is, at, by] of writes) {
          if (!path.length || path.includes("__proto__") || (only && !only.includes(path[0] as any))) continue;
          const r = path.reduce(child, root);
          clock = Math.max(clock, at);
          const newer = at - r.clock || (by > r.peer ? 1 : by < r.peer ? -1 : JSON.stringify(is) > JSON.stringify(r.is) ? 1 : 0);
          if (newer > 0) put(r, is, at, by);
        }
        const next = only ? { ...last, ...build(root) } : build(root);
        if (next !== last) replace(state, next, "sync");
        last = snap(state);
      }
      if (after !== undefined) {
        if (after > (seen[message.peer] ?? 0)) ask(1); // we missed one
        else seen[message.peer] = Math.max(...writes!.map((write) => write[2]));
      }
      // This peer sent all it has, so what it has seen, we have seen
      if (message.to === peer)
        for (const by in has) seen[by] = Math.max(seen[by] ?? 0, has[by]);
      if (asks) {
        const other = message.start !== start();
        post({
          to: message.peer,
          seen: known(),
          writes: all((r) => (r.clock ? r.clock > (has[r.peer] ?? 0) : other)),
        });
        if (asks > 1) ask(1);
      }
    } catch (err) {
      onError(err);
    }
  };
  const known = () => ({ ...seen, [peer]: clock });
  const ask = (ask: 1 | 2) => post({ ask, seen: known(), start: start() });
  const open = () => {
    try {
      flush();
      ask(2);
    } catch (err) {
      onError(err);
    }
  };

  last = snap(state);
  scan(root, [], mine(last), undefined);
  const off = onChange(state, (_next, _prev, origin) => {
    if (origin !== "sync") timer ??= setTimeout(flush, wait);
  });
  channel.addEventListener("message", receive);
  channel.addEventListener("open", open);
  open();
  return () => {
    flush();
    off();
    channel.removeEventListener("message", receive);
    channel.removeEventListener("open", open);
  };
}

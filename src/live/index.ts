// Stores that follow each other, and always end with the same data, in whatever order messages arrive.
// Every change is written down as [number, who, path, value], and numbers only go up. The data is what all changes
// give when they are made in this order, one after the other. So of two changes to one place the later one stays.
import { json } from "../json";
import { onUpdate } from "../life-cycle/on-update";
import { isComputed } from "../core/computed-value";
import { bare, NODE } from "../core/store/engine";
import { bad, shape } from "../persist/web-storage";

/**
 * Without a value it is deleted. In a path, `[7]` is the item with the id 7. A new one comes with its position in the list,
 * a number between those of its neighbors. `[7, 0]` is a new position for it.
 */
type Op = [n: number, who: string, path: any[], value?: any, position?: number];
/** o: the last change of this place. c: places inside. What is inside was changed later, or it would not be there. */
interface Place { o?: Op; c: Map<string, Place>; }

export interface Link {
  send?: (text: string) => void;
  postMessage?: (text: any) => void;
  addEventListener: (type: any, fn: (event: any) => void) => void;
  removeEventListener: (type: any, fn: (event: any) => void) => void;
  readyState?: number | string;
}
export interface LiveOptions {
  /** Collects changes for this long, then sends them together. 100 by default. */
  throttleMs?: number;
  /** For a server: what is in this store at the start counts for everybody. */
  source?: boolean;
  /**
   * May this go out, or come in? `path` is for example ["tasks", [7], "done"]. It is asked for everything inside a new value
   * too, and what it refuses is left out. So (path) => !path.includes("password") keeps every password here.
   */
  check?: (path: any[], value: any, incoming: boolean) => unknown;
  onError?: (error: any) => void;
}

const text = JSON.stringify;
/** Was `a` made after `b`? */
const later = (a: any, b: any): any => a && (!b || a[0] > b[0] || (a[0] == b[0] && a[1] > b[1]));
const known = new WeakMap<any[], Map<any, number> | 0>();
/** Which id is where, if every item of this list has one of its own */
const names = (l: any): Map<any, number> | 0 | undefined => {
  if (!(shape(l) > 1)) return;
  let m = known.get(l);
  if (m == null) {
    m = new Map(l.map((x: any, i: number) => [x?.id ?? l, i]));
    known.set(l, m.size < l.length || m.has(l) ? (m = 0) : m);
  }
  return m;
};
const at = (l: any[], [id]: any) => l.findIndex((x) => x?.id === id);
const all = (p: Place): Op[] => [...(p.o ? [p.o] : []), ...[...p.c.values()].flatMap(all)];

const isOpen = (link: Link) => [1, "open", undefined].includes(link.readyState as any);
const shares = new WeakMap<object, (link: Link, options: LiveOptions) => () => void>();

/**
 * Keeps a store the same on all sides of `link`. A store can have many links: what comes in through one goes out through
 * the others. So this is a whole server: `server.on("connection", (socket) => sync(socket, board, { source: true }))`
 * A file is a link too: `send` adds a line to it, and it gives its lines back when somebody listens. A server with one
 * can fall over at any time.
 */
export function sync(link: Link, store: any, options: LiveOptions = {}): () => void {
  let join = shares.get(store);
  if (!join) shares.set(store, (join = share(store)));
  return join(link, options);
}

const share = (store: any) => {
  const who = Math.random().toString(36).slice(2), root: Place = { c: new Map() }, first = json(store);
  const links = new Map<Link, (ops: Op[], hi?: number) => void>();
  let last = first, count = 0, queue: Op[] = [], timer: any, wait: number | undefined;

  /** The place at `path`, what the last change of all of it put there, what is there now, and that last change */
  const find = (path: any[]): [Place, any, any, Op?] => {
    let p = root, v: any = first, l = store, o: Op | undefined;
    for (const step of path) {
      const m = names(v), k = text(step);
      // Nothing if the path says "the item with this id", but it is no list with ids, or the other way round
      l = shape(l) && !m == !shape(step) ? l[m ? at(bare(l), step) : step] : 0;
      p = p.c.get(k) || (p.c.set(k, (p = { c: new Map() })), p);
      v = p.o ? (o = p.o)[3] : m ? v[m.get(step[0])!] : v?.[step];
    }
    return [p, v, l, o];
  };
  /** Tells where an item of this list stands. Can be compared with later(). Two at one position stand in the order of their ids */
  const ranks = (p: Place, v: any) => (x: any): [position: number, id: string] => {
    const id = text([x.id]), made = p.c.get(id)?.o, moved = p.c.get(text([x.id, 0]))?.o;
    return [later(moved, made) ? moved![3] : made ? made[4] : (names(v) as any).get(x.id), id];
  };

  const add = (path: any[], value?: any, position?: number): void => {
    const [p] = find(path);
    p.c.clear();
    p.o = [(count = Math.max(count + 1, Date.now())), who, path];
    if (value !== undefined) p.o[3] = value;
    if (position != null) p.o[4] = position;
    queue.push(p.o);
  };
  /** Writes down all that is different in `b` */
  const compare = (a: any, b: any, path: any[]): void => {
    if (Object.is(a, b)) return;
    const type = shape(b), [p, v, l] = find(path), named = names(v);
    if (!type || type != shape(a) || (type > 1 && (named ? !names(b) : a.length != b.length))) add(path, b);
    else if (named) {
      const was = names(a) as Map<any, number>, is = names(b) as Map<any, number>, rank = ranks(p, v);
      const old = b.filter((x: any) => was.has(x.id)), stay = new Set(old), ends: any[] = [];
      old.forEach((x: any) => compare(a[was.get(x.id)!], x, [...path, [x.id]]));
      was.forEach((_, id) => is.has(id) || add([...path, [id]]));
      if (a.filter((x: any) => is.has(x.id)).some((x: any, i: number) => x.id !== old[i].id)) {
        // The longest row of items that stand in the right order stays. The others get a new position between them
        for (const x of old) {
          const r = rank(x);
          let k = ends.length;
          while (k && later(ends[k - 1].r, r)) k--;
          ends[k] = { x, r, before: ends[k - 1] };
        }
        stay.clear();
        for (let e = ends.at(-1); e; e = e.before) stay.add(e.x);
      }
      let low: any, run: any[] = [], tight: any;
      const put = (x: any, to: number) => (was.has(x.id) ? add([...path, [x.id, 0]], to) : add([...path, [x.id]], x, to));
      for (const x of [...b, 0]) {
        if (x && !stay.has(x)) run.push(x);
        else {
          if (run[0]) {
            const n = run.length + 1, from = low ? rank(low)[0] : x ? rank(x)[0] - n : -1, to = x ? rank(x)[0] : from + n;
            run.forEach((x, k) => {
              const at = from + ((to - from) * (k + 1)) / n;
              if (at <= from || at >= to) tight = 1;
              put(x, at);
            });
          }
          run = [];
          low = x;
        }
      }
      if (tight) b.forEach(put);
    } else {
      for (const k in b) if (!isComputed(bare(l)?.[k])) compare(a[k], b[k], [...path, type > 1 ? +k : k]);
      for (const k in a) if (!(k in b)) add([...path, k]);
    }
  };
  const collect = (): void => {
    const now = json(store);
    compare(last, now, []);
    last = now;
  };

  /** Makes one change in the store */
  const write = ([, , path, value]: Op): void => {
    const step = path.at(-1), [p, v, l] = find(path.slice(0, -1)), raw = bare(l), item = shape(step);
    let x = value && JSON.parse(text(value));
    if (!shape(l) || !names(v) != !item || isComputed(raw[step])) return;
    if (item) {
      const i = at(raw, step), rank = ranks(p, v);
      if (step[1] === 0) x = raw[i];
      if (i >= 0) l.splice(i, 1);
      if (!x) return;
      let k = l.length;
      while (k && later(rank(raw[k - 1]), rank(x))) k--;
      l.splice(k, 0, x);
    } else if (typeof step == "string" ? shape(l) < 2 : step < l.length) {
      if (value === undefined) delete l[step];
      else l[step] = x;
    }
  };
  /** Takes in a change from another side. Was it new? */
  const take = (op: Op): any => {
    const [n, , path, value, position] = op, step = path.at(-1);
    // Numbers from tomorrow on would win for ever. A row has the id that the path says, and its position is a number
    const place = !shape(step) || (step[1] === 0 ? value : value == null || (value.id === step[0] && position));
    if (!(n > 0 && n < Date.now() + 864e5) || typeof path[0] != "string" || path.some(bad) || (place !== true && typeof place != "number")) throw Error("not a change: " + text(op));
    const [p, , , o] = find(path);
    count = Math.max(count, n);
    // This place, or something around it, was changed later, or it is known already
    if (o && !later(op, o)) return;
    // What was changed later inside is made again, the rest is history
    const again = all(p).filter((x) => later(x, op));
    p.c.clear();
    for (const x of [op, ...again]) {
      find(x[2])[0].o = x;
      write(x);
    }
    return 1;
  };

  /** What is changed while nobody is there gets its number when somebody is */
  const tell = (): void => {
    timer = 0;
    if (![...links.keys()].some(isOpen)) return;
    collect();
    const ops = queue;
    queue = [];
    links.forEach((send) => send(ops));
  };
  onUpdate(store, () => {
    timer ||= setTimeout(tell, wait);
  });

  return (link: Link, { throttleMs = 100, source, check, onError = console.error }: LiveOptions): (() => void) => {
    /** A copy without what `check` refuses inside */
    const inner = (path: any[], value: any, incoming: boolean): any => {
      const type = shape(value), named = names(value), out: any = type > 1 ? [] : {};
      for (const k in type && value) {
        const p = [...path, named ? [value[k].id] : type > 1 ? +k : k];
        out[k] = check!(p, value[k], incoming) ? inner(p, value[k], incoming) : undefined;
      }
      return !type ? value : named ? out.filter(Boolean) : out;
    };
    /** The changes that get through. Those that come in are made in the store */
    const pass = (ops: Op[], incoming: boolean): Op[] =>
      ops.flatMap((op: any) => {
        try {
          const [, , path, value] = op;
          if (check) op = check(path, value, incoming) && Object.assign([...op], 3 in op && { 3: inner(path, value, incoming) });
          return op && (!incoming || take(op)) ? [op] : [];
        } catch (e) {
          onError(e);
          return [];
        }
      });
    /** hi: 1 asks for all that the other side knows */
    const send = (ops: Op[], hi?: number): void => {
      ops = pass(ops, false);
      if ((!ops[0] && !hi) || !isOpen(link)) return; // all of it goes out when it opens
      try {
        link[link.send ? "send" : "postMessage"]!(text({ hi, ops }));
      } catch (e) {
        onError(e);
      }
    };
    const hear = (event: any): void => {
      let m: any;
      try {
        m = JSON.parse(event.data);
      } catch {}
      if (!Array.isArray(m?.ops)) return;
      collect(); // what was changed here before gets its number before
      const fresh = pass(m.ops, true);
      last = json(store);
      links.forEach((other) => other === send || other(fresh));
      if (m.hi) send(all(root));
    };
    const open = () => (tell(), send(all(root), 1));
    const node = store[NODE] || {};
    node.y = -~node.y; // jods/persist/local: a change has one path
    wait = throttleMs;
    links.set(link, send);
    link.addEventListener("message", hear); // a file gives all it has at once
    if (source)
      for (const k in last)
        if (!isComputed(bare(store)[k]) && !root.c.get(text(k))?.o) root.c.set(text(k), { o: [Date.now(), "", [k], last[k]], c: new Map() });
    link.addEventListener("open", open);
    open();
    return () => {
      tell();
      links.delete(link);
      --node.y;
      link.removeEventListener("message", hear);
      link.removeEventListener("open", open);
    };
  };
};

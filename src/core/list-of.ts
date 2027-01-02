import { G, isPlain, raw } from "./store/engine";

/** A row of `listOf()`: its first values, and an `id`. */
export type Row<T> = T extends { id: unknown } ? T : { id: string } & T;
/** What `listOf()` makes: an array. What is left out of a new row gets its first value. */
export interface ListOf<T> extends Array<Row<T>> {
  push(...rows: Partial<Row<T>>[]): number;
  unshift(...rows: Partial<Row<T>>[]): number;
  splice(start: number, deleteCount?: number): Row<T>[];
  splice(start: number, deleteCount: number, ...rows: Partial<Row<T>>[]): Row<T>[];
}

type Taken = Map<unknown, unknown>; // the ids that are taken, and by which row
interface Kind {
  list(v: any): any[];
  row(v: any, taken?: Taken): any;
  field(k: string, v: any): any;
}
/** What each list, and each row of one, is made of. */
const lists = new WeakMap<object, Kind>(), rows = new WeakMap<object, Kind>();

const kind = (v: any) => (Array.isArray(v) ? "list" : v instanceof Date ? "date" : v !== v ? "" : typeof v);
const copy = (v: any): any => {
  const list = lists.get(v);
  return list ? list.list(v.map(copy)) : typeof v === "object" && v ? structuredClone(v) : v;
};
/** An id for a row that was saved without one. All tabs have to find the same one, so it is made of what is in the row. */
const idOf = (text: string): string => {
  let a = 1, b = 7;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 2654435761);
    b = Math.imul(b ^ text.charCodeAt(i), 1597334677) ^ (a >>> 9);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
};
/** Which of the ids of `more` are in the list `o` already? Nothing when they have none, as new rows do. */
const idsOf = (o: any[], more: any[]): Taken | undefined => {
  const ids = new Set(more.map((x) => raw(x)?.id).filter((id) => id != null)), one = ids.size === 1 ? [...ids][0] : undefined;
  if (!ids.size) return;
  const taken: Taken = new Map();
  for (const x of o) if (one === undefined ? ids.has(x?.id) : x?.id === one) taken.set(x.id, x);
  return taken;
};

/** What the store asks before it writes. Here, and not there, so that a page without `listOf()` does not have it. */
const fit = {
  /** What a method such as push() gets. */
  args(o: any[], k: string, args: any[]): any[] {
    const own = lists.get(o), from = k === "splice" ? 2 : 0;
    if (!own || !/^(push|unshift|splice|fill)$/.test(k)) return args;
    const taken = idsOf(o, args.slice(from));
    if (taken && from) for (const x of [...o].splice(args[0], args[1])) taken.delete(x?.id); // these leave the list now
    return args.map((x, i) => (i < from || typeof x !== "object" ? x : own.row(raw(x), taken) || x));
  },
  /** What is written in place of `old`. */
  set(o: any, k: string, old: any, v: any): any {
    const own = old && lists.get(old), list = lists.get(o);
    if (own) return own.list(v);
    if (!list || typeof v !== "object") return fit.same(old, v);
    const taken = idsOf(o, [v]);
    taken?.delete(old?.id);
    return list.row(v, taken) || v;
  },
  /** A new object for a part of the store: the lists in it stay what they are. */
  same(old: any, v: any, deep = 0): any {
    if (deep > 9 || old === v || !old || !v || typeof old !== "object" || typeof v !== "object" || Array.isArray(old) || Array.isArray(v) || !isPlain(old) || !isPlain(v)) return v;
    for (const k of Object.keys(old)) {
      const was = Object.getOwnPropertyDescriptor(old, k)?.value, has = Object.getOwnPropertyDescriptor(v, k)?.value, is = raw(has);
      if (!was || !is || typeof is !== "object") continue;
      const own = lists.get(was), to = own ? own.list(is) : fit.same(was, is, deep + 1);
      if (to !== is) v = { ...v, [k]: to };
    }
    return v;
  },
  /** A single value of a row that was saved, or comes from somebody else. */
  field: (o: any, k: string, v: any): any => (rows.has(o) ? rows.get(o)!.field(k, v) : v),
  /** A row that was saved, or comes from somebody else. Nothing when it is none. */
  row: (o: any, v: any): any => (lists.has(o) ? lists.get(o)!.row(v) : v),
  /** The store made `to` of something that was frozen. */
  made(from: any, to: any): void {
    for (const all of [lists, rows]) if (all.has(from)) all.set(to, all.get(from)!);
  },
};

/**
 * A list that knows its rows. Every row is whole, and has an `id`:
 *
 * ```ts
 * const trip = store({ items: listOf({ name: "", packed: false }) });
 * trip.items.push({ name: "Tea" }); // { id: "…", name: "Tea", packed: false }
 * type Item = (typeof trip.items)[number];
 * ```
 *
 * The same holds for rows that were saved, and for those of another tab or a server. A field that is missing there, or is of
 * another kind (a text where the first value is a number), gets the first value. What is no row is left out. A list stays a
 * list. So nothing has to be checked after `persist()`, and a field that a new version adds is there in old rows too.
 * `null` is fine everywhere, and a first value of `null` allows anything. A copy of a row gets an `id` of its own.
 * A first value can be a `listOf()` too: a board has columns, and each column has cards. `rows`: what is in the list at the start.
 */
export function listOf<T extends object>(row: T, rows: Partial<Row<T>>[] = []): ListOf<T> {
  G.fit = fit;
  return kindOf(row).list([...rows]) as any;
}
const kindOf = (first: any): Kind => {
  const newId = (v: any, taken?: Taken): unknown => {
    if (typeof first.id === "number") return Math.floor(Math.random() * 2 ** 52);
    if (!G.out) return globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36);
    const text = JSON.stringify(v);
    for (let n = 0; ; n++) if (!taken?.has(idOf(text + n))) return idOf(text + n);
  };
  const own: Kind = {
    field(k, v) {
      const is = first[k], list = is && typeof is === "object" && lists.get(is);
      if (list) return v ? list.list(raw(v)) : copy(is);
      if (!Object.hasOwn(first, k) || k === "id" || v === null) return v;
      if (is instanceof Date && typeof v === "string" && !isNaN(Date.parse(v))) return new Date(v); // JSON made a text of it
      return v === undefined || (is !== null && kind(v) !== kind(is)) ? copy(is) : v;
    },
    row(v, taken) {
      if (!v || typeof v !== "object" || Array.isArray(v) || !isPlain(v)) return;
      const ok = (typeof v.id === "string" && v.id) || (typeof v.id === "number" && v.id === v.id), other = taken?.get(v.id),
        id = ok && (!taken?.has(v.id) || other === v) ? v.id : newId(v, taken), add: any = id === v.id ? {} : { id };
      for (const k in first) {
        const has = Object.getOwnPropertyDescriptor(v, k);
        if (k === "id" || has?.get) continue;
        const is = own.field(k, has?.value);
        if (is !== has?.value || !has) add[k] = is;
      }
      if (Object.keys(add).length) v = { id, ...v, ...add };
      taken?.set(id, v);
      rows.set(v, own);
      return v;
    },
    list(v) {
      const taken: Taken = new Map(), all: any[] = Array.isArray(v) ? v : [], out = all.map((x) => own.row(raw(x), taken)).filter(Boolean),
        to = Array.isArray(v) && out.length === v.length && out.every((x, i) => x === raw(v[i])) ? v : out;
      lists.set(to, own);
      return to;
    },
  };
  return own;
};

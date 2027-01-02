import { G, isPlain, raw } from "./store/engine";

/** A row of `listOf()`: its first values, and an `id`. */
export type Row<T> = { id: string } & T;
/** What `listOf()` makes: an array. What is left out of a new row gets its first value. */
export interface ListOf<T> extends Array<Row<T>> {
  push(...rows: Partial<Row<T>>[]): number;
  unshift(...rows: Partial<Row<T>>[]): number;
  splice(start: number, deleteCount?: number): Row<T>[];
  splice(start: number, deleteCount: number, ...rows: Partial<Row<T>>[]): Row<T>[];
}

const newId = (): string => globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36);
const kind = (v: any) => (v === null || v !== v ? "" : Array.isArray(v) ? "list" : typeof v);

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
 * A first value of `null` allows anything. `rows`: what is in the list at the start.
 */
export function listOf<T extends object>(row: T, rows: Partial<Row<T>>[] = []): ListOf<T> {
  /** `v` as a whole row, or nothing. ids: those that are taken */
  const whole = (v: any, ids?: Set<any>): any => {
    if (!v || typeof v !== "object" || Array.isArray(v) || !isPlain(v)) return;
    const given = ids?.has(v.id) ? 0 : v.id, id = (typeof given === "string" && given) || (given !== 0 && typeof given === "number" && given === given) ? given : newId();
    ids?.add(id);
    const add: any = id === v.id ? {} : { id };
    for (const k in row) {
      const first: any = row[k], has = Object.getOwnPropertyDescriptor(v, k);
      if (k !== "id" && !has?.get && (!has || has.value === undefined || (first !== null && kind(has.value) !== kind(first)))) add[k] = typeof first === "object" && first ? structuredClone(first) : first;
    }
    for (const _ in add) return { id, ...v, ...add };
    return v; // it is whole: the same object
  };
  const list = (from: any): any[] => {
    const ids = new Set(), all = Array.isArray(from) ? from : [], out = all.map((v) => whole(raw(v), ids)).filter(Boolean), same = Array.isArray(from) && out.length === all.length && out.every((v, i) => v === raw(all[i]));
    const to = same ? from : out;
    (G.rows ||= new WeakMap()).set(to, { whole, list });
    return to;
  };
  return list([...rows]) as any;
}

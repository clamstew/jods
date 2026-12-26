import { Home, isGetter, Node, NODE, settle, trace, wake, wrap } from "./state";
import { steady } from "./steady";

/*
 * One record says: this object, this key, at this time, has this value.
 *
 *   [object, key, time, value]          a field. An object as value is its name in a list: ["m3k9….1"]
 *   [list, entry, time, place, value?]  something in a list. `place` is a number, and the list is sorted by it.
 *                                       An entry with an object has the name of that object, and no value
 *   [list, "-" + entry, time, 1 or 0]   an entry is taken out (1) or put in (0). This is not in `place`, so that somebody
 *                                       who sorts the list at the same time does not bring it back
 *   [object, ONLY, time, list]          it was moved, and is now in this list and no other. So a card that two people
 *                                       move at the same time is where it was moved to last, and not in both
 *   [object, key, time]                 the field is gone
 *   [object, { fields } or [[entry, place, value?]…], list?, place?]
 *                                       a new object with what it had at the start, and the list it was put into
 *
 * `time` is a clock and the name of who wrote it, so any two are in the same order for everybody. For each key the
 * latest one counts. That is all of the merging: what comes twice, late or in another order, changes nothing.
 * The name of an object starts with the time when it was made. What the app starts with has "", so anything beats it.
 */
export type Wire = [id: string, key: any, time?: string, value?: any, extra?: any];
/** `to`: who has read this has seen everything up to there, if they had seen `from` before. */
export type Message = [records: Wire[], to: Seen, from: Seen];
export type Seen = Record<string, string>;
/** For undo: before and after are as in a record. */
export type Change = [node: Node, key: string, before: any, after: any, time: string];
export type Reader = (message: Message, mine?: Change[]) => void;
/** `value` is a node, or anything that is no object. */
type Entry = { key: string; value: any; place?: number; time: string; gone?: number; goneTime?: string };

const ONLY = "\0";
const who = (time: string) => time.slice(9);
const born = (node: Node) => node.id!.slice(0, node.id!.indexOf("."));
const nodeOf = (value: any): Node | undefined => value?.[NODE];
/** From what an app sees to what an entry keeps, and back. The proxy of a node can change. */
const hold = (value: any) => nodeOf(value) ?? value;
const live = (value: any) => (value instanceof Node ? value.proxy : value);
const pack = (value: any) => (live(value)?.[NODE] ? [nodeOf(live(value))!.id] : value);
const same = (a: any, b: any) => JSON.stringify(a) === JSON.stringify(b);
const order = (a: Entry, b: Entry) => a.place! - b.place! || (a.key < b.key ? -1 : 1);
/** Is it in this list? An entry without a value belongs to an object that was damaged. */
const there = ({ place, gone, goneTime, value }: Entry, list: Node) =>
  place != null &&
  !gone &&
  value !== undefined &&
  // Not when it was moved to another list after it came here.
  (!value?.only || value.only == list.id || [goneTime ?? "", born(value), born(list)].some((time) => time > value.onlyTime));
const fields = (data: any) => Object.keys(data).filter((key) => !isGetter(data, key));
export const later = (a: Seen, b: Seen) => Object.keys(a).some((peer) => a[peer] > (b[peer] ?? ""));

/** A new object says itself where it was put. That saves half of what a new row needs. */
const short = (records: Wire[]) => {
  const starts = new Map(records.filter((record) => typeof record[1] == "object").map((record) => [record[0], record]));
  return records.filter(([list, key, time, place]) => {
    const start = starts.get(key);
    if (start?.length != 2 || !key.startsWith(time + ".")) return true;
    start.push(list, place);
  });
};

const count = (value: any, by: number, lists = 0) => {
  const node = hold(value);
  if (!(node instanceof Node)) return;
  node.uses += by;
  node.lists += lists;
};

/** The log of a state. The first one who asks starts it. */
export function logOf(state: any): Log {
  const node = nodeOf(state);
  if (!node) throw new Error("This is not a state. Pass what state({ … }) returned.");
  return (node.home.log ??= new Log(node)) as Log;
}

export class Log {
  me = Math.random().toString(36).slice(2, 10).padEnd(8, "0");
  readers = new Set<Reader>();
  /** For each person or tab: the time of their last record that is known here. */
  seen: Seen = {};
  /** Something could not be read, so `seen` says too much. */
  gap = false;
  nodes = new Map<string, Node>();
  private news: Seen = {};
  private clock = 0;
  private time = "";
  private names = 0;
  private added: [list: Node, entry: Entry][] = [];
  private todo = new Map<any, any>();
  private made: Node[] = [];
  private changes: Change[] = [];

  constructor(private root: Node) {
    this.name(root, "");
    this.made = [];
  }

  get home(): Home {
    return this.root.home;
  }

  // ---- What this tab writes ----

  tick() {
    this.clock = Math.max(Date.now(), this.clock + 1);
    return this.clock.toString(36).padStart(9, "0") + this.me;
  }

  /** Makes the records for everything that was written since the last time. */
  flush() {
    if (!this.home.dirty.size) return;
    settle(this.home);
    this.todo = this.home.dirty;
    this.home.dirty = new Map();
    this.time = this.tick();
    this.names = 0;
    this.made = [];
    this.changes = [];
    this.added = [];
    // Lists last: one that was replaced in the same turn is then gone from here.
    const all = [...this.todo.keys()];
    for (const data of all) if (!Array.isArray(data)) this.compare(data);
    for (const data of all) this.compare(data);
    this.tell();
  }

  private tell() {
    const { made, changes, time, me } = this;
    if (!made.length && !changes.length) return;
    const records = [...made.map((node) => this.start(node, true)), ...changes.map(([node, key]) => this.record(node, key))];
    for (const [{ id: only }, entry] of this.added)
      if (entry.value.lists == 1 && !entry.gone) {
        Object.assign(entry.value, { only, onlyTime: time });
        records.push(this.record(entry.value, ONLY));
      }
    const from = { ...this.news, [me]: this.seen[me] ?? "" };
    this.news = {};
    this.seen[me] = time;
    this.send([short(records), { [me]: time }, from], undefined, changes);
  }

  private send(message: Message, not?: Reader, mine?: Change[]) {
    for (const reader of this.readers) if (reader != not) reader(message, mine);
  }

  private compare(data: any) {
    const before = this.todo.get(data);
    const node: Node = data[NODE];
    this.todo.delete(data);
    // Nobody knows it yet, or it is new and goes out as a whole
    if (!before || node.id == null || born(node) == this.time) return;
    if (node.order) this.list(node);
    else for (const key in before) this.field(node, key, before[key], data[key]);
  }

  private field(node: Node, key: string, before: any, now: any) {
    if (Object.is(before, now)) return;
    const a = nodeOf(before);
    const b = nodeOf(now);
    if (a && b && this.copied(a, b)) return this.swap(a, b);
    if (b && b.id == null && Array.isArray(b.data)) {
      // A new list in a field has the name of its place. So two people who both start it have one list, not two.
      const id = this.free(node, key);
      if (id != null) {
        const place = this.nodes.get(id) ?? this.blank(id, []);
        this.swap(place, b);
      }
    }
    this.known(now);
    count(before, -1);
    count(now, 1);
    (node.times ??= { __proto__: null } as any)[key] = this.time;
    this.changes.push([node, key, pack(before), pack(now), this.time]);
  }

  private free(node: Node, key: string) {
    const id = node.id + "." + key;
    const place = this.nodes.get(id);
    return !place || (place.order && !place.uses) ? id : undefined;
  }

  /** `b` is new, and a copy of `a` that takes its place, as in `{ ...item, done: true }`. */
  private copied(a: Node, b: Node) {
    return b.id == null && a.id != null && a.uses == 1 && !a.order == !Array.isArray(b.data) && a.proxy.id === b.proxy.id;
  }

  /** `a` goes on with the data of `b`, and only what is different gets a record. */
  private swap(a: Node, b: Node) {
    if (!a.order) this.compare(a.data);
    this.todo.delete(a.data);
    this.todo.delete(b.data);
    const { data, proxy } = a;
    Object.assign(a, { data: b.data, proxy: b.proxy });
    Object.assign(b, { data, proxy });
    a.data[NODE] = a;
    data[NODE] = b;
    if (a.order) this.list(a);
    else for (const key of new Set([...fields(data), ...fields(a.data)])) this.field(a, key, data[key], a.data[key]);
  }

  private list(node: Node) {
    const { data } = node;
    const old: Entry[] = node.order!;
    const least = Math.min(old.length, data.length);
    let start = 0;
    let end = 0;
    while (start < least && live(old[start].value) === data[start]) start++;
    while (end < least - start && live(old[old.length - 1 - end].value) === data[data.length - 1 - end]) end++;
    const left = new Map<any, Entry[]>();
    for (const entry of old.slice(start, old.length - end)) left.get(live(entry.value))?.push(entry) ?? left.set(live(entry.value), [entry]);
    const middle: any[] = data.slice(start, data.length - end);
    const found = middle.map((value) => left.get(value)?.shift());
    const ids = new Map<any, Entry>();
    for (const [value, [entry]] of left) if (entry && nodeOf(value) && value.id != null) ids.set(value.id, entry);
    const next = middle.map((value, i) => found[i] ?? this.entry(node, value, ids, left));
    for (const gone of left.values()) for (const entry of gone) this.take(node, entry, 1);

    const after = old[old.length - end]?.place;
    let low = old[start - 1]?.place;
    const stay = steady(next.map(({ place }) => (place! <= low! || place! >= after! ? undefined : place)));
    for (let i = 0; i < next.length; low = next[i++].place) {
      if (stay.has(i)) continue;
      let to = i;
      while (to < next.length && !stay.has(to)) to++;
      const high = to < next.length ? next[to].place : after;
      const size = to - i;
      for (let n = 1; i < to; i++, n++)
        this.move(node, next[i], high == null ? (low ?? 0) + n : low == null ? high - size + n - 1 : low + ((high - low) * n) / (size + 1));
      i--;
    }
    const all = (node.order = [...old.slice(0, start), ...next, ...old.slice(old.length - end)]);
    // No room between two numbers any more: count again from 1.
    if (all.some((entry, i) => i && order(all[i - 1], entry) >= 0)) all.forEach((entry, i) => this.move(node, entry, i + 1));
  }

  /** The entry for something that was not in this list a moment ago. */
  private entry(node: Node, value: any, ids: Map<any, Entry>, left: Map<any, Entry[]>): Entry {
    const own = nodeOf(value);
    if (own && own.id == null) {
      const old = ids.get(value.id);
      if (old && this.copied(old.value, own)) {
        ids.delete(value.id);
        left.get(old.value.proxy)!.shift();
        this.swap(old.value, own);
        return old;
      }
    }
    const moved = own && own.id != null;
    this.known(value);
    const back = own && node.entries!.get(own.id!);
    if (back && back.place != null && !there(back, node)) {
      this.take(node, back, 0);
      this.added.push([node, back]);
      return back;
    }
    const key = own && !back ? own.id! : `${this.time}.${this.names++}`;
    const entry: Entry = { key, value: hold(value), time: "" };
    node.entries!.set(key, entry);
    if (moved) {
      // Somebody else may have had it here, and taken it out. This one is later.
      entry.gone = 0;
      entry.goneTime = this.time;
      this.changes.push([node, "-" + key, 1, 0, this.time]);
      this.added.push([node, entry]);
    }
    return entry;
  }

  private move(node: Node, entry: Entry, place: number) {
    if (entry.place === place) return;
    if (entry.place == null) count(entry.value, 1, 1);
    this.changes.push([node, entry.key, entry.place, place, this.time]);
    entry.place = place;
    entry.time = this.time;
  }

  private take(node: Node, entry: Entry, gone: number) {
    count(entry.value, gone ? -1 : 1, gone ? -1 : 1);
    this.changes.push([node, "-" + entry.key, 1 - gone, gone, this.time]);
    entry.gone = gone;
    entry.goneTime = this.time;
  }

  /** A new object gets a name, and so does everything in it. */
  private known(value: any) {
    const node = nodeOf(value);
    if (!node) return;
    if (node.home != this.home) throw new Error("This object belongs to another state. Put a copy here: { ...item }");
    if (node.id == null) this.name(node, `${this.time}.${this.names++}`);
  }

  private name(node: Node, id: string) {
    while (this.nodes.has(id)) id += "+";
    const { data } = node;
    const list = Array.isArray(data);
    this.blank(id, data, node);
    for (const key of fields(data)) {
      const value = data[key];
      const child = nodeOf(value);
      const name = `${id}.${key}`;
      if (child && child.id == null) this.name(child, name);
      count(value, 1, +list);
      if (list) {
        const key = child && !node.entries!.has(child.id!) ? child.id! : name;
        const entry = { key, value: hold(value), place: node.order!.length + 1, time: born(node) };
        node.entries!.set(key, entry);
        node.order!.push(entry);
      }
    }
  }

  private blank(id: string, data: any, node: Node = wrap(data, this.home)[NODE]) {
    node.id = id;
    node.uses = node.lists = 0;
    if (Array.isArray(data)) {
      node.entries = new Map();
      node.order = [];
    }
    this.nodes.set(id, node);
    this.made.push(node);
    return node;
  }

  // ---- Records ----

  private record(node: Node, key: string): Wire {
    const { id } = node;
    if (key == ONLY) return [id!, key, node.onlyTime, node.only];
    if (!node.order) {
      const value = node.data[key];
      return value === undefined ? [id!, key, node.times![key]] : [id!, key, node.times![key], pack(value)];
    }
    if (key[0] == "-") {
      const { gone, goneTime }: Entry = node.entries!.get(key.slice(1));
      return [id!, key, goneTime, gone];
    }
    const { value, place, time }: Entry = node.entries!.get(key);
    return value?.id == key ? [id!, key, time, place] : [id!, key, time, place, pack(value)];
  }

  /** An object with what it has from its start. What was written later has records of its own. */
  private start(node: Node, full: boolean): Wire {
    const { order, times, data } = node;
    const time = born(node);
    if (!order) return [node.id!, full ? Object.fromEntries(fields(data).filter((key) => !times?.[key]).map((key) => [key, pack(data[key])])) : {}];
    const all = [...node.entries!.values()].filter((entry) => full && entry.time == time);
    return [node.id!, all.map(({ key, value, place }) => (value?.id == key ? [key, place] : [key, place, pack(value)]))];
  }

  /** Everything that somebody who has seen `seen` does not know. Without it, everything, also what the app started with. */
  since(seen?: Seen): Message {
    const records: Wire[] = [];
    const isNew = (time: string) => !seen || time > (seen[who(time)] ?? "");
    for (const node of this.nodes.values()) {
      const fresh = isNew(born(node));
      const keys = node.order
        ? [...node.entries!.values()].flatMap(({ key, time, goneTime }) => [
            ...(time != born(node) && isNew(time) ? [key] : []),
            ...(goneTime && isNew(goneTime) ? ["-" + key] : []),
          ])
        : Object.keys(node.times ?? {}).filter((key) => isNew(node.times![key]));
      if (node.only && isNew(node.onlyTime!)) keys.push(ONLY);
      if (fresh || keys.length) records.push(this.start(node, fresh), ...keys.map((key) => this.record(node, key)));
    }
    return [short(records), { ...this.seen }, seen ?? {}];
  }

  // ---- What comes from others ----

  /** False when something before it is missing. Then nothing of it is used. */
  receive(message: Message, reader?: Reader): boolean {
    const [records, to, from] = message;
    if (later(from, this.seen)) return false;
    if (later(to, this.seen)) {
      this.flush();
      this.merge(records);
      this.saw(to);
      this.send(message, reader);
    }
    return true;
  }

  saw(to: Seen) {
    for (const peer in to) if (to[peer] > (this.seen[peer] ?? "")) this.seen[peer] = this.news[peer] = to[peer];
  }

  merge(records: Wire[]) {
    const lists = new Set<Node>();
    for (const [id, start] of records) if (typeof start == "object" && !this.nodes.has(id)) this.blank(id, Array.isArray(start) ? [] : {});
    // Still a name that nobody knows? A list that was started in a field, and taken away before it was told here.
    if (!this.gap) for (const [id] of records) if (!this.nodes.has(id)) this.blank(id, []);
    for (const [id, key, time, value, extra] of records) {
      const node = this.nodes.get(id);
      if (!node) continue; // Its start was damaged.
      if (typeof key == "string") {
        this.write(node, key, time!, value, extra, lists);
        continue;
      }
      const list = time && this.nodes.get(time);
      if (list) this.write(list, id, born(node), value, undefined, lists);
      if (!node.order == Array.isArray(key)) continue; // The app has something else there now.
      if (node.order) for (const entry of key) this.write(node, entry[0], born(node), entry[1], entry[2], lists);
      else for (const field in key) this.write(node, field, born(node), key[field], undefined, lists);
    }
    this.sort(lists);
    wake(this.home);
  }

  private write(node: Node, key: string, time: string, value: any, extra: any, lists: Set<Node>) {
    this.clock = Math.max(this.clock, parseInt(time.slice(0, 9), 36) || 0);
    if (time < this.timeOf(node, key) || key == "__proto__") return;
    if (key == ONLY) {
      node.only = value;
      node.onlyTime = time;
      lists.add(this.root); // for all lists, see sort()
      return;
    }
    if (node.order) {
      const gone = key[0] == "-";
      if (gone) key = key.slice(1);
      let entry: Entry = node.entries!.get(key);
      if (!entry) node.entries!.set(key, (entry = { key, value: undefined, time: "" }));
      if (gone) {
        entry.gone = value;
        entry.goneTime = time;
      } else {
        if (entry.value === undefined) entry.value = extra !== undefined ? hold(this.open(extra)) : this.nodes.get(key);
        entry.place = value;
        entry.time = time;
      }
      lists.add(node);
    } else {
      // A list that somebody started here later, see field(). If it is empty, nothing else tells of it.
      if (value?.[0] == `${node.id}.${key}` && !this.nodes.has(value[0])) this.blank(value[0], []);
      const now = this.open(value);
      if (process.env.NODE_ENV !== "production") trace.write?.(node.data, key, node.data[key], now, who(time) == this.me ? "undo or redo" : "another tab or person");
      count(node.data[key], -1);
      count(now, 1);
      if (time != born(node)) (node.times ??= { __proto__: null } as any)[key] = time;
      if (now === undefined) delete node.data[key];
      else node.data[key] = now;
    }
  }

  private sort(lists: Set<Node>) {
    if (lists.has(this.root)) for (const node of this.nodes.values()) lists.add(node);
    for (const node of lists) {
      if (!node.order) continue;
      for (const { value } of node.order!) count(value, -1, -1);
      const all = (node.order = [...node.entries!.values()].filter((entry) => there(entry, node)).sort(order));
      for (const { value } of all) count(value, 1, 1);
      if (process.env.NODE_ENV !== "production") trace.write?.(node.data, "length", node.data.length, all.length, "undo, redo, another tab or person");
      node.data.length = all.length;
      all.forEach((entry, i) => (node.data[i] = live(entry.value)));
    }
  }

  private timeOf(node: Node, key: string): string {
    if (key == ONLY) return node.onlyTime ?? "";
    if (!node.order) return node.times?.[key] ?? born(node);
    return (key[0] == "-" ? node.entries!.get(key.slice(1))?.goneTime : node.entries!.get(key)?.time) ?? "";
  }

  private open(value: any) {
    return Array.isArray(value) ? this.nodes.get(value[0])?.proxy : value;
  }

  // ---- Undo ----

  /** Takes these changes back, or does them again. What somebody else changed since then stays. */
  revert(changes: Change[], back: boolean): boolean {
    const lists = new Set<Node>();
    this.time = this.tick();
    this.made = [];
    this.changes = [];
    this.added = [];
    for (let [node, key, before, after, time] of back ? [...changes].reverse() : changes) {
      const entry: Entry | undefined = node.entries?.get(key.replace("-", ""));
      let last = this.timeOf(node, key);
      if (entry && before == null) {
        // It was new here. To take that back is to take it out.
        [key, before, after] = ["-" + key, 1, 0];
        last = entry.goneTime ?? last;
        const inside = entry.value instanceof Node && entry.value;
        // Somebody else moved it, or wrote into it: it stays.
        if (back && (who(entry.time) != this.me || (inside && born(inside) == time && this.foreign(inside)))) continue;
      }
      const own = entry?.value;
      if (own?.lists && own.only && own.only != node.id && who(own.onlyTime) != this.me) continue; // Somebody else has moved it on.
      const [now, then] = back ? [after, before] : [before, after];
      const still = !entry ? same(pack(node.data[key]), now) : key[0] == "-" ? +!!entry.gone == now : entry.place == now;
      if (who(last) != this.me || !still) continue;
      this.write(node, key, this.time, then, undefined, lists);
      this.changes.push([node, key, now, then, this.time]);
      if (own instanceof Node && key[0] == "-" && !then) this.added.push([node, entry!]);
    }
    this.sort(lists);
    const { length } = this.changes;
    this.tell();
    wake(this.home);
    return length > 0;
  }

  private foreign(node: Node): boolean {
    const times = node.order ? [...node.entries!.values()].flatMap((entry) => [entry.time, entry.goneTime]) : Object.values(node.times ?? {});
    return times.some((time) => time && who(time) != this.me) || fields(node.data).some((key) => nodeOf(node.data[key]) && this.foreign(nodeOf(node.data[key])!));
  }
}

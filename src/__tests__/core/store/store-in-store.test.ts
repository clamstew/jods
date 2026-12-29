import { afterEach, describe, expect, it } from "vitest";
import { computed, json, onUpdate, store, flush } from "../../../index";
import { batch } from "../../../batch";
import { JodsElement } from "../../../element";
import { html } from "../../../html";
import { persist } from "../../../persist";
import { persist as persistLocal } from "../../../persist/local";
import { readersOf } from "../../../test/engineTestUtils";
import { assign, storeOf, subscribe } from "../../../core/store/engine";

const tick = () => new Promise<void>((done) => setTimeout(done));
const text = JSON.stringify;
let tags = 0;

afterEach(() => document.body.replaceChildren());

/** Three readers of `read()` that do not belong to the store, and what each saw last. */
function readers(read: () => unknown) {
  const other = store({ z: 0 });
  let last = "";
  const stop = onUpdate(other, () => {
    last = text(read());
  });
  const value = computed(() => text(read()));
  class Reader extends JodsElement {
    render() {
      return html`${text(read())}`;
    }
  }
  const tag = "store-in-store-" + tags++;
  Reader.define(tag);
  const el = document.body.appendChild(document.createElement(tag));
  value();
  return {
    stop,
    el,
    async see(want: unknown) {
      await tick();
      expect({ element: el.textContent, subscriber: last, computed: value() }).toEqual({
        element: text(want),
        subscriber: text(want),
        computed: text(want),
      });
    },
  };
}

const two = () => {
  const box: any = store({ a: 0, b: 0 });
  return { box, s: store<any>({ box }) };
};

describe("a store inside a store", () => {
  it("shows every change made by its own name", async () => {
    const { s, box } = two();
    const { see } = readers(() => [s.box.a, s.box.b]);
    box.a++;
    await see([1, 0]);
    box.a++;
    await see([2, 0]);
    box.b++;
    await see([2, 1]);
  });

  it("shows changes made by either name", async () => {
    const { s, box } = two();
    const { see } = readers(() => s.box.a);
    s.box.a = 1;
    await see(1);
    box.a = 2;
    await see(2);
    s.box.a = 1;
    await see(1);
    expect(box.a).toBe(1);
  });

  it("objects and lists in the inner store, one change at a time", async () => {
    const box: any = store({ user: { name: "Ann" }, list: [{ n: 1 }] });
    const s: any = store({ box });
    const { see } = readers(() => [s.box.user.name, s.box.list.map((item: any) => item.n)]);
    box.user.name = "Bo";
    await see(["Bo", [1]]);
    box.list[0].n = 2;
    await see(["Bo", [2]]);
    box.list.push({ n: 3 });
    await see(["Bo", [2, 3]]);
    // Through the parent: the inner store hears it too, and holds no proxy.
    s.box.user.name = "Cy";
    s.box.list[0] = s.box.list[1];
    await see(["Cy", [3, 3]]);
    expect(json(box)).toEqual({ user: { name: "Cy" }, list: [{ n: 3 }, { n: 3 }] });
  });

  it("a write tells the subscribers of both, through the parent and by its own name", () => {
    const { s, box } = two();
    box.user = { name: "Ann" };
    let parent = 0;
    let inner = 0;
    subscribe(storeOf(s), () => parent++, true);
    subscribe(storeOf(box), () => inner++, true);
    s.box.user.name = "Bo";
    flush();
    expect([parent, inner]).toEqual([1, 1]);
    box.user.name = "Cy";
    flush();
    expect([parent, inner]).toEqual([2, 2]); // in 4.7 the parent did not hear of this one
  });

  it("two levels deep, with objects and lists", async () => {
    const inner: any = store({ user: { name: "Ann" }, list: [1] });
    const top: any = store({ middle: store<any>({ inner }) });
    const { see } = readers(() => [
      top.middle.inner.user.name,
      top.middle.inner.list.map((n: number) => n),
    ]);
    inner.user.name = "Bo";
    inner.list.push(2);
    await see(["Bo", [1, 2]]);
    inner.list.reverse();
    inner.user = { name: "Cy" };
    await see(["Cy", [2, 1]]);
  });

  it("stores in a list", async () => {
    const x: any = store({ n: 0 });
    const y: any = store({ n: 0 });
    const s: any = store({ list: [x, y] });
    const { see } = readers(() => s.list.map((item: any) => item.n));
    x.n = 1;
    await see([1, 0]);
    s.list.reverse();
    x.n = 2;
    await see([0, 2]);
  });

  it("one store in two parents", async () => {
    const box: any = store({ a: 0 });
    const s: any = store({ box });
    const p: any = store({ box });
    const { see } = readers(() => [s.box.a, p.box.a]);
    box.a++;
    await see([1, 1]);
    s.box.a++;
    await see([2, 2]);
    p.box.a++;
    await see([3, 3]);
  });

  it("follows the store that is there now", async () => {
    const { s, box } = two();
    const next: any = store({ a: 5 });
    const { see } = readers(() => s.box?.a ?? "none");
    box.a++;
    await see(1);
    s.box = next;
    next.a++;
    box.a++;
    await see(6);
    delete s.box;
    next.a++;
    await see("none");
  });

  it("a computed, a new key, a batch and assign() in the inner store", async () => {
    const box: any = store({ a: 1 });
    box.double = computed(() => box.a * 2);
    const s: any = store({ box });
    const { see } = readers(() => [s.box.double, s.box.more ?? null]);
    box.a++;
    await see([4, null]);
    batch(box, () => {
      box.a = 5;
      box.more = 1;
    });
    await see([10, 1]);
    assign(box, { a: 6, more: 2 });
    await see([12, 2]);
  });

  it("two stores that hold each other", async () => {
    const a: any = store({ n: 0 });
    const b: any = store({ a });
    a.b = b;
    const { see } = readers(() => b.a.b.a.n);
    a.n++;
    await see(1);
    a.n++;
    await see(2);
  });

  it("stores that hold each other give the same objects at every level", () => {
    const a: any = store({ list: [{ n: 0 }] });
    const b: any = store({ a });
    a.b = b;
    expect(b.a.b.a.b.a).toBe(b.a.b.a);
    expect(b.a.b.a.list[0]).toBe(b.a.list[0]);
    b.a.b.a.list[0].n = 1;
    expect(a.list[0].n).toBe(1);
  });

  it("json() of the parent is never old, and the same object while nothing changes", () => {
    const { s, box } = two();
    s.x = { y: 1 };
    const first = json(s);
    expect(json(s)).toBe(first);
    box.a++;
    const second = json(s);
    expect(second).toEqual({ box: { a: 1, b: 0 }, x: { y: 1 } });
    expect(second.x).toBe(first.x);
    expect(json(s)).toBe(second);
    s.x.y++;
    box.b++;
    expect(json(s)).toEqual({ box: { a: 1, b: 1 }, x: { y: 2 } });
    expect(first.box).toEqual({ a: 0, b: 0 });
    delete s.box;
    expect(json(s)).toEqual({ x: { y: 2 } });
  });

  it("json() with stores in a list, a computed next to it, and a computed inside", () => {
    const item: any = store({ n: 1 });
    item.double = computed(() => item.n * 2);
    const s: any = store({ list: [item], first: 0 });
    s.sum = computed(() => s.list[0].double + 1);
    expect(json(s)).toEqual({ list: [{ n: 1, double: 2 }], first: 0, sum: 3 });
    item.n = 2;
    expect(json(s)).toEqual({ list: [{ n: 2, double: 4 }], first: 0, sum: 5 });
    batch(s, () => {
      item.n = 3;
      expect(json(s).sum).toBe(7);
    });
    expect(json(s).list[0].double).toBe(6);
  });

  it("json() sees an inner computed that reads a third store", () => {
    const other: any = store({ n: 1 });
    const box: any = store({ d: computed(() => other.n), o: { e: computed(() => other.n) } });
    const s: any = store({ list: [box] });
    expect(json(s)).toEqual({ list: [{ d: 1, o: { e: 1 } }] });
    other.n = 2;
    expect(json(s)).toEqual({ list: [{ d: 2, o: { e: 2 } }] });
  });

  it("json() shows a new computed value at every level of stores that hold each other", () => {
    const other: any = store({ n: 1 });
    const root: any = store({ d: computed(() => other.n) });
    root.kids = [store<any>({ parent: root })];
    json(root);
    other.n = 2;
    const snap: any = json(root);
    expect([snap.d, snap.kids[0].parent.d, snap.kids[0].parent.kids[0].parent.d]).toEqual([2, 2, 2]);
  });

  it("json() is fast again after the inner store is gone", () => {
    let reads = 0;
    const plain = { get seen() { return (reads++, 1); } };
    const box: any = store({ a: 1 });
    const s: any = store({ box, plain });
    json(s);
    delete s.box;
    const { plain: old } = json(s) as any;
    const last = json(s);
    expect((last as any).plain).toBe(old);
    reads = 0;
    expect(json(s)).toBe(last);
    expect(reads).toBe(0);
  });

  it("json() with a store inside leaves a Date, a Map and an element of a computed value alone", () => {
    const date = new Date(0);
    const map = new Map([[1, 2]]);
    const element = document.createElement("div");
    const box: any = store({ a: 1 });
    const s: any = store({ box, o: {} });
    s.o.date = computed(() => date);
    s.map = computed(() => map);
    s.in = computed(() => ({ element }));
    const first: any = json(s);
    expect(first.o.date).toBe(date);
    expect(first.map).toBe(map);
    expect(first.in.element).toBe(element);
    expect(json(s)).toBe(first);
    box.a = 2;
    expect((json(s) as any).box.a).toBe(2);
  });

  it("json() sees a store that a computed value shows first", () => {
    const box: any = store({ n: 1 });
    const shared = { in: box };
    const s: any = store({ o: { shown: computed(() => shared), shared } });
    json(s);
    json(s);
    box.n = 2;
    expect((json(s) as any).o.shared.in.n).toBe(2);
  });

  it("json() after the inner store is gone, with a computed value that becomes null", () => {
    const other: any = store({ on: true });
    const value = { deep: computed(() => 1) };
    const s: any = store({ box: other });
    s.shown = computed(() => (other.on ? value : null));
    json(s);
    delete s.box;
    json(s);
    other.on = false;
    expect(json(s)).toEqual({ shown: null });
  });

  it("json() of a store that is inside itself shows each change", () => {
    const s: any = store({ n: 1 });
    s.box = { s };
    json(s);
    s.n = 2;
    const { n, box }: any = json(s);
    expect([n, box.s.n]).toEqual([2, 2]);
  });

  it("json() sees a part of another store among the store's own rows", () => {
    const box: any = store({ row: { n: 1 } });
    const s: any = store({ items: [{ id: 1 }, { id: 2 }] });
    s.items = [...s.items, box.row];
    s.items = s.items.filter((row: any) => row.id !== 1);
    json(s);
    box.row.n = 2;
    expect(json(s)).toEqual({ items: [{ id: 2 }, { n: 2 }] });
  });

  it("json() makes one copy of a store that many others hold", () => {
    const root: any = store({ n: 0, rows: [] });
    root.rows = Array.from({ length: 30 }, (_, i) => store({ i, root }));
    const seen = new Set<object>();
    const walk = (value: any): void => {
      if (value === null || typeof value !== "object" || seen.has(value)) return;
      seen.add(value);
      Object.values(value).forEach(walk);
    };
    const first: any = json(root);
    walk(first);
    // Not one copy of the whole tree for each row.
    expect(seen.size).toBeLessThan(100);
    root.n = 1;
    expect((json(root) as any).rows[29].root.n).toBe(1);
  });

  it("json() keeps the parts that did not change when a computed value does", () => {
    const other: any = store({ n: 1 });
    const s: any = store({ c: computed(() => other.n), o: { d: computed(() => 1) } });
    const { o } = json(s) as any;
    other.n = 2;
    expect(json(s)).toEqual({ c: 2, o: { d: 1 } });
    expect((json(s) as any).o).toBe(o);
  });

  it("json() sees a part of another store, and its computed value", () => {
    const other: any = store({ n: 1 });
    const box: any = store({ o: { x: 0, e: computed(() => other.n) } });
    const s: any = store({ part: { o: box.o }, n: 0 });
    json(s);
    box.o.x = 1;
    other.n = 2;
    expect(json(s)).toEqual({ part: { o: { x: 1, e: 2 } }, n: 0 });
  });

  it("json() with a store inside leaves the objects of a computed value alone", () => {
    const { s } = two();
    s.rows = [{ n: 1 }, { n: 2 }];
    s.big = computed(() => s.rows.filter((row: any) => row.n > 1));
    json(s);
    s.rows[1].n = 3;
    expect(json(s)).toMatchObject({ rows: [{ n: 1 }, { n: 3 }], big: [{ n: 3 }] });
    expect(s.rows[1].n).toBe(3);
    expect(json(s)).toBe(json(s));
  });

  it("json() and batch() of the inner store work through the parent", () => {
    const { s, box } = two();
    batch(s.box, () => {
      s.box.b = 1;
      s.box.b = 0;
    });
    expect(json(s.box)).toEqual({ a: 0, b: 0 });
    box.a++;
    expect(json(s.box)).toEqual({ a: 1, b: 0 });
  });

  it("json() by either name, in any order, is never old", () => {
    const box: any = store({ o: { x: 0 }, p: { y: 0 } });
    const s: any = store({ box });
    json(box);
    json(s.box);
    box.o.x = 1;
    expect(json(s.box).o.x).toBe(1);
    expect(json(box).o.x).toBe(1);
    expect(json(s.box)).toBe(json(box));
  });

  it("json() with stores that hold each other shows each change", () => {
    const a: any = store({ n: 0, rows: [{ x: 1 }] });
    const b: any = store({ a, m: 0 });
    a.b = b;
    for (const change of [() => a.n++, () => b.m++, () => a.rows[0].x++]) {
      const before = [json(a), json(b)];
      expect([json(a), json(b)]).toEqual(before);
      change();
      expect(json(a).b.m).toBe(b.m);
      expect(json(b).a).toMatchObject({ n: a.n, rows: [{ x: a.rows[0].x }] });
    }
  });

  it("json(parent) in a subscriber hears about the inner store on every run", () => {
    const { s, box } = two();
    json(s);
    flush();
    const seen: number[] = [];
    const stop = onUpdate(s, () => seen.push(json(s).box.a));
    box.a = 1;
    flush();
    box.a = 2;
    flush();
    s.x = 1;
    flush();
    box.a = 3;
    flush();
    expect(seen).toEqual([0, 1, 2, 2, 3]);
    stop();
    flush();
  });

  it("json() of every store agrees with plain objects, for random programs", () => {
    let seed = 1;
    const pick = (n: number) => {
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      return (seed >>> 8) % n;
    };
    const start = () => ({ n: 0, o: { x: 0 }, list: [{ y: 0 }] });
    for (let program = 0; program < 400; program++) {
      seed = program * 7919 + 1;
      const box: any = store(start());
      const other: any = store(start());
      const s: any = store({ box, own: start(), list: [other] });
      box.sum = computed(() => box.n + box.o.x);
      other.own = computed(() => s.own.n); // reads another store
      other.o.box = computed(() => box.o.x);
      // Every store with the plain object it must look like.
      const plain: any[] = [start(), start(), start()];
      const sum = () => ({ ...plain[0], sum: plain[0].n + plain[0].o.x });
      const far = () => ({ ...plain[1], own: plain[2].n, o: { ...plain[1].o, ...(replaced ? {} : { box: plain[0].o.x }) } });
      let replaced = false; // the object with the computed value is gone
      const reads: [() => any, () => any][] = [
        [() => json(box), sum],
        [() => json(s.box), sum],
        [() => json(other), far],
        [() => json(s.list[0]), far],
        [() => json(s), () => ({ box: sum(), own: plain[2], list: [far()] })],
      ];
      const look = () => {
        const [read, want] = reads[pick(reads.length)];
        const got = read();
        expect(got).toEqual(want());
        return [read, got] as const;
      };
      const write = () => {
        const which = pick(3);
        const target = [
          () => (pick(2) ? box : s.box),
          () => (pick(2) ? other : s.list[0]),
          () => s.own,
        ][which]();
        const v = pick(9);
        const kind = pick(5);
        for (const at of [target, plain[which]]) {
          if (kind === 0) at.n = v;
          else if (kind === 1) at.o.x = v;
          else if (kind === 2) {
            at.o = { x: v };
            if (which === 1) replaced = true;
          }
          else if (kind === 3) at.list.push({ y: v });
          else if (at.list.length) at.list[0].y = v;
        }
      };
      for (let step = 0; step < 15; step++) {
        const kind = pick(6);
        if (kind === 0) {
          const inBatch = [box, other, s][pick(3)];
          batch(inBatch, () => {
            write();
            look();
            write();
            look();
          });
        } else if (kind < 4) write();
        const [read, got] = look();
        expect(read()).toBe(got); // nothing changed since
        look();
      }
    }
  });

  it("json() of two stores that hold each other ends", () => {
    const a: any = store({ n: 0 });
    const b: any = store({ a });
    a.b = b;
    expect(json(a).b.a.n).toBe(0);
    a.n++;
    expect(json(a).n).toBe(1);
    expect(json(b).a.n).toBe(1);
  });

  it("persist() on the parent saves the new value, not the old one", async () => {
    const { s, box } = two();
    const saved = new Map<string, string>();
    const storage = {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => void saved.set(key, value),
      removeItem: (key: string) => void saved.delete(key),
    };
    const stop = await persist(storage, s, { key: "box", throttleMs: 0 });
    for (const a of [1, 2]) {
      box.a = a;
      await new Promise((done) => setTimeout(done, 20));
      expect(saved.get("box")).toContain(`"a":${a}`);
    }
    stop();
  });

  it("persist/local on the parent loads into the inner store and adds no key", () => {
    localStorage.setItem("nested", text({ box: { a: 6, b: 0 }, n: 1 }));
    const box: any = store({ a: 0, b: 0 });
    const s: any = store({ box, n: 0 });
    const stop = persistLocal(s, "nested");
    expect(json(s)).toEqual({ box: { a: 6, b: 0 }, n: 1 });
    expect(Object.keys(box)).toEqual(["a", "b"]);
    box.a = 7;
    expect(s.box.a).toBe(7);
    stop();
    localStorage.removeItem("nested");
  });

  it("leaves nothing behind when the readers stop", async () => {
    const { s, box } = two();
    const { stop, el, see } = readers(() => s.box.a);
    box.a++;
    await see(1);
    expect(readersOf(box)).toBeGreaterThan(0);
    stop();
    el.remove();
    expect([readersOf(s), readersOf(box)]).toEqual([0, 0]);
  });

  it("subscribers that come and go leave nothing in the inner store, even if it was written meanwhile", () => {
    const { s, box } = two();
    const places = () => (box as any)[Symbol.for("jods.n")].s.up?.size ?? 0;
    for (let i = 0; i < 50; i++) {
      const stop = onUpdate(s, () => void json(s));
      box.a++; // from now on the inner store knows where it is
      stop();
    }
    box.a++;
    // 6.0 keeps one WeakRef to the outer store while that store is still alive
    expect(places()).toBeLessThanOrEqual(1);
    let calls = 0;
    const stop = onUpdate(s, () => void (calls++, json(s))); // and the next one still hears of it
    calls = 0;
    box.a++;
    expect([calls, places()]).toEqual([1, 1]);
    stop();
  });

  it("a subscriber still hears of all after a computed value lost its last reader for the second time", () => {
    const list = store({ items: [{ done: false }] });
    const other = store({ z: 0 });
    const text = computed(() => JSON.stringify(list));
    const show = () => onUpdate(other, () => void text()); // a part of the page that comes and goes
    let saved = "";
    show()();
    const stop = onUpdate(list, () => {
      saved = JSON.stringify(list.items);
    });
    show()(); // this dropped the record that the saver needs
    list.items[0].done = true;
    flush();
    expect(saved).toBe('[{"done":true}]');
    stop();
  });

  it("a computed value without a reader still sees what changes in an inner store", () => {
    const inner = store({ n: 0 });
    const outer = store({ inner });
    const other = store({ z: 0 });
    const all = computed(() => json(outer));
    const seen: number[] = [];
    const show = () => onUpdate(other, () => void seen.push(all().inner.n));
    const stop = show();
    inner.n++;
    stop();
    inner.n++;
    flush();
    expect(all().inner.n).toBe(2);
    show()(); // it comes back, and goes again
    inner.n++;
    flush();
    expect(all().inner.n).toBe(3);
    const last = show();
    inner.n++;
    flush();
    expect(seen.at(-1)).toBe(4);
    last();
  });

  it("a computed value that throws does not run at each read after its last reader went", () => {
    const list = store({ rows: [], bad: true });
    const other = store({ z: 0 });
    let runs = 0;
    const check = computed(() => {
      runs++;
      if (json(list).bad) throw new Error("bad");
      return "good";
    });
    const read = () => expect(check).toThrow("bad");
    onUpdate(other, read)();
    runs = 0;
    for (let i = 0; i < 20; i++) {
      other.z++; // check() reads nothing of it
      read();
    }
    flush();
    expect(runs).toBeLessThan(2);
    list.bad = false;
    flush();
    expect(check()).toBe("good");
  });

  it("a subscriber can read a computed value of an inner store and then write to it", () => {
    const inner = store({ n: 0 });
    const outer = store({ inner });
    const other = store({ z: 0 });
    const copy = computed(() => json(inner));
    onUpdate(outer, () => void outer.inner);
    inner.n++;
    onUpdate(other, () => {
      copy();
      if (other.z === 1 && inner.n === 1) inner.n++; // once: it reads what it writes, so it runs again
    });
    other.z++;
    flush();
    expect(copy()).toEqual({ n: 2 });
  });
});

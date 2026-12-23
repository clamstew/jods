import { afterEach, describe, expect, it, vi } from "vitest";
import {
  _nodes,
  batch,
  computed,
  flushSync,
  isComputed,
  json,
  raw,
  setAutoBatch,
  store,
  subscribe,
  untracked,
  watch,
} from "../../experimental/core";

/** Subscribe and record what `read` returned on every run. */
function observe<T>(read: () => T) {
  const seen: T[] = [];
  const stop = subscribe(() => {
    seen.push(read());
  });
  return { seen, stop, runs: () => seen.length };
}

afterEach(() => setAutoBatch(false));

describe("store basics", () => {
  it("reads and writes through the proxy, nested objects included", () => {
    const s = store({ count: 0, user: { name: "a", tags: ["x"] } });
    s.count++;
    s.user.name = "b";
    s.user.tags.push("y");
    expect(s.count).toBe(1);
    expect(s.user.name).toBe("b");
    expect(s.user.tags.length).toBe(2);
    expect(s.user.tags[1]).toBe("y");
  });

  it("copies the root one level and mutates nested data in place", () => {
    const init = { a: 1, o: { b: 1 } };
    const s = store(init);
    s.a = 2;
    s.o.b = 2;
    expect(init).toEqual({ a: 1, o: { b: 2 } });
  });

  it("keeps one proxy per object", () => {
    const o = { n: 0 };
    const s = store({ a: o, b: o, list: [o] });
    expect(s.a).toBe(s.b);
    expect(s.list[0]).toBe(s.a);
    expect(s.a).toBe(s.a);
    expect(raw(s.a)).toBe(o);
  });

  it("stores raw values when a proxy is assigned, and keeps identity", () => {
    const s = store<{ a: { n: number }; b: any }>({ a: { n: 1 }, b: null });
    s.b = s.a;
    expect(s.b).toBe(s.a);
    expect(raw(s).b).toBe(raw(s.a));
  });

  it("leaves frozen objects and non-plain objects alone", () => {
    class K {
      v = 1;
    }
    const d = new Date(0);
    const m = new Map();
    const k = new K();
    const f = Object.freeze({ a: 1 });
    const s = store({ d, m, k, f });
    expect(s.d).toBe(d);
    expect(s.m).toBe(m);
    expect(s.k).toBe(k);
    expect(s.f).toBe(f);
  });

  it("supports an array as the root", () => {
    const s = store([1, 2, 3]);
    const o = observe(() => s.length);
    s.push(4);
    expect(o.seen).toEqual([3, 4]);
    expect(Array.isArray(s)).toBe(true);
  });

  it("works with spread, entries, JSON.stringify and for-in", () => {
    const s = store({ a: 1, o: { b: 2 } });
    expect({ ...s }).toEqual({ a: 1, o: { b: 2 } });
    expect(Object.entries(s).map(([k]) => k)).toEqual(["a", "o"]);
    expect(JSON.stringify(s)).toBe('{"a":1,"o":{"b":2}}');
    const keys: string[] = [];
    for (const k in s) keys.push(k);
    expect(keys).toEqual(["a", "o"]);
  });
});

describe("per-path tracking", () => {
  it("runs a subscriber only for the exact path it read", () => {
    const s = store({ rows: [{ n: 0 }, { n: 0 }], other: 1 });
    const o = observe(() => s.rows[0].n);
    s.rows[1].n = 5;
    s.other = 2;
    expect(o.runs()).toBe(1);
    s.rows[0].n = 7;
    expect(o.seen).toEqual([0, 7]);
  });

  it("does not run for an object it only passed through", () => {
    const s = store({ user: { name: "a" } });
    const o = observe(() => s.user && 1);
    s.user.name = "b";
    expect(o.runs()).toBe(1);
    s.user = { name: "c" };
    expect(o.runs()).toBe(2);
  });

  it("follows a replaced branch", () => {
    const s = store({ o: { a: 1 } });
    const o = observe(() => s.o.a);
    const old = s.o;
    s.o = { a: 2 };
    s.o.a = 3;
    old.a = 99; // detached object: nobody reads it any more
    expect(o.seen).toEqual([1, 2, 3]);
  });

  it("skips same-value writes (Object.is)", () => {
    const s = store({ a: 1, n: NaN, z: 0 });
    const o = observe(() => [s.a, s.n, s.z]);
    s.a = 1;
    s.n = NaN;
    expect(o.runs()).toBe(1);
    s.z = -0;
    expect(o.runs()).toBe(2);
  });

  it("tracks dynamic dependencies and drops the ones no longer read", () => {
    const s = store({ flag: true, a: 1, b: 10 });
    const o = observe(() => (s.flag ? s.a : s.b));
    s.b = 11; // not read yet
    expect(o.seen).toEqual([1]);
    s.flag = false;
    expect(o.seen).toEqual([1, 11]);
    s.a = 2; // no longer read
    expect(o.seen).toEqual([1, 11]);
    s.b = 12;
    expect(o.seen).toEqual([1, 11, 12]);
    expect(_nodes(s)).toBe(2); // flag, b — the node for `a` is gone
  });

  it("tracks a key that does not exist yet", () => {
    const s = store<Record<string, number>>({});
    const o = observe(() => s.later);
    s.later = 1;
    expect(o.seen).toEqual([undefined, 1]);
  });

  it("tracks delete", () => {
    const s = store<{ a?: number }>({ a: 1 });
    const o = observe(() => s.a);
    delete s.a;
    delete s.a; // already gone
    expect(o.seen).toEqual([1, undefined]);
  });

  it("tracks `in`", () => {
    const s = store<Record<string, number>>({ a: 1 });
    const o = observe(() => "z" in s);
    s.a = 2;
    s.z = 1;
    delete s.z;
    expect(o.seen).toEqual([false, true, false]);
    // Presence shares its node with the value: a value change re-runs it too.
    s.z = 1;
    s.z = 2;
    expect(o.seen).toEqual([false, true, false, true, true]);
  });

  it("tracks key iteration: Object.keys, for-in and spread", () => {
    const s = store<Record<string, number>>({ a: 1 });
    const keys = observe(() => Object.keys(s).join());
    const forIn = observe(() => {
      const out: string[] = [];
      for (const k in s) out.push(k);
      return out.join();
    });
    const spread = observe(() => JSON.stringify({ ...s }));
    s.a = 2; // a value change is not a key change
    expect(keys.runs()).toBe(1);
    expect(forIn.runs()).toBe(1);
    expect(spread.seen).toEqual(['{"a":1}', '{"a":2}']);
    s.b = 3;
    delete s.a;
    expect(keys.seen).toEqual(["a", "a,b", "b"]);
    expect(forIn.seen).toEqual(["a", "a,b", "b"]);
    expect(spread.seen[spread.seen.length - 1]).toBe('{"b":3}');
  });

  it("notifies readers through either path of a shared object", () => {
    const o = { n: 0 };
    const s = store({ a: o, b: o });
    const viaB = observe(() => s.b.n);
    s.a.n = 1;
    expect(viaB.seen).toEqual([0, 1]);
  });

  it("handles cyclic data", () => {
    const o: any = { n: 0 };
    o.self = o;
    const s = store({ o });
    const seen = observe(() => s.o.self.self.n);
    s.o.n = 1;
    expect(seen.seen).toEqual([0, 1]);
    expect(s.o.self).toBe(s.o);
  });

  it("untracked reads do not subscribe", () => {
    const s = store({ a: 1, b: 1 });
    const o = observe(() => s.a + untracked(() => s.b));
    s.b = 2;
    expect(o.runs()).toBe(1);
    s.a = 2;
    expect(o.seen).toEqual([2, 4]);
  });

  it("releases graph nodes when the last subscriber leaves", () => {
    const s = store({ a: 1, list: [1, 2, 3] });
    const o1 = observe(() => s.a + s.list.length);
    const o2 = observe(() => s.a);
    expect(_nodes(s)).toBe(2);
    expect(_nodes(s.list)).toBe(1);
    o1.stop();
    expect(_nodes(s)).toBe(1);
    expect(_nodes(s.list)).toBe(0);
    o2.stop();
    expect(_nodes(s)).toBe(0);
    s.a = 2;
    expect(o1.runs() + o2.runs()).toBe(2);
  });

  it("switches to a Map for objects with many tracked keys and back", () => {
    const init: Record<string, number> = {};
    for (let i = 0; i < 40; i++) init["k" + i] = i;
    const s = store(init);
    const subs = Object.keys(init).map((k) => observe(() => s[k]));
    expect(_nodes(s)).toBe(40);
    s.k17 = -1;
    expect(subs[17].seen).toEqual([17, -1]);
    expect(subs.reduce((n, o) => n + o.runs(), 0)).toBe(41);
    subs.forEach((o) => o.stop());
    expect(_nodes(s)).toBe(0);
    const again = observe(() => s.k3);
    s.k3 = 33;
    expect(again.seen).toEqual([3, 33]);
  });
});

describe("arrays", () => {
  it("tracks an index and length separately", () => {
    const s = store({ list: [1, 2] });
    const first = observe(() => s.list[0]);
    const len = observe(() => s.list.length);
    s.list.push(3);
    expect(first.runs()).toBe(1);
    expect(len.seen).toEqual([2, 3]);
    s.list[0] = 9;
    expect(first.seen).toEqual([1, 9]);
    expect(len.runs()).toBe(2);
  });

  it("reports what each mutator really changed", () => {
    const s = store({ list: [3, 1, 2] });
    const at1 = observe(() => s.list[1]);
    const whole = observe(() => s.list.join());
    s.list.sort();
    expect(whole.seen).toEqual(["3,1,2", "1,2,3"]);
    expect(at1.seen).toEqual([1, 2]);
    s.list.reverse();
    expect(at1.runs()).toBe(2); // the middle stayed 2
    expect(whole.seen[2]).toBe("3,2,1");
    s.list.unshift(0);
    expect(at1.seen).toEqual([1, 2, 3]);
    expect(s.list.shift()).toBe(0);
    expect(s.list.pop()).toBe(1);
    expect(s.list.splice(0, 1, 7, 8)).toEqual([3]);
    expect(whole.seen[whole.seen.length - 1]).toBe("7,8,2");
    s.list.fill(0);
    expect(whole.seen[whole.seen.length - 1]).toBe("0,0,0");
    s.list.copyWithin(0, 1);
    expect(whole.seen[whole.seen.length - 1]).toBe("0,0,0");
  });

  it("does not notify for mutators that change nothing", () => {
    const s = store({ list: [1, 2, 3], empty: [] as number[] });
    const o = observe(() => s.list.map((x) => x).join() + s.empty.length);
    s.list.sort((a, b) => a - b);
    s.list.push();
    s.list.splice(1, 0);
    s.list.splice(1, 1, 2);
    s.list.fill(3, 2);
    s.empty.pop();
    s.empty.shift();
    s.empty.reverse();
    expect(o.runs()).toBe(1);
  });

  it("notifies one time for a multi-element mutator", () => {
    const s = store({ list: [1, 2, 3] });
    const o = observe(() => s.list[0] + s.list[1] + s.list[2]);
    s.list.fill(0);
    s.list.reverse();
    s.list.splice(0, 3, 4, 5, 6);
    expect(o.seen).toEqual([6, 0, 15]);
  });

  it("truncating length notifies dropped slots", () => {
    const s = store({ list: [1, 2, 3] });
    const last = observe(() => s.list[2]);
    const first = observe(() => s.list[0]);
    s.list.length = 1;
    expect(last.seen).toEqual([3, undefined]);
    expect(first.runs()).toBe(1);
    s.list.length = 0;
    expect(first.seen).toEqual([1, undefined]);
  });

  it("iteration methods see proxies and re-run on membership changes", () => {
    const s = store({ rows: [{ n: 1 }, { n: 2 }] });
    const sum = observe(() => s.rows.reduce((a, r) => a + r.n, 0));
    const mapped = observe(() => s.rows.map((r) => r.n).join());
    const forOf = observe(() => {
      let t = 0;
      for (const r of s.rows) t += r.n;
      return t;
    });
    const found = observe(() => s.rows.find((r) => r.n === 2) === s.rows[1]);
    s.rows[0].n = 10; // via the row proxy handed to the callback
    expect(sum.seen).toEqual([3, 12]);
    expect(mapped.seen).toEqual(["1,2", "10,2"]);
    expect(forOf.seen).toEqual([3, 12]);
    s.rows.push({ n: 5 });
    expect(sum.seen).toEqual([3, 12, 17]);
    s.rows[1] = { n: 0 };
    expect(sum.seen).toEqual([3, 12, 17, 15]);
    expect(found.seen[0]).toBe(true);
    expect(s.rows.filter((r) => r.n > 1)[0]).toBe(s.rows[0]);
    expect(s.rows.some((r) => r === s.rows[2])).toBe(true);
    expect(s.rows.every((r, i, arr) => arr === s.rows && typeof i === "number")).toBe(true);
    expect(s.rows.findIndex((r) => r.n === 5)).toBe(2);
    expect(s.rows.flatMap((r) => [r.n])).toEqual([10, 0, 5]);
    const seen: number[] = [];
    s.rows.forEach(function (this: number[], r) {
      this.push(r.n);
    }, seen);
    expect(seen).toEqual([10, 0, 5]);
    expect(s.rows.reduce((a, b) => (a.n > b.n ? a : b))).toBe(s.rows[0]);
    expect(s.rows.reduceRight((a, r) => a + r.n, "")).toBe("5010");
  });

  it("search methods accept proxies", () => {
    const s = store({ rows: [{ n: 1 }, { n: 2 }] });
    const row = s.rows[1];
    expect(s.rows.indexOf(row)).toBe(1);
    expect(s.rows.includes(row)).toBe(true);
    expect(s.rows.lastIndexOf(s.rows[0])).toBe(0);
    const o = observe(() => s.rows.includes(row));
    s.rows.pop();
    expect(o.seen).toEqual([true, false]);
  });

  it("copying methods return proxies of the same rows", () => {
    const s = store({ rows: [{ n: 1 }, { n: 2 }] });
    expect(s.rows.slice(1)[0]).toBe(s.rows[1]);
    expect([...s.rows][0]).toBe(s.rows[0]);
    expect(s.rows.concat([{ n: 3 }]).length).toBe(3);
    expect(s.rows.concat(s.rows)[2]).toBe(s.rows[0]);
    const [a, b] = s.rows;
    expect(a).toBe(s.rows[0]);
    expect(b).toBe(s.rows[1]);
    expect(Array.from(s.rows.entries())[1][1]).toBe(s.rows[1]);
    expect(Array.from(s.rows.keys())).toEqual([0, 1]);
    expect(s.rows.at(-1)).toBe(s.rows[1]);
    if ((Array.prototype as any).toSorted)
      expect((s.rows as any).toSorted((x: any, y: any) => y.n - x.n)[0]).toBe(s.rows[1]);
  });

  it("at(-1) follows the end of the array", () => {
    const s = store({ list: [1, 2] });
    const o = observe(() => s.list.at(-1));
    s.list.push(3);
    s.list[0] = 0;
    expect(o.seen).toEqual([2, 3]);
  });

  it("sort hands the comparator the same proxies as index access", () => {
    const s = store({ list: [{ n: 2 }, { n: 1 }] });
    const a0 = s.list[0];
    let same = false;
    const ret = s.list.sort((a, b) => {
      same ||= a === a0 || b === a0;
      return a.n - b.n;
    });
    expect(same).toBe(true);
    expect(ret).toBe(s.list);
    expect(s.list[1]).toBe(a0);
  });

  it("returns removed elements as proxies that still work", () => {
    const s = store({ rows: [{ n: 1 }, { n: 2 }] });
    const row = s.rows[1];
    const o = observe(() => row.n);
    expect(s.rows.pop()).toBe(row);
    row.n = 5;
    expect(o.seen).toEqual([2, 5]);
    expect(s.rows.splice(0, 1)[0].n).toBe(1);
  });

  it("delete on an index leaves a hole and notifies", () => {
    const s = store({ list: [1, 2] });
    const o = observe(() => s.list[0]);
    delete (s.list as any)[0];
    expect(o.seen).toEqual([1, undefined]);
    expect(0 in s.list).toBe(false);
    expect(s.list.length).toBe(2);
  });

  it("borrowed array methods fall back to the native behaviour", () => {
    const s = store({ list: [1, 2] });
    const map = s.list.map;
    expect(map.call([1, 2, 3], (x: number) => x * 2)).toEqual([2, 4, 6]);
    const push = s.list.push;
    const plain: number[] = [];
    push.call(plain, 1);
    expect(plain).toEqual([1]);
  });

  it("join and flat track nested arrays, and join survives a cycle", () => {
    const s = store<{ grid: any[] }>({ grid: [[1, 2], [3]] });
    const joined = observe(() => s.grid.join("|"));
    const flat = observe(() => s.grid.flat().length);
    s.grid[1].push(4);
    expect(joined.seen).toEqual(["1,2|3", "1,2|3,4"]);
    expect(flat.seen).toEqual([3, 4]);
    s.grid.push(s.grid);
    expect(typeof s.grid.join()).toBe("string");
  });

  it("concat tracks both arrays", () => {
    const s = store({ a: [1], b: [2] });
    const o = observe(() => s.a.concat(s.b).join());
    s.b.push(3);
    s.a.unshift(0);
    expect(o.seen).toEqual(["1,2", "1,2,3", "0,1,2,3"]);
  });

  it("tells a hole from undefined when a mutator moves them", () => {
    const s = store<{ list: any[] }>({ list: [1, , 3] });
    const visited = observe(() => {
      let n = 0;
      s.list.forEach(() => n++);
      return n;
    });
    const has1 = observe(() => 1 in s.list);
    s.list.fill(undefined, 1, 2);
    expect(visited.seen).toEqual([2, 3]);
    expect(has1.seen).toEqual([false, true]);
  });

  it("nested arrays", () => {
    const s = store({ grid: [[1, 2], [3, 4]] });
    const o = observe(() => s.grid.map((r) => r.join()).join("|"));
    s.grid[1].push(5);
    s.grid.push([6]);
    expect(o.seen).toEqual(["1,2|3,4", "1,2|3,4,5", "1,2|3,4,5|6"]);
  });
});

describe("computed", () => {
  it("is lazy and cached", () => {
    const s = store({ n: 1 });
    const fn = vi.fn(() => s.n * 2);
    const c = computed(fn);
    expect(fn).not.toHaveBeenCalled();
    expect(c()).toBe(2);
    expect(c()).toBe(2);
    expect(fn).toHaveBeenCalledTimes(1);
    s.n = 2;
    s.n = 3;
    expect(fn).toHaveBeenCalledTimes(1);
    expect(c()).toBe(6);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(isComputed(c)).toBe(true);
  });

  it("reads as a property when attached to a store, with `this`", () => {
    const s = store({
      n: 2,
      double: computed(function (this: any) {
        return this.n * 2;
      }),
      inner: { k: 3, triple: computed(function (this: any) {
        return this.k * 3;
      }) },
    });
    expect(s.double).toBe(4);
    expect(s.inner.triple).toBe(9);
    const o = observe(() => s.double + s.inner.triple);
    s.n = 3;
    s.inner.k = 1;
    expect(o.seen).toEqual([13, 15, 9]);
    (s as any).double = 100; // replace the computed with a value
    expect(o.seen[o.seen.length - 1]).toBe(103);
  });

  it("chains and stops at an unchanged value", () => {
    const s = store({ n: 0 });
    const parity = computed(() => s.n % 2);
    const label = computed(() => (parity() ? "odd" : "even"));
    const o = observe(() => label());
    s.n = 2;
    s.n = 4;
    expect(o.seen).toEqual(["even"]);
    s.n = 5;
    expect(o.seen).toEqual(["even", "odd"]);
  });

  it("runs a subscriber once for a diamond, with consistent values", () => {
    const s = store({ n: 1 });
    const a = computed(() => s.n + 1);
    const b = computed(() => s.n * 10);
    const o = observe(() => `${a()}:${b()}`);
    s.n = 2;
    expect(o.seen).toEqual(["2:10", "3:20"]);
  });

  it("re-tracks dynamic dependencies", () => {
    const s = store({ flag: true, a: 1, b: 10 });
    const fn = vi.fn(() => (s.flag ? s.a : s.b));
    const c = computed(fn);
    const o = observe(() => c());
    s.b = 11;
    expect(fn).toHaveBeenCalledTimes(1);
    s.flag = false;
    s.a = 2;
    expect(fn).toHaveBeenCalledTimes(2);
    expect(o.seen).toEqual([1, 11]);
  });

  it("caches an error and recovers when a dependency changes", () => {
    const s = store({ n: 0 });
    const fn = vi.fn(() => {
      if (s.n === 1) throw new Error("bad");
      return s.n;
    });
    const c = computed(fn);
    const o = observe(() => {
      try {
        return c();
      } catch {
        return "E";
      }
    });
    s.n = 1;
    expect(() => c()).toThrow("bad");
    expect(() => c()).toThrow("bad");
    expect(fn).toHaveBeenCalledTimes(2);
    s.n = 2;
    expect(o.seen).toEqual([0, "E", 2]);
  });

  it("does not hang on a cycle", () => {
    const s = store({ n: 1 });
    const a: () => number = computed(() => b() + s.n);
    const b: () => number = computed(() => a() + 1);
    expect(() => a()).not.toThrow();
    expect(() => b()).not.toThrow();
  });

  it("lets go of its sources when its last subscriber leaves", () => {
    const s = store({ n: 1 });
    const c = computed(() => s.n * 2);
    const o = observe(() => c());
    expect(_nodes(s)).toBe(1);
    o.stop();
    expect(_nodes(s)).toBe(0);
    s.n = 5;
    expect(c()).toBe(10);
  });

  it("works across stores", () => {
    const a = store({ x: 1 });
    const b = store({ y: 2 });
    const sum = computed(() => a.x + b.y);
    const o = observe(() => sum());
    a.x = 10;
    b.y = 20;
    expect(o.seen).toEqual([3, 12, 30]);
  });

  it("survives a deep chain", () => {
    const s = store({ n: 0 });
    let c: () => number = computed(() => s.n);
    for (let i = 0; i < 2000; i++) {
      const prev = c;
      c = computed(() => prev() + 1);
    }
    const o = observe(() => c());
    s.n = 1;
    expect(o.seen).toEqual([2000, 2001]);
  });
});

describe("batch", () => {
  it("notifies once at the end of the outermost batch", () => {
    const s = store({ a: 0, b: 0 });
    const o = observe(() => s.a + s.b);
    batch(() => {
      s.a = 1;
      batch(() => {
        s.b = 2;
      });
      expect(o.runs()).toBe(1);
      s.a = 3;
    });
    expect(o.seen).toEqual([0, 5]);
  });

  it("accepts the 3.x call shape batch(store, fn)", () => {
    const s = store({ a: 0 });
    const o = observe(() => s.a);
    batch(s, () => {
      s.a = 1;
      s.a = 2;
    });
    expect(o.seen).toEqual([0, 2]);
  });

  it("reads are never stale inside a batch, computed included", () => {
    const s = store({ n: 0 });
    const double = computed(() => s.n * 2);
    const o = observe(() => double());
    const seen: number[] = [];
    batch(() => {
      s.n = 1;
      seen.push(s.n, double());
      s.n = 2;
      seen.push(s.n, double());
    });
    expect(seen).toEqual([1, 2, 2, 4]);
    expect(o.seen).toEqual([0, 4]);
  });

  it("keeps writes and still notifies when the batch throws", () => {
    const s = store({ n: 0 });
    const o = observe(() => s.n);
    expect(() =>
      batch(() => {
        s.n = 1;
        throw new Error("x");
      })
    ).toThrow("x");
    expect(o.seen).toEqual([0, 1]);
  });

  it("covers every store touched", () => {
    const a = store({ x: 0 });
    const b = store({ y: 0 });
    const o = observe(() => a.x + b.y);
    batch(() => {
      a.x = 1;
      b.y = 1;
    });
    expect(o.seen).toEqual([0, 2]);
  });
});

describe("notification rules", () => {
  it("runs subscribers of one key in subscription order", () => {
    const s = store({ x: 0 });
    const order: string[] = [];
    subscribe(() => void (s.x, order.push("A")));
    subscribe(() => void (s.x, order.push("B")));
    order.length = 0;
    s.x = 1;
    expect(order).toEqual(["A", "B"]);
  });

  it("lets a subscriber unsubscribe itself while running", () => {
    const s = store({ x: 0 });
    let runs = 0;
    const stop = subscribe(() => {
      runs++;
      if (s.x === 1) stop();
    });
    s.x = 1;
    s.x = 2;
    expect(runs).toBe(2);
    expect(_nodes(s)).toBe(0);
  });

  it("does not call a subscriber that another one just removed", () => {
    const s = store({ x: 0 });
    const order: string[] = [];
    let stopB = () => {};
    subscribe(() => {
      order.push("A" + s.x);
      if (s.x === 1) stopB();
    });
    stopB = subscribe(() => void order.push("B" + s.x));
    s.x = 1;
    s.x = 2;
    expect(order).toEqual(["A0", "B0", "A1", "A2"]);
  });

  it("runs a subscriber added during a notification once, then normally", () => {
    const s = store({ x: 0 });
    const order: string[] = [];
    subscribe(() => {
      order.push("outer" + s.x);
      if (s.x === 1) subscribe(() => void order.push("inner" + s.x));
    });
    s.x = 1;
    s.x = 2;
    expect(order).toEqual(["outer0", "outer1", "inner1", "outer2", "inner2"]);
  });

  it("delivers writes made by subscribers until nothing changes", () => {
    const s = store({ n: 0, doubled: 0, log: [] as number[] });
    subscribe(() => {
      s.doubled = s.n * 2;
    });
    const o = observe(() => s.doubled);
    s.n = 2;
    expect(o.seen).toEqual([0, 4]);
    let runs = 0;
    subscribe(() => {
      runs++;
      if (s.n < 10) s.n++;
    });
    expect(s.n).toBe(10);
    expect(s.doubled).toBe(20);
    expect(runs).toBe(9);
  });

  it("a first run that writes what it reads does not re-enter itself", () => {
    const s = store({ n: 0 });
    let depth = 0;
    let maxDepth = 0;
    subscribe(() => {
      depth++;
      maxDepth = Math.max(maxDepth, depth);
      if (s.n < 3) s.n++;
      depth--;
    });
    expect(maxDepth).toBe(1);
    expect(s.n).toBe(3);
  });

  it("stops a runaway loop with an error and stays usable", () => {
    const s = store({ a: 0, b: 0, go: false, other: 0 });
    subscribe(() => {
      if (s.go) s.b = s.a + 1;
    });
    subscribe(() => {
      if (s.go) s.a = s.b + 1;
    });
    expect(() => {
      s.go = true;
    }).toThrow(/re-triggering/);
    const o = observe(() => s.other);
    batch(() => {
      s.go = false;
    });
    s.other = 1;
    expect(o.seen).toEqual([0, 1]);
  });

  it("a throwing subscriber does not stop the others and stays subscribed", () => {
    const s = store({ a: 0 });
    let armed = false;
    subscribe(() => {
      s.a;
      if (armed) throw new Error("boom");
    });
    const o = observe(() => s.a);
    armed = true;
    expect(() => {
      s.a = 1;
    }).toThrow("boom");
    expect(() => {
      s.a = 2;
    }).toThrow("boom");
    expect(o.seen).toEqual([0, 1, 2]);
  });

  it("rethrows the first of several errors after everyone ran", () => {
    const s = store({ a: 0 });
    const ran: string[] = [];
    let armed = false;
    for (const name of ["x", "y", "z"])
      subscribe(() => {
        s.a;
        ran.push(name);
        if (armed) throw new Error(name);
      });
    armed = true;
    ran.length = 0;
    expect(() => {
      s.a = 1;
    }).toThrow("x");
    expect(ran).toEqual(["x", "y", "z"]);
  });

  it("depends on what was read before a throw", () => {
    const s = store({ a: 0, b: 0 });
    let runs = 0;
    subscribe(() => {
      runs++;
      if (s.a === 1) throw new Error("mid");
      s.b;
    });
    expect(() => {
      s.a = 1;
    }).toThrow("mid");
    s.b = 5; // not read by the run that threw
    expect(runs).toBe(2);
    s.a = 2;
    expect(runs).toBe(3);
  });

  it("subscribe rethrows a first-run error and leaves no subscription", () => {
    const s = store({ a: 0 });
    let runs = 0;
    expect(() =>
      subscribe(() => {
        runs++;
        s.a;
        throw new Error("first");
      })
    ).toThrow("first");
    s.a = 1;
    expect(runs).toBe(1);
    expect(_nodes(s)).toBe(0);
  });
});

describe("subscribe(target, callback)", () => {
  it("calls a callback that reads nothing for any change below the target", () => {
    const s = store({ a: 1, b: { c: [{ d: 1 }] } });
    const fn = vi.fn();
    subscribe(s, () => fn());
    s.a = 2;
    s.b.c[0].d = 2;
    s.b.c.push({ d: 3 });
    s.b.c[1].d = 4;
    expect(fn).toHaveBeenCalledTimes(5);
  });

  it("tracks precisely when the callback reads the store", () => {
    const s = store({ a: 1, b: 1 });
    const fn = vi.fn();
    subscribe(s, () => fn(s.a));
    s.b = 2;
    expect(fn).toHaveBeenCalledTimes(1);
    s.a = 2;
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("passes (next, prev) snapshots that share untouched parts", () => {
    const s = store({ rows: [{ n: 0 }, { n: 0 }], meta: { title: "t" } });
    const calls: any[][] = [];
    subscribe(s, (next, prev) => void calls.push([next, prev]));
    expect(calls[0][0]).toEqual({ rows: [{ n: 0 }, { n: 0 }], meta: { title: "t" } });
    expect(calls[0][0]).toBe(calls[0][1]);
    s.rows[0].n = 1;
    const [next, prev] = calls[1];
    expect(prev).toBe(calls[0][0]);
    expect(next).not.toBe(prev);
    expect(next.rows).not.toBe(prev.rows);
    expect(next.rows[0]).not.toBe(prev.rows[0]);
    expect(next.rows[1]).toBe(prev.rows[1]);
    expect(next.meta).toBe(prev.meta);
    expect(prev.rows[0].n).toBe(0);
    expect(next.rows[0].n).toBe(1);
  });

  it("never changes a snapshot it already delivered", () => {
    const s = store({ o: { a: 1 }, list: [1] });
    const kept: any[] = [];
    subscribe(s, (next) => void kept.push(next));
    s.o.a = 2;
    s.list.push(2);
    s.o = { a: 3 };
    expect(kept.map((k) => [k.o.a, k.list.length])).toEqual([[1, 1], [2, 1], [2, 2], [3, 2]]);
  });

  it("can target a nested object", () => {
    const s = store({ a: { n: 0 }, b: { n: 0 } });
    const fn = vi.fn();
    subscribe(s.a, (next) => fn(next.n));
    s.b.n = 1;
    expect(fn).toHaveBeenCalledTimes(1);
    s.a.n = 1;
    expect(fn.mock.calls.map((c) => c[0])).toEqual([0, 1]);
  });

  it("skipInitialCall waits for the first change", () => {
    const s = store({ a: 1 });
    const calls: any[][] = [];
    subscribe(s, (next, prev) => void calls.push([next.a, prev.a]), { skipInitialCall: true });
    expect(calls).toEqual([]);
    s.a = 2;
    expect(calls).toEqual([[2, 1]]);
  });

  it("the snapshot option overrides the parameter check", () => {
    const s = store({ a: 1 });
    const seen: any[] = [];
    subscribe(s, (...args: any[]) => void seen.push(args[0]), { snapshot: true } as any);
    expect(seen[0]).toEqual({ a: 1 });
  });

  it("hears a shared object through both parents", () => {
    const shared = { n: 0 };
    const s = store({ left: { x: shared }, right: { y: shared } });
    const left = vi.fn();
    const right = vi.fn();
    subscribe(s.left, () => left());
    subscribe(s.right, () => right());
    s.left.x.n = 1;
    expect(left).toHaveBeenCalledTimes(2);
    expect(right).toHaveBeenCalledTimes(2);
  });

  it("follows objects as they enter and leave the tree", () => {
    const s = store<{ rows: { n: number }[]; slot: any }>({ rows: [{ n: 0 }], slot: null });
    const fn = vi.fn();
    subscribe(s.rows, () => fn());
    const row = s.rows[0];
    s.rows.pop();
    expect(fn).toHaveBeenCalledTimes(2);
    row.n = 1; // detached
    expect(fn).toHaveBeenCalledTimes(2);
    s.rows.push(row);
    row.n = 2;
    expect(fn).toHaveBeenCalledTimes(4);
    s.rows.splice(0, 1, { n: 9 });
    row.n = 3; // replaced
    expect(fn).toHaveBeenCalledTimes(5);
    s.rows[0].n = 10;
    expect(fn).toHaveBeenCalledTimes(6);
    s.rows.unshift(row);
    s.rows.length = 1; // drops { n: 10 }
    const dropped = fn.mock.calls.length;
    row.n = 4;
    expect(fn).toHaveBeenCalledTimes(dropped + 1);
    s.rows.fill({ n: 0 } as any);
    row.n = 5; // filled over
    expect(fn).toHaveBeenCalledTimes(dropped + 2);
  });

  it("an object held twice stays attached until both are gone", () => {
    const o = { n: 0 };
    const s = store<{ a: any; b: any }>({ a: o, b: o });
    const fn = vi.fn();
    subscribe(s, () => fn());
    const p = s.a;
    s.a = null;
    p.n = 1; // still reachable through b
    expect(fn).toHaveBeenCalledTimes(3);
    s.b = null;
    p.n = 2;
    expect(fn).toHaveBeenCalledTimes(4);
  });

  it("handles cyclic data", () => {
    const o: any = { n: 0, kids: [] };
    o.self = o;
    o.kids.push(o);
    const s = store({ o });
    const calls: any[] = [];
    subscribe(s, (next) => void calls.push(next));
    s.o.kids[0].n = 1;
    expect(calls.length).toBe(2);
    expect(calls[1].o.self).toBe(calls[1].o);
    expect(calls[1].o.kids[0]).toBe(calls[1].o);
    expect(calls[1].o.n).toBe(1);
    expect(calls[0].o.n).toBe(0);
  });

  it("coalesces writes in a batch into one call", () => {
    const s = store({ rows: [{ n: 0 }, { n: 0 }] });
    const fn = vi.fn();
    subscribe(s, (next) => fn(next.rows.map((r: any) => r.n).join()));
    batch(() => {
      s.rows[0].n = 1;
      s.rows[1].n = 2;
      s.rows[0].n = 3;
    });
    expect(fn.mock.calls.map((c) => c[0])).toEqual(["0,0", "3,2"]);
  });

  it("sees writes that land between two of its runs in one batch", () => {
    const s = store({ a: { n: 0 }, late: 0 });
    const fn = vi.fn();
    batch(() => {
      s.a.n = 1;
      subscribe(s, () => fn(), { skipInitialCall: true });
      s.a.n = 2;
    });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("rejects a target that is not part of a store", () => {
    expect(() => subscribe({} as any, () => {})).toThrow(TypeError);
  });

  it("stops", () => {
    const s = store({ a: 1 });
    const fn = vi.fn();
    const stop = subscribe(s, () => fn());
    stop();
    s.a = 2;
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe("json", () => {
  it("returns plain data with computed values resolved at every depth", () => {
    const s = store({
      a: 1,
      total: computed(function (this: any) {
        return this.a + 1;
      }),
      o: { list: [1, { deep: computed(() => 7) }] },
    });
    const j = json(s);
    expect(j).toEqual({ a: 1, total: 2, o: { list: [1, { deep: 7 }] } });
    expect(JSON.stringify(s)).toBe('{"a":1,"total":2,"o":{"list":[1,{"deep":7}]}}');
    expect(Object.getPrototypeOf(j)).toBe(Object.prototype);
  });

  it("returns the same object until something changes, then shares what did not", () => {
    const s = store({ rows: [{ n: 0 }, { n: 0 }], meta: { t: 1 } });
    const a = json(s);
    expect(json(s)).toBe(a);
    s.rows[1].n = 1;
    const b = json(s);
    expect(b).not.toBe(a);
    expect(b.rows[0]).toBe(a.rows[0]);
    expect(b.meta).toBe(a.meta);
    expect(a.rows[1].n).toBe(0);
    expect(json(s.rows)).toBe(b.rows);
    s.rows[1].n = 1; // no change
    expect(json(s)).toBe(b);
  });

  it("keeps cycles and shared references", () => {
    const shared = { n: 1 };
    const o: any = { shared, again: shared };
    o.self = o;
    const s = store({ o });
    const j: any = json(s);
    expect(j.o.self).toBe(j.o);
    expect(j.o.shared).toBe(j.o.again);
    expect(json(s)).toBe(j);
    s.o.shared.n = 2;
    const k: any = json(s);
    expect(k.o.again.n).toBe(2);
    expect(k.o.self).toBe(k.o);
    expect(j.o.shared.n).toBe(1);
  });

  it("keeps identity while a computed is unchanged and updates when it moves", () => {
    const other = store({ x: 1 });
    const s = store({ a: 1, nested: { fromOther: computed(() => other.x * 2) }, plain: { p: 1 } });
    const a = json(s);
    expect(json(s)).toBe(a);
    other.x = 2;
    const b = json(s);
    expect(b.nested.fromOther).toBe(4);
    expect(a.nested.fromOther).toBe(2);
    expect(b).not.toBe(a);
    expect(b.plain).toBe(a.plain);
  });

  it("notices a computed added after the first snapshot", () => {
    const other = store({ x: 1 });
    const s = store<{ o: any }>({ o: { a: 1 } });
    expect(json(s)).toEqual({ o: { a: 1 } });
    s.o.c = computed(() => other.x + 1);
    expect(json(s).o.c).toBe(2);
    other.x = 5;
    expect(json(s).o.c).toBe(6);
  });

  it("inside a subscriber it depends on everything below", () => {
    const other = store({ x: 1 });
    const s = store({ o: { a: 1, c: computed(() => other.x) }, b: 1 });
    const o = observe(() => JSON.stringify(json(s.o)));
    s.b = 2;
    expect(o.runs()).toBe(1);
    s.o.a = 2;
    other.x = 3;
    expect(o.seen).toEqual(['{"a":1,"c":1}', '{"a":2,"c":1}', '{"a":2,"c":3}']);
  });

  it("copies plain data that is not a store, snapshots stores inside it", () => {
    const s = store({ a: 1 });
    const cyc: any = { s, list: [1] };
    cyc.self = cyc;
    const j: any = json(cyc);
    expect(j.s).toEqual({ a: 1 });
    expect(j.self).toBe(j);
    expect(j.list).not.toBe(cyc.list);
    expect(json(5)).toBe(5);
    expect(json(null)).toBe(null);
  });

  it("is not affected by snapshots taken in the middle of a batch", () => {
    const s = store({ a: { n: 0 } });
    const fn = vi.fn();
    subscribe(s, (next) => fn(next.a.n));
    batch(() => {
      s.a.n = 1;
      expect(json(s).a.n).toBe(1);
      s.a.n = 2;
      expect(json(s).a.n).toBe(2);
    });
    expect(fn.mock.calls.map((c) => c[0])).toEqual([0, 2]);
  });
});

describe("watch", () => {
  it("reports a change without re-reading until asked", () => {
    const s = store({ a: 1, b: 1 });
    const notify = vi.fn();
    const w = watch(notify);
    expect(w.track(() => s.a)).toBe(1);
    s.b = 2;
    expect(notify).not.toHaveBeenCalled();
    s.a = 2;
    s.a = 3;
    expect(notify).toHaveBeenCalledTimes(2);
    expect(w.track(() => s.b)).toBe(2); // now depends on b only
    s.a = 4;
    expect(notify).toHaveBeenCalledTimes(2);
    s.b = 3;
    expect(notify).toHaveBeenCalledTimes(3);
    w.stop();
    s.b = 4;
    expect(notify).toHaveBeenCalledTimes(3);
    expect(_nodes(s)).toBe(0);
  });
});

describe("delivery modes", () => {
  it("default: a subscriber has run by the time the write returns", () => {
    const s = store({ a: 0 });
    const o = observe(() => s.a);
    s.a = 1;
    expect(o.seen).toEqual([0, 1]);
  });

  it("auto batch: delivery waits for a microtask and coalesces", async () => {
    setAutoBatch(true);
    const s = store({ a: 0, rows: [{ n: 0 }] });
    const double = computed(() => s.a * 2);
    const o = observe(() => s.a + s.rows[0].n);
    for (let i = 1; i <= 1000; i++) s.a = i;
    s.rows[0].n = 5;
    expect(s.a).toBe(1000); // reads are never stale
    expect(double()).toBe(2000);
    expect(o.seen).toEqual([0]);
    await Promise.resolve();
    expect(o.seen).toEqual([0, 1005]);
  });

  it("auto batch: flushSync delivers at once", async () => {
    setAutoBatch(true);
    const s = store({ a: 0 });
    const o = observe(() => s.a);
    s.a = 1;
    flushSync();
    expect(o.seen).toEqual([0, 1]);
    await Promise.resolve();
    expect(o.seen).toEqual([0, 1]);
  });

  it("auto batch: batch() does not force a synchronous delivery", async () => {
    setAutoBatch(true);
    const s = store({ a: 0 });
    const o = observe(() => s.a);
    batch(() => {
      s.a = 1;
    });
    expect(o.runs()).toBe(1);
    await Promise.resolve();
    expect(o.seen).toEqual([0, 1]);
  });
});

describe("snapshots of data that holds computed values", () => {
  it("stays correct when a computed sits on a cycle", () => {
    const other = store({ x: 1 });
    const a: any = { name: "a", fromOther: computed(() => other.x * 10) };
    const b: any = { name: "b", a };
    a.b = b;
    const s = store({ a });
    const j1: any = json(s);
    expect(j1.a.fromOther).toBe(10);
    expect(j1.a.b.a).toBe(j1.a);
    other.x = 2;
    const j2: any = json(s);
    expect(j2.a.fromOther).toBe(20);
    expect(j2.a.b.a).toBe(j2.a);
    expect(j1.a.fromOther).toBe(10);
    s.a.b.name = "B";
    const j3: any = json(s);
    expect(j3.a.b.name).toBe("B");
    expect(j3.a.b.a.b.name).toBe("B");
    expect(j2.a.b.name).toBe("b");
  });
});

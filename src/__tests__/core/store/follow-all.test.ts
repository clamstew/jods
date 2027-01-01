/**
 * A subscriber whose run reads nothing keeps what it followed before: keys,
 * other stores, or everything (#498).
 */
import { describe, expect, it } from "vitest";
import { computed, json, store, flush, onUpdate } from "../../../index";
import { sync, type Link } from "../../../live";
import { follow } from "../../helpers/follow";

const start = () => ({
  mine: store<any>({ a: 0, b: 0, deep: { n: 0 } }),
  other: store<any>({ x: 0, y: 0 }),
});
type Stores = ReturnType<typeof start>;

const reads: Record<string, (stores: Stores) => unknown> = {
  a: ({ mine }) => mine.a,
  all: ({ mine }) => json(mine),
  x: ({ other }) => other.x,
};
const writes: Record<string, (stores: Stores) => unknown> = {
  a: ({ mine }) => mine.a++,
  b: ({ mine }) => mine.b++,
  deep: ({ mine }) => mine.deep.n++,
  x: ({ other }) => other.x++,
  y: ({ other }) => other.y++,
};

/** Which writes call a subscriber whose runs read this. The last one repeats. */
function follows(runs: string[]) {
  const stores = start();
  let run = 0;
  let calls = 0;
  onUpdate(stores.mine, () => {
    calls++;
    const names = runs[Math.min(run++, runs.length - 1)];
    for (const name of names.split(" ").filter(Boolean)) reads[name](stores);
  });
  // Until it is at the last one. Each of these keys is read by some run
  while (run < runs.length) {
    const before = run;
    stores.mine.a++;
    flush();
    if (run === before) stores.other.x++;
  }
  return Object.keys(writes)
    .filter((name) => {
      // Twice, because the first call can change what it follows
      const [first, second] = [1, 2].map(() => {
        calls = 0;
        writes[name](stores);
        flush();
        return calls;
      });
      expect(second, name).toBe(first);
      expect(first, name).toBeLessThan(2);
      return first;
    })
    .join(" ");
}

describe("a run that reads nothing", () => {
  it("on the first run follows the whole store, and on a later run hears of every key it read before (#730)", () => {
    const first = store({ a: 0, b: 0 });
    let firstCalls = 0;
    onUpdate(first, () => {
      firstCalls++;
    });
    first.b = 1;
    flush();
    expect(firstCalls).toBe(2);

    const later = store({ a: 0, b: 0 });
    let skip = false, laterCalls = 0;
    onUpdate(later, () => {
      laterCalls++;
      if (skip) return;
      void later.a;
    });
    skip = true;
    later.a = 1;
    flush();
    expect(laterCalls).toBe(2);
    later.b = 1;
    flush();
    expect(laterCalls).toBe(3);
  });

  // Since 7.0 it then hears of everything in the stores that it read before: one run too many, never one too few
  it.each([
    ["nothing from the start", [""], "a b deep"],
    ["a key, then nothing", ["a", ""], "a b deep"],
    ["nothing, a key, then nothing", ["", "a", ""], "a b deep"],
    ["everything, then nothing", ["all", ""], "a b deep"],
    ["everything, a key, then nothing", ["all", "a", ""], "a b deep"],
    ["another store, then nothing", ["x", ""], "x y"],
    ["a key and another store, then nothing", ["a x", ""], "a b deep x y"],
    ["everything and another store each time", ["all x"], "a b deep x"],
  ])("%s", (_, runs, expected) => {
    expect(follows(runs)).toBe(expected);
  });

  // In 4.7.1 it forgot that it follows everything
  it.each([
    ["everything and a key, then nothing", ["all a", ""], "a b deep"],
    ["everything and another store, then nothing", ["all x", ""], "a b deep x y"],
    ["everything, a key and another store, then nothing", ["all a x", ""], "a b deep x y"],
  ])("%s", (_, runs, expected) => {
    expect(follows(runs)).toBe(expected);
  });

  it("a computed, then nothing: (state, prev) still gets every change", () => {
    const { mine } = start();
    const total = computed(() => mine.a + 1);
    const calls: string[] = [];
    let first = true;
    // In 4.7.1 only a change of `total` called it from the second run on
    follow(mine, (_state: unknown, _prev: unknown) => {
      calls.push("state");
      if (first) total();
    });
    // Without arguments it follows what it reads
    onUpdate(mine, () => {
      calls.push("none");
      if (first) total();
    });
    first = false;
    for (let i = 0; i < 2; i++) {
      calls.length = 0;
      mine.a++;
      flush();
      expect(calls.sort()).toEqual(["none", "state"]);
      calls.length = 0;
      mine.b++;
      flush();
      expect(calls).toContain("state");
    }
  });

  it("a subscriber added inside another one: each keeps its own", () => {
    const { mine } = start();
    const calls: string[] = [];
    let outer = 0;
    let inner = 0;
    onUpdate(mine, () => {
      calls.push("outer");
      if (outer++) return;
      void mine.a;
      onUpdate(mine, () => {
        calls.push("inner");
        if (!inner++) json(mine);
      });
    });
    for (let i = 0; i < 2; i++) {
      calls.length = 0;
      mine.a++;
      flush();
      expect(calls.sort()).toEqual(["inner", "outer"]);
      calls.length = 0;
      mine.b++;
      flush();
      expect(calls).toContain("inner");
    }
  });

  it("a subscriber that runs inside another one's run: each keeps its own", () => {
    const { mine, other } = start();
    const calls: string[] = [];
    let runs = 0;
    onUpdate(other, () => {
      calls.push("other");
      if (runs++) return;
      void other.x;
    });
    onUpdate(mine, () => {
      calls.push("mine");
      other.x = mine.a;
    });
    for (let i = 0; i < 2; i++) {
      calls.length = 0;
      mine.a++;
      flush();
      expect(calls.sort()).toEqual(["mine", "other"]);
      calls.length = 0;
      mine.b++;
      flush();
      expect(calls).toEqual([]);
    }
  });
});

it("sync() keeps sending when the channel delivers inside postMessage() (#498)", () => {
  const x = new EventTarget() as EventTarget & Link, y = new EventTarget() as EventTarget & Link;
  x.postMessage = (data) => y.dispatchEvent(new MessageEvent("message", { data }));
  y.postMessage = (data) => x.dispatchEvent(new MessageEvent("message", { data }));
  const a = store({ box: { n: 0 }, more: 0 });
  const b = store({ box: { n: 0 }, more: 0 });
  const stops = [sync(a, x), sync(b, y)];

  a.box.n = 1;
  flush();
  b.box.n = 2;
  flush();
  a.box.n = 3;
  flush();
  expect(json(b)).toEqual({ box: { n: 3 }, more: 0 });
  a.more = 4;
  flush();
  b.box.n = 5;
  flush();
  a.box.n = 6;
  flush();
  expect(json(a)).toEqual({ box: { n: 6 }, more: 4 });
  expect(json(b)).toEqual(json(a));
  stops.forEach((stop) => stop());
});

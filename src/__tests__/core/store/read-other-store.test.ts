/**
 * A subscriber of one store that reads another store as a whole, with json()
 * or getState(), follows all of both (#330). 5.0 will follow only what it reads
 * of its own store, but in 4.x an app may count on those calls.
 */
import { describe, expect, it, vi } from "vitest";
import { computed, json, store } from "../../../index";
import { batch } from "../../../batch";
import { history } from "../../../history";
import { sync } from "../../../sync";
import { persist } from "../../../persist/local";
import { STORE_CTX } from "../../../core/store/store-meta";

const start = () => {
  const mine = store<any>({
    a: 0,
    b: 0,
    list: [{ n: 0 }],
    rows: computed(function (this: any) {
      return this.list.filter((row: any) => row);
    }),
  });
  return {
    mine,
    kept: mine.list[0],
    other: store<any>({ x: 0, deep: { n: 0 } }),
  };
};
type Stores = ReturnType<typeof start>;

const whole: Record<string, (stores: Stores) => unknown> = {
  "json(other)": ({ other }) => json(other),
  "other.getState()": ({ other }) => other.getState(),
  "JSON.stringify(other)": ({ other }) => JSON.stringify(other),
};
/** A copy of what it read then. */
const shown = (value: unknown) =>
  JSON.parse(typeof value === "string" ? value : JSON.stringify(value));

const writes: Record<string, (stores: Stores) => unknown> = {
  a: ({ mine }) => mine.a++,
  b: ({ mine }) => mine.b++,
  row: ({ mine }) => mine.list[0].n++,
  x: ({ other }) => other.x++,
  deep: ({ other }) => other.deep.n++,
  new: ({ other }) => (other.extra = 1),
  gone: ({ other }) => delete other.extra,
  set: ({ other }) => other.setState({ x: -1, deep: { n: -1 } }),
};
const OTHER = "x deep new gone set";

/** Which writes call it. None may call it twice. */
function follows(subscribe: (stores: Stores, called: () => void) => void) {
  const stores = start();
  let calls = 0;
  subscribe(stores, () => calls++);
  return Object.keys(writes)
    .filter((name) => {
      calls = 0;
      writes[name](stores);
      expect(calls, name).toBeLessThan(2);
      return calls;
    })
    .join(" ");
}

describe.each(Object.entries(whole))("a subscriber that reads %s", (_, read) => {
  it.each<[string, (stores: Stores) => unknown]>([
    ["nothing of its own store", () => {}],
    ["a key of its own store", ({ mine }) => mine.a],
    ["its own store as a whole", ({ mine }) => json(mine)],
    ["a row that it kept", ({ kept }) => kept.n],
    ["the rows of a computed", ({ mine }) => mine.rows[0].n],
  ])("and %s", (_name, own) => {
    for (const reads of [[own, read], [read, own]])
      expect(
        follows((stores, called) =>
          stores.mine.subscribe(() => {
            called();
            for (const run of reads) run(stores);
          })
        )
      ).toBe(`a b row ${OTHER}`);
  });

  it("and takes (state)", () => {
    expect(
      follows((stores, called) =>
        stores.mine.subscribe((_state: unknown) => {
          called();
          read(stores);
        })
      )
    ).toBe(`a b row ${OTHER}`);
  });

  it("in a computed()", () => {
    expect(
      follows((stores, called) => {
        const last = computed(() => read(stores));
        store<any>({}).subscribe(() => {
          called();
          last();
        });
      })
    ).toBe(OTHER);
  });

  it("is called once for a batch, with the new values", () => {
    const stores = start();
    const { mine, other } = stores;
    const seen: any[] = [];
    mine.subscribe(() => void seen.push(shown(read(stores))));
    batch(other, () => {
      other.x = 1;
      other.deep.n = 2;
      other.setState({ x: 3 });
      expect(seen).toHaveLength(1);
    });
    expect(seen).toEqual([
      { x: 0, deep: { n: 0 } },
      { x: 3, deep: { n: 2 } },
    ]);
  });

  it("stops when it reads something else, or unsubscribes", () => {
    const stores = start();
    const { mine, other } = stores;
    const run = vi.fn(() => void (mine.a ? mine.b : read(stores)));
    mine.subscribe(run);
    const readers = (other as any)[STORE_CTX].al;
    mine.a = 1; // it reads `mine.b` now
    run.mockClear();
    other.x++;
    expect(run).not.toHaveBeenCalled();
    expect(readers.size).toBe(0);

    const off = mine.subscribe(() => void read(stores));
    expect(readers.size).toBe(1);
    off();
    expect(readers.size).toBe(0);
  });

  it("keeps following after a run that throws or reads nothing", () => {
    const stores = start();
    const { mine, other } = stores;
    let mode = "read";
    const run = vi.fn(() => {
      if (mode === "read") read(stores);
      if (mode === "throw") throw new Error("no");
    });
    mine.subscribe(run);
    mode = "throw";
    expect(() => other.x++).toThrow("no");
    mode = "nothing";
    other.deep.n++;
    other.deep.n++;
    expect(run).toHaveBeenCalledTimes(4);
  });

  it("follows an undo", () => {
    const stores = start();
    const { mine, other } = stores;
    const h = history(other);
    other.deep.n = 5;
    const seen: any[] = [];
    mine.subscribe(() => void seen.push(shown(read(stores))));
    h.undo();
    expect(seen.at(-1)).toEqual({ x: 0, deep: { n: 0 } });
  });
});

describe("a subscriber that writes to the store it reads ends", () => {
  let value = 0; // each write has a new one
  const reads: [string, (s: any, key: string) => unknown][] = [
    ["json()", (s) => json(s)],
    ["a key", (s, key) => [s[key], s.y]],
  ];
  /** Calls after one write to each store. */
  const calls = (stores: Stores, count: { n: number }) =>
    ["mine.a", "other.x"].map((where) => {
      count.n = 0;
      if (where === "mine.a") stores.mine.a++;
      else stores.other.x++;
      return count.n;
    });

  it.each(reads)("one that reads %s", (_, read) => {
    const stores = start();
    const { mine, other } = stores;
    const count = { n: 0 };
    mine.subscribe(() => {
      count.n++;
      read(other, "x");
      other.y = ++value;
    });
    // Once more for its own write, then it ends
    expect(calls(stores, count)[1]).toBe(2);
  });

  it.each(reads)("two that read %s and write crosswise", (_, read) => {
    const stores = start();
    const { mine, other } = stores;
    const count = { n: 0 };
    mine.subscribe(() => {
      count.n++;
      read(other, "x");
      other.y = ++value;
    });
    other.subscribe(() => {
      count.n++;
      read(mine, "a");
      mine.y = ++value;
    });
    expect(Math.max(...calls(stores, count))).toBeLessThan(12);
  });
});

describe("a subscriber that calls jods for another store is not called again for that", () => {
  const socket = () => ({ send() {}, onmessage: null, readyState: 1 }) as any;
  it.each<[string, (s: any, h: any) => unknown]>([
    ["h.undo()", (_, h) => h.undo()],
    ["history(other)", (s) => history(s)],
    ["sync(socket, other)", (s) => sync(socket(), s)],
    ["persist(other)", (s) => persist(s, "read-other", { debounceMs: 1e6 })],
    ["json(other), then other.subscribe()", (s) => (json(s), s.subscribe(() => {}))],
    ["other.subscribe(), then json(other)", (s) => (s.subscribe(() => {}), json(s))],
  ])("%s", (_, call) => {
    const { mine, other } = start();
    const h = history(other);
    other.x = 1;
    other.x = 2;
    const run = vi.fn(() => void call(other, h));
    mine.subscribe(run);
    other.x = 3;
    other.deep.n = 4;
    expect(run).toHaveBeenCalledTimes(1);
    expect(other.x).toBe(3);
  });
});

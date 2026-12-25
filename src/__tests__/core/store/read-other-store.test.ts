/**
 * A subscriber of one store that reads another store as a whole, with json()
 * or getState(): it follows all of that one, and of its own store what it reads
 * there (#330).
 */
import { describe, expect, it, vi } from "vitest";
import { computed, json, store } from "../../../index";
import { batch } from "../../../batch";
import { history } from "../../../history";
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
  it.each<[string, (stores: Stores) => unknown, string]>([
    ["nothing of its own store", () => {}, OTHER],
    ["a key of its own store", ({ mine }) => mine.a, `a ${OTHER}`],
    ["its own store as a whole", ({ mine }) => json(mine), `a b row ${OTHER}`],
    // What it reads there is not in the list of its keys, so every change calls
    ["a row that it kept", ({ kept }) => kept.n, `a b row ${OTHER}`],
    ["the rows of a computed", ({ mine }) => mine.rows[0].n, `a b row ${OTHER}`],
  ])("and %s", (_name, own, expected) => {
    for (const reads of [[own, read], [read, own]])
      expect(
        follows((stores, called) =>
          stores.mine.subscribe(() => {
            called();
            for (const run of reads) run(stores);
          })
        )
      ).toBe(expected);
  });

  it("and takes (state): every change of its own store", () => {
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

it("two stores that read each other and write: it ends", () => {
  const { mine, other } = start();
  let calls = 0;
  mine.subscribe(() => {
    json(other);
    mine.b = ++calls;
  });
  other.subscribe(() => {
    json(mine);
    other.deep.n = ++calls;
  });
  calls = 0;
  mine.a++;
  other.x++;
  expect(calls).toBeLessThan(12);
});

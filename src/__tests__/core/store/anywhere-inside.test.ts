import { afterEach, describe, expect, it } from "vitest";
import { history } from "../../../history";
import { flush, onUpdate, store } from "../../../index";
import { persist as share } from "../../../live";
import { persist as save } from "../../../persist";

/** Nobody has read the inner store through the outer one yet. */
const places: Record<string, (inner: any) => any> = {
  "under a key": (inner) => store({ inner }),
  "in a list": (inner) => store({ rows: [inner] }),
  "in an object": (inner) => store({ map: { a: inner } }),
  "in a row": (inner) => store({ rows: [{ id: "1", inner }] }),
  "in a list of a store in a list": (inner) => store({ rows: [store({ list: [inner] })] }),
  "in a row that came later": (inner) => {
    const outer: any = store({ rows: [] });
    outer.rows.push({ id: "1", inner });
    return outer;
  },
  "in a list that came later": (inner) => {
    const outer: any = store({ rows: [] });
    outer.rows = [{ id: "1", list: [inner] }];
    return outer;
  },
  "in something that points to itself": (inner) => {
    const outer: any = store({ rows: [] });
    const row: any = { inner };
    Object.defineProperty(row, "me", { value: row, enumerable: false });
    outer.rows.push(row);
    return outer;
  },
};

describe.each(Object.keys(places))("a store %s of another store", (place) => {
  const both = () => {
    const inner = store({ id: "i", n: 0 });
    return { inner, outer: places[place](inner) };
  };
  afterEach(() => localStorage.clear());

  it("is followed by who takes the outer one as JSON", () => {
    const { inner, outer } = both();
    let text = "";
    onUpdate(outer, () => {
      text = JSON.stringify(outer);
    });
    inner.n++;
    flush();
    expect(text).toContain('"n":1');
  });

  it("is followed by who reads nothing", () => {
    const { inner, outer } = both();
    let runs = 0;
    onUpdate(outer, () => {
      runs++;
    });
    inner.n++;
    flush();
    expect(runs).toBe(2);
  });

  it("is in the undo of the outer one", () => {
    const { inner, outer } = both();
    const h = history(outer);
    flush();
    inner.n++;
    flush();
    h.undo();
    expect(inner.n).toBe(0);
    h.redo();
    expect(inner.n).toBe(1);
  });

  it("is saved with the outer one", () => {
    const { inner, outer } = both();
    const off = save(outer, "outer");
    inner.n++;
    flush();
    off();
    expect(localStorage.getItem("outer")).toContain('"n":1');
  });

  it("is saved with the outer one by jods/live", () => {
    const { inner, outer } = both();
    const off = share(outer, "outer");
    inner.n++;
    flush();
    off();
    const again = both().outer;
    share(again, "outer")();
    expect(JSON.stringify(again)).toContain('"n":1');
  });
});

it("a store under a Symbol key keeps its own readers, and is no part of the outer one", () => {
  const key = Symbol("note"), inner = store({ n: 0 }), outer: any = store({ m: 0, [key]: inner }), undo = history(outer);
  let own = 0, through = 0, nothing = 0;
  onUpdate(inner, () => {
    own = inner.n;
  });
  onUpdate(outer, () => {
    through = outer[key].n;
  });
  onUpdate(outer, () => {
    nothing++;
  });
  inner.n = 5;
  flush();
  expect({ own, through, nothing, text: JSON.stringify(outer), undo: undo.canUndo }).toEqual({ own: 5, through: 5, nothing: 1, text: '{"m":0}', undo: false });
});

it("a getter in a row does not run when the row comes in", () => {
  let runs = 0;
  const s: any = store({
    rows: [
      {
        a: 1,
        get twice() {
          runs++;
          return this.a * 2;
        },
      },
    ],
  });
  expect(runs).toBe(0);
  expect(s.rows[0].twice).toBe(2);
});

it("data that points to itself can be in a store", () => {
  const a: any = { n: 1, list: [] };
  a.list.push({ up: a });
  const inner = store({ n: 0 });
  a.inner = inner;
  const warn = console.warn;
  console.warn = () => {};
  const s: any = store({ a });
  console.warn = warn;
  let runs = 0;
  onUpdate(s, () => {
    runs++;
  });
  inner.n++;
  flush();
  expect(runs).toBe(2);
  expect(s.a.list[0].up.n).toBe(1);
});

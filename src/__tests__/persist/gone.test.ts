// What the code starts with and somebody takes away: it is still gone after a reload, and something new in the code comes
import { beforeEach, describe, expect, it } from "vitest";
import { flush, store } from "../../index";
import { persist } from "../../live";

beforeEach(() => localStorage.clear());

describe("jods/live", () => {
  const load = (start: any) => {
    const s = store<any>(start), end = persist(s, "k");
    return [s, () => (flush(), end())] as const;
  };
  /** What a page shows that starts with `next`, after `change` was made on one that started with `start`. */
  const after = (start: () => any, change: (s: any) => void, next = start) => {
    const [s, end] = load(start());
    change(s);
    end();
    const [again, stop] = load(next());
    const out = JSON.parse(JSON.stringify(again));
    stop();
    return out;
  };
  const start = () => ({ votes: { a: 1, b: -1 } as any, list: [{ id: 1, note: "x" }, { id: 2 }], ui: { theme: "light" } as any, name: "Ada" as any });

  it("a key of the code that was deleted stays away", () => {
    expect(after(start, (s) => delete s.votes.a).votes).toEqual({ b: -1 });
    localStorage.clear();
    expect(after(start, (s) => { delete s.votes.a; delete s.votes.b; }).votes).toEqual({});
    localStorage.clear();
    expect(after(start, (s) => delete s.name)).not.toHaveProperty("name");
  });

  it("also after a second reload, and when something else is changed then", () => {
    after(start, (s) => delete s.votes.a);
    expect(after(start, (s) => (s.name = "Bo")).votes).toEqual({ b: -1 });
    expect(after(start, () => {})).toMatchObject({ votes: { b: -1 }, name: "Bo" });
  });

  it("put back, it is there", () => {
    after(start, (s) => delete s.votes.a);
    after(start, (s) => (s.votes.a = 5));
    expect(after(start, () => {}).votes).toEqual({ a: 5, b: -1 });
  });

  it("what is new in the code comes, at each depth", () => {
    const next = () => ({ ...start(), votes: { a: 1, b: -1, c: 3 }, ui: { theme: "light", size: 2 }, more: [] });
    expect(after(start, (s) => { delete s.votes.a; s.ui.theme = "dark"; }, next)).toEqual({ ...next(), votes: { b: -1, c: 3 }, ui: { theme: "dark", size: 2 } });
  });

  it("a store that is an object by id", () => {
    expect(after(() => ({ a: { n: 1 }, b: { n: 2 } }), (s) => { delete s.a; delete s.b; })).toEqual({});
  });

  it("the rows of a list", () => {
    expect(after(start, (s) => s.list.shift()).list).toEqual([{ id: 2 }]);
    localStorage.clear();
    expect(after(start, (s) => delete s.list[0].note).list).toEqual([{ id: 1 }, { id: 2 }]);
  });
});

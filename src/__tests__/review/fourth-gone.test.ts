import { beforeEach, describe, expect, it } from "vitest";
import { flush, json, store } from "../..";
import { persist as live } from "../../live";
import { persist as small } from "../../persist";

beforeEach(() => localStorage.clear());

/** The data of a page that starts with `start` and ends after `change`. */
const page = (persist: any, start: any, change?: (s: any) => void) => {
  const s: any = store(start), end = persist(s, "k"), was = json(s);
  change?.(s);
  flush();
  end();
  return was;
};

describe.each([["jods/persist", small], ["jods/live", live]])("%s", (_, persist) => {
  it.each(["constructor", "toString", "valueOf"])("a key %s that was deleted stays away: each object has that name too", (key) => {
    const start = () => ({ votes: { [key]: 1, other: 2 } });
    page(persist, start(), (s) => delete s.votes[key]);
    expect(Object.keys(page(persist, start()).votes)).toEqual(["other"]);
  });
});

it("a key constructor that another tab has deleted is gone here, and not the function of that name", () => {
  const a: any = store({ votes: { other: 2 } }), b: any = store({ votes: { other: 2 } }), ends = [small(a, "k"), small(b, "k")];
  const news = () => window.dispatchEvent(new StorageEvent("storage", { key: "k", storageArea: localStorage }));
  a.votes.constructor = 1;
  flush();
  news();
  delete a.votes.constructor;
  flush();
  news();
  expect(Object.keys(b.votes)).toEqual(["other"]);
  ends.forEach((end) => end());
});

it("version 6 gives the mark on as it is. What is there again counts", () => {
  // 7 has deleted it, then a page with 6.2.4 has set it to true
  localStorage.setItem("k", '{"dark":true,"jods.gone":{"dark":true,"hint":true}}');
  expect(page(small, { dark: false, hint: 1 })).toEqual({ dark: true });
});

it("one start key is gone, and the store has 10,000 rows: a change takes as long as before", () => {
  const time = (draft: boolean) => {
    localStorage.clear();
    const s: any = store({ draft: 1, n: 0, rows: Array.from({ length: 1e4 }, (_, id) => ({ id, title: "title", done: false })) }), end = small(s, "k");
    if (!draft) delete s.draft;
    flush();
    let least = Infinity;
    for (let i = 0; i < 20; i++) {
      const at = performance.now();
      s.n++;
      flush();
      least = Math.min(least, performance.now() - at);
    }
    end();
    return least;
  };
  time(true);
  expect(time(false)).toBeLessThan(2 * time(true)); // was: 2.5 times
});

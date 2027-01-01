import { beforeEach, describe, expect, it } from "vitest";
import { flush, json, store } from "../..";
import { persist as live } from "../../live";

beforeEach(() => localStorage.clear());

/** The data of a page that starts with `start` and ends after `change`. */
const page = (persist: any, start: any, change?: (s: any) => void) => {
  const s: any = store(start), end = persist(s, "k"), was = json(s);
  change?.(s);
  flush();
  end();
  return was;
};

describe("jods/live", () => {
  const persist = live;
  it.each(["constructor", "toString", "valueOf"])("a key %s that was deleted stays away: each object has that name too", (key) => {
    const start = () => ({ votes: { [key]: 1, other: 2 } });
    page(persist, start(), (s) => delete s.votes[key]);
    expect(Object.keys(page(persist, start()).votes)).toEqual(["other"]);
  });
});

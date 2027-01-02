import { afterEach, expect, it } from "vitest";
import { json, store, flush } from "../../index";
import { persist, sync, type Link } from "../../live";

afterEach(() => localStorage.clear());

it("json() gives a date as an ISO string, as JSON.stringify() does", () => {
  const s = store({ at: new Date(0), list: [{ at: new Date(1) }], bad: new Date(NaN) });
  expect(json(s)).toEqual(JSON.parse(JSON.stringify(s)));
  expect(json(s).at).toBe("1970-01-01T00:00:00.000Z");
  s.at = new Date(2);
  s.list[0].at = new Date(3);
  expect(json(s)).toMatchObject({ at: "1970-01-01T00:00:00.002Z", list: [{ at: "1970-01-01T00:00:00.003Z" }] });
  expect(s.at).toBeInstanceOf(Date); // the store keeps the date itself
});

it("json() sees that {} became a date", () => {
  const s = store({ due: {} as any, list: [{ due: {} as any }] });
  json(s);
  s.due = new Date(9);
  s.list[0].due = new Date(9);
  const iso = new Date(9).toISOString();
  expect(json(s)).toEqual({ due: iso, list: [{ due: iso }] });
});

it("a date is saved as a string, and sent as one", () => {
  const start = () => ({ due: new Date(0) as any, notes: [] as any[] }), iso = (n: number) => new Date(n).toISOString();
  const s = store(start()), stop = persist(s, "k");
  const mine = new EventTarget() as EventTarget & Link, theirs = new EventTarget() as EventTarget & Link, sent: string[] = [];
  mine.postMessage = (data) => (sent.push(data), theirs.dispatchEvent(new MessageEvent("message", { data })));
  theirs.postMessage = (data) => mine.dispatchEvent(new MessageEvent("message", { data }));
  const t = store(start()), stops = [sync(s, mine), sync(t, theirs)];
  s.due = new Date(9);
  s.notes.push({ id: 1, at: new Date(8) });
  flush();
  expect(sent.join()).toContain(iso(9));
  expect(json(t)).toEqual({ due: iso(9), notes: [{ id: 1, at: iso(8) }] });
  expect(s.due).toEqual(new Date(9)); // here it is still the date
  [stop, ...stops].forEach((end) => end());
  const again = store(start());
  persist(again, "k")();
  expect(json(again)).toEqual({ due: iso(9), notes: [{ id: 1, at: iso(8) }] });
});

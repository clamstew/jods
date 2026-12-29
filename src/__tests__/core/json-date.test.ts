import { afterEach, expect, it } from "vitest";
import { json, store, flush } from "../../index";
import { persist } from "../../persist";
import { sync } from "../../sync";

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

it("jods/persist saves a date instead of {}", () => {
  const s = store({ notes: [] as any[] });
  const stop = persist(localStorage, s, { key: "k" }) as () => void;
  s.notes.push({ text: "a", at: new Date(0) });
  flush();
  stop();
  flush();
  expect(JSON.parse(localStorage.getItem("k")!).notes[0].at).toBe("1970-01-01T00:00:00.000Z");
});

it("json() sees that {} became a date", () => {
  const s = store({ due: {} as any, list: [{ due: {} as any }] });
  json(s);
  s.due = new Date(9);
  s.list[0].due = new Date(9);
  const iso = new Date(9).toISOString();
  expect(json(s)).toEqual({ due: iso, list: [{ due: iso }] });
});

it("jods/persist repairs a date an older release saved as {}", () => {
  localStorage.setItem("k", `{"due":{}}`);
  flush();
  const s = store({ due: null as any });
  const stop = persist(localStorage, s, { key: "k" }) as () => void;
  s.due = new Date(9);
  flush();
  stop();
  flush();
  expect(JSON.parse(localStorage.getItem("k")!).due).toBe(new Date(9).toISOString());
});

it("jods/sync sends a changed date, as a string", () => {
  const sent: any[] = [];
  const socket: any = { readyState: 1, onmessage: null, send: (m: string) => sent.push(JSON.parse(m)) };
  const s = store({ due: new Date(0) });
  const stop = sync(socket, s, { throttleMs: 0 });
  s.due = new Date(9);
  flush();
  stop();
  flush();
  expect(sent).toHaveLength(1);
  expect(JSON.stringify(sent[0].changes)).toContain(new Date(9).toISOString());
});

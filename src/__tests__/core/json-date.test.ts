import { afterEach, expect, it } from "vitest";
import { json, store } from "../../index";
import { persist } from "../../persist";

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
  stop();
  expect(JSON.parse(localStorage.getItem("k")!).notes[0].at).toBe("1970-01-01T00:00:00.000Z");
});

import { expect, it } from "vitest";
import { flush, onUpdate, json, store } from "../../index";
import { G } from "../../core/store/engine";

it("json() stays right when its copy, or a part of it, is put into a store and changed there", () => {
  const form = store({ first: { name: "Ann", tags: ["a"] }, now: { name: "", tags: [] as string[] }, rows: [] as { name: string; tags: string[] }[] });
  form.now = json(form.first);
  form.now.name = "Bob";
  form.now.tags.push("b");
  expect(json(form.first)).toEqual({ name: "Ann", tags: ["a"] });
  form.now = json(form.first); // Reset
  expect(json(form)).toEqual({ first: { name: "Ann", tags: ["a"] }, now: { name: "Ann", tags: ["a"] }, rows: [] });
  form.rows.push(structuredClone(json(form).first));
  expect(json(form.rows)).toEqual([{ name: "Ann", tags: ["a"] }]);
  form.rows[0].tags.push("c");
  expect([json(form).first, json(form).rows]).toEqual([{ name: "Ann", tags: ["a"] }, [{ name: "Ann", tags: ["a", "c"] }]]);
  // Nothing was written: the same objects again, also with a copy inside
  const all = json(form);
  form.now.name = "Eva";
  expect(json(form).rows).toBe(all.rows);
  // A copy of a copy of a copy
  form.now = json(form.now);
  form.now = json(form.now);
  form.now.name = "Kim";
  expect([json(form.now).name, json(form.first).name]).toEqual(["Kim", "Ann"]);
});

it("a copy by an older version on the same page has no mark: a write is still told", () => {
  const a = { n: 1 }, s = store({ a });
  json(s);
  const e = G.copies!.get(a); // as json() of 6.2.3 writes it down
  delete e.by;
  delete e.of;
  let seen = 0;
  onUpdate(s, () => {
    seen = s.a.n;
  });
  s.a.n = 2; // threw a TypeError in the first form of this repair, and told nobody
  flush();
  expect([seen, json(s).a.n]).toEqual([2, 2]);
  delete G.copies!.get(a).by;
  s.a.n = 3;
  s.a.n = 2;
  expect(json(s).a.n).toBe(2);
});

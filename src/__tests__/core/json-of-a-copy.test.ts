import { expect, it } from "vitest";
import { json, store } from "../../index";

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

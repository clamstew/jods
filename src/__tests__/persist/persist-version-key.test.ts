import { afterEach, expect, it } from "vitest";
import { json, store, flush } from "../../index";
import { persist } from "../../test/withFilter";

afterEach(() => localStorage.clear());

it.each([1, 2])("loads the app's own `version` key (%i store)", (count) => {
  const make = () => {
    const doc = store({ version: "1", title: "" });
    return { doc, stores: count > 1 ? [store({ other: 0 }), doc] : [doc] };
  };
  const a = make();
  const stop = persist(localStorage, a.stores, { key: "k" }) as () => void;
  a.doc.version = "2";
  flush();
  stop();
  flush();
  const b = make();
  persist(localStorage, b.stores, { key: "k" });
  flush();
  expect(b.doc.version).toBe("2");
});

it("keeps the schema version out of the store", () => {
  localStorage.setItem("k", `{"title":"x","version":3}`);
  const own = store({ version: "app", title: "" });
  persist(localStorage, own, { key: "k", version: 3 });
  flush();
  expect(json(own)).toEqual({ version: "app", title: "x" });

  // Saved by an older release that still set the option
  const none = store({ title: "" });
  persist(localStorage, none, { key: "k" });
  flush();
  expect(json(none)).toEqual({ title: "x" });
});

it.each([
  { denyList: ["version"] },
  { sensitiveKeys: ["version"] },
  { allowList: ["title"] },
] as any[])("does not save a `version` key that %j leaves out", (options) => {
  const save = (extra: object) => {
    localStorage.clear();
    flush();
    const doc = store({ version: "2.0", title: "" });
    const stop = persist(localStorage, doc, { key: "k", ...options, ...extra }) as () => void;
    doc.title = "x";
    flush();
    stop();
    flush();
    return JSON.parse(localStorage.getItem("k")!);
  };
  expect(save({})).toEqual({ title: "x" });
  expect(save({ version: 3 })).toEqual({ title: "x", version: 3 });
});

import { afterEach, expect, it } from "vitest";
import { store, flush } from "../../index";
import { persist } from "../../persist";

afterEach(() => localStorage.clear());

const s = () => store({ n: 0 }) as any;
it.each([
  ["(store, key)", () => [s(), "k"]],
  ["(store, options)", () => [s(), { key: "k" }]],
  ["(store)", () => [s()]],
  ["(store, storage)", () => [s(), localStorage]],
  ["(key, store)", () => ["k", s()]],
  ["(storage, store, key)", () => [localStorage, s(), "k"]],
  ["(storage)", () => [localStorage]],
  ["(storage, plain object)", () => [localStorage, { n: 0 }]],
  ["(storage, [store, nothing])", () => [localStorage, [s(), undefined]]],
] as [string, () => any[]][])("persist%s throws and names the right call", (_, args) => {
  expect(() => (persist as any)(...args())).toThrow("Use persist(storage, store, { key })");
});

it("accepts no storage, as on a server", () => {
  const state = s();
  (persist as any)(typeof window === "undefined" ? localStorage : null, state, { key: "k" });
  state.n = 1;
  expect(state.n).toBe(1);
});

it.each([
  ["an empty object, like localStorage in Node 25", {}, {}],
  ["read-only storage", { getItem: () => `{"n":5}` }, { loadOnlyMode: true }],
  [
    "storage that has its own subscribe()",
    { getItem: () => `{"n":5}`, setItem() {}, subscribe() {} },
    {},
  ],
] as [string, any, any][])("accepts %s", (_, storage, options) => {
  const state = s();
  const stop = persist(storage, state, options) as () => void;
  flush();
  expect(state.n).toBe(storage.getItem ? 5 : 0);
  state.n = 1;
  flush();
  expect(stop).not.toThrow();
  expect(state.n).toBe(1);
});

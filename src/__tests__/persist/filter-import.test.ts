import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../index";
import { NEVER_PERSIST, persist } from "../../persist";
import { filter } from "../../persist/filter";
import { sync } from "../../sync";
import { protect } from "../../sync/protect";

// 6.0: the filters for private data are imported. Forgetting one is an error, never a saved or sent password.
const memory = () => {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};
const socket = () => ({ sent: [] as string[], readyState: 1, onmessage: null, send(text: string) { this.sent.push(text); } });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("jods/persist without the filter", () => {
  it.each(["denyList", "allowList", "sensitiveKeys", "persistenceFilter"])("%s throws and names the import", (name) => {
    const storage = memory(), user = store({ name: "Ann", password: "x" });
    const rule = name === "persistenceFilter" ? () => true : ["password"];
    for (const also of [{}, { filter: filter() }])
      expect(() => persist(storage, user, { [name]: rule, ...also } as any)).toThrow(`filter({ ${name} })`);
    expect(() => persist(storage, user, { [name]: rule } as any)).toThrow("jods/persist/filter");
    user.name = "Bo";
    vi.runAllTimers();
    expect(storage.data.size).toBe(0);
  });

  it("a store with NEVER_PERSIST throws, and one that gets it later is not saved", () => {
    const storage = memory(), onError = vi.fn();
    expect(() => persist(storage, store({ password: "x", [NEVER_PERSIST]: ["password"] }))).toThrow("jods/persist/filter");
    const user: any = store({ name: "Ann", password: "x" });
    persist(storage, user, { onError });
    user[NEVER_PERSIST] = ["password"];
    user.name = "Bo";
    vi.runAllTimers();
    expect(storage.data.size).toBe(0);
    expect(onError.mock.calls[0][0].message).toContain("jods/persist/filter");
  });

  it("with it, only the rest is saved", () => {
    const storage = memory(), user = store({ name: "Ann", password: "x" });
    persist(storage, user, { key: "u", filter: filter({ denyList: ["password"] }) });
    user.name = "Bo";
    vi.runAllTimers();
    expect(storage.data.get("u")).toBe('{"name":"Bo"}');
  });
});

describe("jods/sync without the filter", () => {
  it.each(["sensitiveKeys", "allowKeys", "allowPaths"])("%s throws and names the import, and nothing is sent", (name) => {
    const s = store({ name: "Ann", token: "x" }), link = socket();
    expect(() => sync(link as any, s, { [name]: ["token"] } as any)).toThrow(/protect\(\{ \w+ \}\).*jods\/sync\/protect/);
    s.name = "Bo";
    vi.runAllTimers();
    expect(link.sent).toEqual([]);
  });

  it("with it, only the rest is sent", () => {
    const s = store({ name: "Ann", token: "x" }), link = socket();
    sync(link as any, s, { throttleMs: 0, protect: protect({ sensitiveKeys: ["token"] }) });
    s.token = "y";
    s.name = "Bo";
    expect(link.sent.map((text) => JSON.parse(text).changes)).toEqual([{ name: { __old: "Ann", __new: "Bo" } }]);
  });
});

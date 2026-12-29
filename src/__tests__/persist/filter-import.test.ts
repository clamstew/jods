import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store, flush } from "../../index";
import { NEVER_PERSIST, persist } from "../../persist";
import { filter } from "../../persist/filter";
import { patch, sync } from "../../sync";
import { protect } from "../../sync/protect";

// 6.0: the filters for private data are imported. Forgetting one is an error, never a saved or sent password.
const memory = () => {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};
const socket = () => ({ sent: [] as string[], readyState: 1, onmessage: null as any, send(text: string) { this.sent.push(text); } });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("jods/persist without the filter", () => {
  it.each(["denyList", "allowList", "sensitiveKeys", "persistenceFilter"])("%s throws and names the import", (name) => {
    const storage = memory(), user = store({ name: "Ann", password: "x" });
    const rule = name === "persistenceFilter" ? () => true : ["password"];
    for (const also of [{}, { filter: filter() }])
      expect(() => persist(storage, user, { [name]: rule, ...also } as any)).toThrow(`filter({ ${name} })`);
    flush();
    expect(() => persist(storage, user, { [name]: rule } as any)).toThrow("jods/persist/filter");
    user.name = "Bo";
    vi.runAllTimers();
    flush();
    expect(storage.data.size).toBe(0);
  });

  it("a store with NEVER_PERSIST throws, and one that gets it later is not saved", () => {
    const storage = memory(), onError = vi.fn();
    expect(() => persist(storage, store({ password: "x", [NEVER_PERSIST]: ["password"] }))).toThrow("jods/persist/filter");
    const user: any = store({ name: "Ann", password: "x" });
    persist(storage, user, { onError });
    flush();
    user[NEVER_PERSIST] = ["password"];
    flush();
    user.name = "Bo";
    flush();
    vi.runAllTimers();
    expect(storage.data.size).toBe(0);
    expect(onError.mock.calls[0][0].message).toContain("jods/persist/filter");
  });

  it("with it, only the rest is saved", () => {
    const storage = memory(), user = store({ name: "Ann", password: "x" });
    persist(storage, user, { key: "u", filter: filter({ denyList: ["password"] }) });
    flush();
    user.name = "Bo";
    flush();
    vi.runAllTimers();
    expect(storage.data.get("u")).toBe('{"name":"Bo"}');
  });

  it("with NEVER_PERSIST and the filter, the marked key stays out", () => {
    const storage = memory();
    const user: any = store({ name: "Ann", password: "x", [NEVER_PERSIST]: ["password"] });
    persist(storage, user, { key: "u", filter: filter() });
    flush();
    user.name = "Bo";
    flush();
    vi.runAllTimers();
    expect(storage.data.get("u")).toBe('{"name":"Bo"}');
  });

  it("still drops __proto__, constructor and prototype without the filter", () => {
    const storage = memory();
    storage.data.set("u", '{"__proto__":{"polluted":true},"constructor":{"polluted":true},"prototype":{"polluted":true},"name":"Ann"}');
    const user: any = store({ name: "" });
    persist(storage, user, { key: "u" });
    flush();
    expect(user.name).toBe("Ann");
    expect(Object.getPrototypeOf(user)).toBe(Object.prototype);
    expect(({} as any).polluted).toBeUndefined();
    user.name = "Bo";
    (user as any).__proto_keep = 1;
    vi.runAllTimers();
    flush();
    expect(storage.data.get("u")).not.toContain("__proto__");
    expect(storage.data.get("u")).not.toContain("constructor");
    expect(storage.data.get("u")).not.toContain("prototype");
  });
});

describe("jods/sync without the filter", () => {
  it.each(["sensitiveKeys", "allowKeys", "allowPaths"])("%s throws and names the import, and nothing is sent", (name) => {
    const s = store({ name: "Ann", token: "x" }), link = socket();
    expect(() => sync(link as any, s, { [name]: ["token"] } as any)).toThrow(/protect\(\{ \w+ \}\).*jods\/sync\/protect/);
    s.name = "Bo";
    vi.runAllTimers();
    flush();
    expect(link.sent).toEqual([]);
  });

  it("with it, only the rest is sent", () => {
    const s = store({ name: "Ann", token: "x" }), link = socket();
    sync(link as any, s, { throttleMs: 0, protect: protect({ sensitiveKeys: ["token"] }) });
    s.token = "y";
    s.name = "Bo";
    flush();
    expect(link.sent.map((text) => JSON.parse(text).changes)).toEqual([{ name: { __old: "Ann", __new: "Bo" } }]);
  });

  it("still drops prototype keys without protect", () => {
    const s: any = store({ a: 1 });
    const link = socket();
    sync(link as any, s, { throttleMs: 0 });
    link.onmessage({
      data: JSON.stringify({
        clientId: "remote",
        prefix: "jods-sync",
        changes: JSON.parse('{"a":{"__new":2},"__proto__":{"polluted":true},"constructor":{"p":1},"prototype":{"p":1}}'),
      }),
    });
    flush();
    expect(s.a).toBe(2);
    expect(Object.getPrototypeOf(s)).toBe(Object.prototype);
    expect(({} as any).polluted).toBeUndefined();
  });
});

describe("protect with delete-wins", () => {
  it("a deleted item stays deleted, and a blocked key is not sent", async () => {
    const a: any = store({ cards: { c: { title: "a", col: "todo" } }, pw: "secret" });
    const b: any = store({ cards: { c: { title: "a", col: "todo" } }, pw: "secret" });
    const sock = (from: any, to: any) => {
      const s: any = { sent: [] as any[], onmessage: null, readyState: 1 };
      s.send = (data: string) => {
        s.sent.push(JSON.parse(data).changes);
        queueMicrotask(() => to.socket.onmessage({ data }));
      };
      from.socket = s;
      return s;
    };
    const left: any = { s: a }, right: any = { s: b };
    sock(left, right);
    sock(right, left);
    const rules = { throttleMs: 0, protect: protect({ sensitiveKeys: ["pw"] }) };
    sync(left.socket, a, rules);
    sync(right.socket, b, rules);
    delete a.cards.c;
    b.cards.c.title = "b";
    b.pw = "leaked";
    await vi.runAllTimersAsync();
    expect(a.cards).toEqual({});
    expect(b.cards).toEqual({});
    expect(a.pw).toBe("secret");
    expect(b.pw).toBe("leaked");
    expect(JSON.stringify(left.socket.sent)).not.toContain("secret");
    expect(JSON.stringify(right.socket.sent)).not.toContain("leaked");
  });

  it("patch still drops a change inside a deleted item", () => {
    expect(patch({ cards: {} } as any, { cards: { c: { title: { __new: "b" } } } })).toEqual({ cards: {} });
  });
});

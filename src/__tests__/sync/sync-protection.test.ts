import { beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../core/store";
import { json } from "../../json";
import { sync } from "../../sync";
import { z } from "zod";
import type { SyncOptions } from "../../sync/types";

const setup = (initial: any, options: SyncOptions<any> = {}) => {
  const sent: any[] = [];
  const socket: any = {
    onmessage: null,
    send: (msg: string) => sent.push(JSON.parse(msg).changes),
  };
  const onError = vi.fn();
  const s: any = store(initial);
  sync(socket, s, { throttle: 0, onError, ...options });
  return {
    s,
    sent,
    onError,
    receive: (changes: any) =>
      socket.onmessage({
        data: JSON.stringify({ clientId: "remote", prefix: "jods-sync", changes }),
      }),
  };
};

const user = () => ({ user: { name: "Ann", password: "secret-1" }, n: 0 });

describe("sync protection against data keys named like diff markers", () => {
  const markers = ["__new", "__added", "__old", "__removed", "__circular"];

  it.each(markers)("%s inside a value cannot remove a blocked value", (key) => {
    for (const options of [
      { sensitiveKeys: ["user.password"] },
      { allowPaths: ["user.name", "user." + key] },
    ]) {
      const { s, receive } = setup(user(), options);
      receive({ user: { __new: { [key]: 1 } } });
      receive({ user: { __added: { [key]: { [key]: 1 } } } });
      receive({ user: { [key]: 1 } });
      expect(json(s).user.password).toBe("secret-1");
    }
  });

  it.each(markers)("%s as a local key is not sent past the rules", (key) => {
    const { s, sent } = setup(
      { c: { pw: "ok", [key]: { pw: "SECRET-1" } } },
      { allowPaths: ["c.pw"] }
    );
    s.c[key].pw = "SECRET-2";
    s.c[key] = { pw: "SECRET-3" };
    delete s.c[key];
    s.c.pw = "sent";
    expect(JSON.stringify(sent)).not.toContain("SECRET");
    expect(JSON.stringify(sent)).toContain("sent");
  });

  it("a remote cannot create one", () => {
    const { s, receive } = setup(
      { rooms: { lobby: { token: "t" } } },
      { sensitiveKeys: ["rooms.*.token"] }
    );
    receive({ rooms: { __added: { __new: { title: "x" } } } });
    expect(Object.keys(json(s).rooms)).toEqual(["lobby"]);
  });
});

describe("sync rules on lists, entries and empty values", () => {
  it("a position in a rule blocks every item, and allows none", () => {
    const a = setup({ pair: ["public", "SECRET"] }, { sensitiveKeys: ["pair.1"] });
    a.receive({ pair: { 0: { __added: "EVIL" }, 9: { __added: "EVIL" } } });
    expect(json(a.s)).toEqual({ pair: ["public", "SECRET"] });
    a.s.pair.shift();
    a.s.pair[0] = "new";
    expect(JSON.stringify(a.sent)).not.toContain("SECRET");

    const b = setup({ pair: ["public", "SECRET"] }, { allowPaths: ["pair.0"] });
    b.s.pair.reverse();
    expect(JSON.stringify(b.sent)).not.toContain("SECRET");
  });

  it("keeps a blocked key private when its parent becomes a list", () => {
    const { s, sent } = setup({ box: { pw: "SECRET" } }, { sensitiveKeys: ["box.pw"] });
    s.box = ["x"];
    expect(JSON.stringify(sent)).toBe('[{"box":{"0":{"__added":"x"}}}]');
  });

  it("a number blocks every numbered key, also when a list becomes an object", () => {
    const { s, sent } = setup(
      { users: [{ email: "e0" }, { email: "SECRET" }] },
      { sensitiveKeys: ["users.1.email"] }
    );
    s.users.shift();
    s.users = { note: 1, 7: { email: "SECRET" } };
    expect(JSON.stringify(sent)).toContain("note");
    expect(JSON.stringify(sent)).not.toContain("SECRET");
  });

  it("a number blocks items of a list that is not there yet", () => {
    const { s, receive } = setup({ users: null }, { sensitiveKeys: ["users.0.email"] });
    receive({ users: { 1: { name: "x", email: "EVIL" } } });
    expect(JSON.stringify(json(s))).toContain('"x"');
    expect(JSON.stringify(json(s))).not.toContain("EVIL");
  });

  it("a number on its own blocks numbered keys at any depth", () => {
    const { s, receive } = setup({ coords: [] }, { sensitiveKeys: ["1"] });
    receive({ coords: { 0: { __added: "A" }, 2: { __added: "EVIL" } } });
    expect(json(s).coords).toEqual([]);
  });

  it("`length` cannot remove blocked list items", () => {
    for (const rule of ["coords.1", "1"]) {
      const { s, receive } = setup(
        { coords: ["a", "SECRET", "c"], note: "" },
        { sensitiveKeys: [rule] }
      );
      for (const length of [{ __new: 1 }, 0, null, { __removed: true }])
        receive({ coords: { length }, note: { __new: "after" } });
      expect(json(s)).toEqual({ coords: ["a", "SECRET", "c"], note: "after" });
    }
  });

  it("a number in allowPaths allows nothing, also in a list that is not there yet", () => {
    const { s, receive } = setup({ n: 0 }, { allowPaths: ["slots.1", "slots.3", "n"] });
    receive({ slots: { 1: { __added: "R1" }, 3: { __added: "R3" } }, n: { __new: 1 } });
    receive({ slots: { 1: "R1", 3: "R3" } });
    expect(json(s)).toEqual({ n: 1 });
  });

  it("a rule that names `length` also covers the length of a list", () => {
    for (const rule of ["length", "list.length", "*.length"]) {
      const { s, receive } = setup({ list: ["a", "b", "c"] }, { sensitiveKeys: [rule] });
      receive({ list: { length: { __new: 0 } } });
      receive({ list: { length: 5 } });
      expect(json(s).list).toEqual(["a", "b", "c"]);
    }
  });

  it("a numbered top-level key in allowKeys syncs: the store itself is never a list", () => {
    const { s, sent, receive } = setup(
      { 2024: { total: 1 }, 2025: { total: 2 } },
      { allowKeys: [2024] }
    );
    s[2024].total = 10;
    s[2025].total = 20;
    receive({ 2024: { total: { __new: 99 } }, 2025: { total: { __new: 0 } } });
    expect(sent).toEqual([{ 2024: { total: { __old: 1, __new: 10 } } }]);
    expect(json(s)).toEqual({ 2024: { total: 99 }, 2025: { total: 20 } });
  });

  it("removing an entry, or the whole map, keeps what `*` blocks in it", () => {
    const users = () => ({ ann: { name: "a", email: "A" }, bob: { name: "b", email: "B" } });
    const { s, receive } = setup({ users: users() }, { sensitiveKeys: ["users.*.email"] });
    receive({ users: { ann: { __removed: true } } });
    expect(json(s).users).toEqual({ ...users(), ann: { email: "A" } });
    receive({ users: { __removed: true } });
    expect(json(s).users).toEqual({ ann: { email: "A" }, bob: { email: "B" } });
  });

  it("a null value does not block what the remote may set", () => {
    const { s, receive } = setup({ user: null }, { allowPaths: ["user.name"] });
    receive({ user: { __new: { name: "Ann", token: "t" } } });
    expect(json(s)).toEqual({ user: { name: "Ann" } });
  });

  it("setting a parent to null clears everything that is not blocked", () => {
    const { s, receive } = setup(user(), { sensitiveKeys: ["user.password"] });
    receive({ user: { __old: { name: "Ann" }, __new: null } });
    expect(json(s).user).toEqual({ password: "secret-1" });
  });

  it("a trailing .* blocks that path only, and * blocks every key", () => {
    const a = setup({ secrets: { k: 1 }, team: { secrets: 1 } }, { sensitiveKeys: ["secrets.*"] });
    a.receive({ secrets: { k: 2 }, team: { secrets: 2 } });
    expect(json(a.s)).toEqual({ secrets: { k: 1 }, team: { secrets: 2 } });
    const b = setup({ a: 1 }, { sensitiveKeys: ["*"] });
    b.receive({ a: 2 });
    b.s.a = 3;
    expect([json(b.s), b.sent]).toEqual([{ a: 3 }, []]);
  });

  it.each([true, 1, "x", {}, Promise.resolve()])(
    "onPatchReceive returning %s still applies the patch",
    (result) => {
      const { s, receive } = setup({ n: 0 }, { onPatchReceive: () => result as any });
      receive({ n: 1 });
      expect(json(s)).toEqual({ n: 1 });
    }
  );

  it.each([null, { __old: 2 }, { __removed: 2 }])(
    "deleting a list item with %o does the same with and without rules",
    (del) => {
      const [free, ruled] = [{}, { sensitiveKeys: ["zz"] }].map((options) => {
        const { s, receive } = setup({ l: [1, 2, 3] }, options);
        receive({ l: { 1: del } });
        return json(s);
      });
      expect(ruled).toEqual(free);
      expect(ruled.l.length).toBe(free.l.length);
    }
  );

  it("a delete cannot write null above an allowed path", () => {
    const { s, receive } = setup({ n: 0 }, { allowPaths: ["user.name", "n"] });
    receive({ user: null, n: 1 });
    expect(json(s)).toEqual({ n: 1 });
  });

  it("onPatchReceive may edit the message in place", () => {
    const { s, receive } = setup(
      { n: 0 },
      { onPatchReceive: (m: any) => void (m.changes = { n: 5 }) }
    );
    receive({ n: 1 });
    expect(json(s)).toEqual({ n: 5 });
  });

  it("ignores changes that are not an object", () => {
    const { s, receive } = setup({ n: 0 }, { sensitiveKeys: ["x"] });
    receive("abc");
    receive(["x", "y"]);
    expect(json(s)).toEqual({ n: 0 });
    const free = setup({ n: 0 });
    free.receive(["x", "y"]);
    expect(json(free.s)).toEqual({ n: 0 });
  });
});

describe("sync sensitiveKeys", () => {
  const options = { sensitiveKeys: ["user.password"] };

  it("does not send a nested sensitive value", () => {
    const { s, sent } = setup(user(), options);
    s.user.password = "secret-2";
    s.user.name = "Bea";
    expect(sent).toEqual([{ user: { name: { __old: "Ann", __new: "Bea" } } }]);
  });

  it("does not send it inside a replaced, added or removed parent", () => {
    const { s, sent } = setup(user(), options);
    s.user = "gone";
    s.user = { name: "Bea", password: "secret-2" };
    delete s.user;
    s.user = { name: "Cy", password: "secret-3" };
    expect(sent.length).toBe(4);
    expect(JSON.stringify(sent)).toContain("Cy");
    expect(JSON.stringify(sent)).not.toMatch(/secret|password/);
  });

  it("ignores a direct remote write or delete", () => {
    const { s, receive } = setup(user(), options);
    receive({ user: { password: "x", name: "Bea" } });
    receive({ user: { password: { __old: "", __new: "x" } } });
    receive({ user: { password: { __removed: "" } } });
    receive({ user: { password: null } });
    expect(json(s)).toEqual({ user: { name: "Bea", password: "secret-1" }, n: 0 });
  });

  it.each([
    [{ user: { __old: {}, __new: { name: "Bea", password: "x" } } }, { name: "Bea" }],
    [{ user: { __added: { name: "Bea" } } }, { name: "Bea" }],
    [{ user: [1] }, { name: "Ann" }],
    [{ user: { __old: {}, __new: "text" } }, { name: "Ann" }],
    [{ user: { __removed: {} } }, {}],
    [{ user: null }, {}],
  ])("keeps the local value when the parent changes: %j", (changes, rest) => {
    const { s, receive } = setup(user(), options);
    receive(changes);
    expect(json(s).user).toEqual({ ...rest, password: "secret-1" });
  });

  it("blocks a bare name at any depth", () => {
    const { s, sent, receive } = setup(
      { token: "secret-1", a: { b: { token: "secret-2", ok: 1 } } },
      { sensitiveKeys: ["token"] }
    );
    s.a = { b: { token: "secret-3", ok: 2 } };
    s.token = "secret-4";
    receive({ token: "x", a: { b: { token: "x", ok: 3 } } });
    expect(JSON.stringify(sent)).not.toContain("secret");
    expect(json(s)).toEqual({
      token: "secret-4",
      a: { b: { token: "secret-3", ok: 3 } },
    });
  });

  it("supports * for list items, and lets the remote add and remove items", () => {
    const { s, sent, receive } = setup(
      { users: [{ id: 1, email: "secret-1" }] },
      { sensitiveKeys: ["users.*.email"] }
    );
    s.users.push({ id: 2, email: "secret-2" });
    expect(sent).toEqual([{ users: { 1: { __added: { id: 2 } } } }]);
    receive({ users: { 0: { email: "x", id: 9 } } });
    receive({ users: { 2: { __added: { id: 3, email: "x" } } } });
    expect(json(s).users).toEqual([
      { id: 9, email: "secret-1" },
      { id: 2, email: "secret-2" },
      { id: 3 },
    ]);
    receive({ users: { 1: { __removed: {} }, 2: { __removed: {} } } });
    expect(json(s).users).toEqual([{ id: 9, email: "secret-1" }]);
  });

  it("wins over allowKeys and allowPaths", () => {
    const { s, sent, receive } = setup(user(), {
      ...options,
      allowKeys: ["user"],
      allowPaths: ["user.password", "user.name"],
    });
    s.user = { name: "Bea", password: "secret-2" };
    receive({ user: { password: "x" } });
    expect(JSON.stringify(sent)).not.toContain("secret");
    expect(s.user.password).toBe("secret-2");
  });

  it("uses local names when keys are mapped, and rechecks callbacks", () => {
    const { s, receive } = setup(user(), {
      ...options,
      mapFromPatch: (c: any) => ({ user: { password: c.pw }, n: c.count }),
      onPatchReceive: (m) => ({
        ...m,
        changes: { ...m.changes, user: { password: "x" } },
      }),
    });
    receive({ pw: "x", count: 5 });
    expect(json(s)).toEqual({ ...user(), n: 5 });
  });
});

describe("sync allowPaths and allowKeys", () => {
  it("allows only the listed paths, both ways", () => {
    const { s, sent, receive } = setup(
      { user: { name: "Ann", role: "admin" }, prefs: { theme: "light" }, n: 0 },
      { allowPaths: ["user.name", "prefs.*"] }
    );
    s.n = 1;
    s.user = { name: "Bea", role: "owner" };
    s.prefs.theme = "dark";
    expect(sent).toEqual([
      { user: { name: { __old: "Ann", __new: "Bea" } } },
      { prefs: { theme: { __old: "light", __new: "dark" } } },
    ]);
    receive({ n: 9, user: { __new: { name: "Cy", role: "x" } }, prefs: { font: "a" } });
    receive({ user: "text" });
    expect(json(s)).toEqual({
      user: { name: "Cy", role: "owner" },
      prefs: { theme: "dark", font: "a" },
      n: 1,
    });
  });

  it("does not send a primitive that sits above an allowed path", () => {
    const { s, sent } = setup({ user: { name: "a" } }, { allowPaths: ["user.name"] });
    s.user = "secret-1";
    expect(JSON.stringify(sent)).not.toContain("secret");
  });

  it("does not let a remote replace a local primitive above an allowed path", () => {
    const { s, receive } = setup({ user: "local" }, { allowPaths: ["user.name"] });
    receive({ user: { name: "x" } });
    receive({ user: { __old: 1, __new: { name: "x" } } });
    receive({ user: { __removed: 1 } });
    expect(s.user).toBe("local");
  });

  it("drops prototype keys from filtered values", () => {
    const { s, receive } = setup({ a: 1 }, { sensitiveKeys: ["token"] });
    receive({ a: { __new: JSON.parse('{"ok":1,"__proto__":{"bad":1}}') } });
    expect(s.a.ok).toBe(1);
    expect(s.a.bad).toBeUndefined();
  });

  it("adds paths to allowKeys, and a path below an allowed key narrows it", () => {
    const { s, receive } = setup(
      { a: 0, b: { c: 0, d: 0 }, e: { f: 0, g: 0 } },
      { allowKeys: ["a", "e"], allowPaths: ["b.c", "e.f"] }
    );
    receive({ a: 1, b: { c: 1, d: 1 }, e: { f: 1, g: 1 } });
    expect(json(s)).toEqual({ a: 1, b: { c: 1, d: 0 }, e: { f: 1, g: 0 } });
  });

  it("runs filter on incoming changes when allowKeys is set", () => {
    const { s, receive } = setup({ a: 0 }, { allowKeys: ["a"], filter: () => false });
    receive({ a: 1 });
    expect(s.a).toBe(0);
  });
});

describe("sync validateSchema", () => {
  const schema = z.object({ count: z.number().min(0), tags: z.array(z.string()) });

  it("checks the resulting state with a parse() schema", () => {
    const { s, receive, onError } = setup(
      { count: 1, tags: ["a"] },
      { validateSchema: schema }
    );
    receive({ count: { __old: 1, __new: 2 }, tags: { 1: { __added: "b" } } });
    expect(json(s)).toEqual({ count: 2, tags: ["a", "b"] });
    expect(onError).not.toHaveBeenCalled();

    receive({ count: { __old: 2, __new: -1 } });
    receive({ tags: { 0: { __old: "a", __new: 5 } } });
    expect(json(s)).toEqual({ count: 2, tags: ["a", "b"] });
    expect(onError).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["false", () => false, /failed validateSchema/],
    ["valid: false", () => ({ valid: false, message: "nope" }), /nope/],
    ["nothing", () => undefined, /failed validateSchema/],
    [
      "a throw",
      () => {
        throw new Error("boom");
      },
      /boom/,
    ],
  ])("rejects when the function gives %s", (_name, validateSchema: any, message) => {
    const { s, receive, onError } = setup({ n: 1 }, { validateSchema });
    receive({ n: 2 });
    expect(s.n).toBe(1);
    expect(onError.mock.calls[0][0].message).toMatch(message);
  });

  it("applies when the function accepts", () => {
    const { s, receive } = setup({ n: 1 }, { validateSchema: () => true });
    receive({ n: 2 });
    expect(s.n).toBe(2);
  });
});

describe("sync callbacks that guard a patch", () => {
  it("onPatchReceive: null blocks, a message replaces, nothing applies", () => {
    let mode = "block";
    const { s, receive, onError } = setup(
      { n: 1 },
      {
        onPatchReceive: (m) => {
          if (mode === "block") return null;
          if (mode === "replace") return { ...m, changes: { n: 50 } };
        },
      }
    );
    receive({ n: 2 });
    expect(s.n).toBe(1);
    mode = "replace";
    receive({ n: 2 });
    expect(s.n).toBe(50);
    mode = "pass";
    receive({ n: 3 });
    expect(s.n).toBe(3);
    expect(onError).not.toHaveBeenCalled();
  });

  it.each(["onPatchReceive", "sanitize", "mapFromPatch"])(
    "a throw in %s rejects the patch and reports it",
    (name) => {
      const { s, receive, onError } = setup(
        { n: 1 },
        {
          [name]: () => {
            throw new Error("boom");
          },
        }
      );
      receive({ n: 2 });
      expect(s.n).toBe(1);
      expect(onError).toHaveBeenCalledTimes(1);
    }
  );

  it("a throw in mapToPatch sends nothing", () => {
    const { s, sent, onError } = setup(
      { n: 1 },
      {
        mapToPatch: () => {
          throw new Error("boom");
        },
      }
    );
    s.n = 2;
    expect(sent).toEqual([]);
    expect(onError).toHaveBeenCalledTimes(1);
  });
});

describe("sync protection, random stores and messages", () => {
  let seed: number;
  beforeEach(() => void (seed = 7));
  const rnd = (n: number) => {
    seed = (seed * 16807) % 2147483647;
    return (seed >> 8) % n;
  };
  const KEYS = ["a", "b", "pw"];
  let id = 0;
  // Every value under a `pw` key is marked, so a leak shows in the wire text
  const value = (depth: number, secret = false): any => {
    const kind = depth ? rnd(4) : 0;
    if (kind < 2) return secret ? `SECRET${id++}` : id++;
    if (kind === 2) return [0, 1].slice(rnd(2)).map(() => value(depth - 1, secret));
    const out: any = {};
    for (const k of KEYS)
      if (rnd(2)) out[k] = value(depth - 1, secret || k === "pw");
    return out;
  };
  const attack = (depth: number): any => {
    const k = rnd(8);
    if (!depth || k < 2) return value(2);
    if (k === 2) return { __old: 1, __new: value(2) };
    if (k === 3) return { __added: value(2) };
    if (k === 4) return { __removed: 1 };
    if (k === 5) return null;
    const out: any = {};
    for (const key of [...KEYS, "0", "1"]) if (rnd(2)) out[key] = attack(depth - 1);
    if (!rnd(6)) out[["__new", "__added", "__old", "__circular"][rnd(4)]] = attack(depth - 1);
    return out;
  };
  /** Secrets with their paths, leaving out those inside list items */
  const secrets = (v: any, path = "", out: any = {}) => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return out;
    for (const k of Object.keys(v)) {
      if (k === "pw") out[path + k] = JSON.stringify(v[k]);
      else secrets(v[k], `${path}${k}.`, out);
    }
    return out;
  };

  it("never sends, changes or drops a sensitive value", () => {
    let kept = 0;
    let applied = 0;
    for (let i = 0; i < 1500; i++) {
      const initial = { a: value(3), b: value(3), pw: "SECRET" };
      const { s, sent, receive, onError } = setup(initial, { sensitiveKeys: ["pw"] });
      for (let j = 0; j < 3; j++) s[KEYS[rnd(2)]] = value(3);
      expect(JSON.stringify(sent)).not.toMatch(/SECRET|"pw"/);

      const before = json(s);
      const text = JSON.stringify(before);
      const message = { a: attack(3), b: attack(3), pw: attack(1) };
      receive(message);
      const after = secrets(json(s));
      for (const [path, secret] of Object.entries(secrets(before))) {
        expect([path, after[path], message]).toEqual([path, secret, message]);
        kept++;
      }
      if (JSON.stringify(json(s)) !== text) applied++;
      expect(onError).not.toHaveBeenCalled();
    }
    // The check means nothing unless secrets existed and messages landed
    expect(kept).toBeGreaterThan(1500);
    expect(applied).toBeGreaterThan(1000);
  });
});

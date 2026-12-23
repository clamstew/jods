import { beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../core/store";
import { json } from "../../json";
import { sync } from "../../sync";
import { getZ } from "../../utils/zodUtils";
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
  const z = getZ();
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
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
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

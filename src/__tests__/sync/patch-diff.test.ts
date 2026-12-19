import { describe, it, expect, afterEach } from "vitest";
import { store } from "../../core/store";
import { diff } from "../../core/diff";
import { json } from "../../core/json";
import { patch } from "../../sync/patch";
import { sync, syncWithBroadcastChannel } from "../../sync";

function applyDiff(before: any, after: any) {
  const target = json(before);
  const changes = diff(before, after);
  if (changes) patch(target, changes as any);
  return target;
}

function createPairedSockets() {
  const left: any = {
    send(msg: string) {
      queueMicrotask(() => right.onmessage?.({ data: msg }));
    },
    onmessage: null as ((event: { data: string }) => void) | null,
    readyState: 1,
  };
  const right: any = {
    send(msg: string) {
      queueMicrotask(() => left.onmessage?.({ data: msg }));
    },
    onmessage: null as ((event: { data: string }) => void) | null,
    readyState: 1,
  };
  return [left, right] as const;
}

function createMessagePortSockets() {
  const channel = new MessageChannel();
  const wrap = (port: MessagePort, peer: MessagePort) => {
    const socket: any = {
      send(msg: string) {
        peer.postMessage(msg);
      },
      onmessage: null as ((event: { data: string }) => void) | null,
      readyState: 1,
    };
    port.onmessage = (event: MessageEvent) => {
      const data =
        typeof event.data === "string" ? event.data : JSON.stringify(event.data);
      socket.onmessage?.({ data });
    };
    port.start?.();
    return socket;
  };
  return [wrap(channel.port1, channel.port1), wrap(channel.port2, channel.port2)] as const;
}

async function flushSync() {
  await new Promise((r) => setTimeout(r, 20));
}

describe("patch() diff markers", () => {
  it("applies { __new } including null, false, 0, and empty string", () => {
    const target = {
      n: 1,
      z: 5,
      flag: true,
      text: "x",
      list: [1],
      nested: { a: 1 },
    };
    patch(target, {
      n: { __old: 1, __new: null },
      z: { __old: 5, __new: 0 },
      flag: { __old: true, __new: false },
      text: { __old: "x", __new: "" },
      list: { __old: [1], __new: [2, 3] },
      nested: { __old: { a: 1 }, __new: { b: 2 } },
    } as any);
    expect(target).toEqual({
      n: null,
      z: 0,
      flag: false,
      text: "",
      list: [2, 3],
      nested: { b: 2 },
    });
  });

  it("applies { __added } and { __removed } on objects", () => {
    const target: any = { keep: 1, drop: 2 };
    patch(target, {
      extra: { __added: 3 },
      drop: { __removed: 2 },
    });
    expect(target).toEqual({ keep: 1, extra: 3 });
    expect("drop" in target).toBe(false);
  });

  it("applies array push, replace, pop, splice, and clear diffs", () => {
    expect(applyDiff({ cards: [] }, { cards: ["c1"] })).toEqual({
      cards: ["c1"],
    });
    expect(applyDiff({ cards: [] }, { cards: ["c1", "c2"] })).toEqual({
      cards: ["c1", "c2"],
    });
    expect(applyDiff({ cards: ["c1", "c2"] }, { cards: ["c1"] })).toEqual({
      cards: ["c1"],
    });
    expect(
      applyDiff({ cards: ["a", "b", "c"] }, { cards: ["a", "c"] })
    ).toEqual({ cards: ["a", "c"] });
    expect(applyDiff({ cards: ["c1"] }, { cards: [] })).toEqual({ cards: [] });
  });

  it("shrinks arrays without leaving trailing holes", () => {
    const target = { cards: ["a", "b", "c"] };
    patch(target, diff(target, { cards: ["a"] }) as any);
    expect(target.cards).toEqual(["a"]);
    expect(target.cards.length).toBe(1);
    expect(Object.keys(target.cards)).toEqual(["0"]);
  });

  it("applies shift, unshift, splice, and reorder diffs", () => {
    expect(applyDiff({ cards: ["a", "b"] }, { cards: ["b"] })).toEqual({
      cards: ["b"],
    });
    expect(applyDiff({ cards: ["b"] }, { cards: ["a", "b"] })).toEqual({
      cards: ["a", "b"],
    });
    expect(
      applyDiff({ cards: ["a", "b", "c"] }, { cards: ["a", "x", "c"] })
    ).toEqual({ cards: ["a", "x", "c"] });
    expect(
      applyDiff({ cards: ["a", "b", "c"] }, { cards: ["c", "b", "a"] })
    ).toEqual({ cards: ["c", "b", "a"] });
  });

  it("patches nested objects and nested arrays inside arrays", () => {
    expect(
      applyDiff(
        { items: [{ id: 1, title: "a" }] },
        { items: [{ id: 1, title: "b" }] }
      )
    ).toEqual({ items: [{ id: 1, title: "b" }] });

    expect(
      applyDiff(
        { items: [{ id: 1, title: "a" }] },
        {
          items: [
            { id: 1, title: "a" },
            { id: 2, title: "c" },
          ],
        }
      )
    ).toEqual({
      items: [
        { id: 1, title: "a" },
        { id: 2, title: "c" },
      ],
    });

    expect(
      applyDiff(
        {
          items: [
            { id: 1, title: "a" },
            { id: 2, title: "c" },
          ],
        },
        { items: [{ id: 1, title: "a" }] }
      )
    ).toEqual({ items: [{ id: 1, title: "a" }] });

    expect(
      applyDiff({ nested: [[1, 2], [3]] }, { nested: [[1, 9], [3]] })
    ).toEqual({ nested: [[1, 9], [3]] });
  });

  it("replaces arrays with non-arrays and the reverse", () => {
    expect(applyDiff({ value: ["a"] }, { value: "a" as any })).toEqual({
      value: "a",
    });
    expect(applyDiff({ value: "a" as any }, { value: ["a"] })).toEqual({
      value: ["a"],
    });
    expect(applyDiff({ value: [] }, { value: ["a"] })).toEqual({
      value: ["a"],
    });
    expect(applyDiff({ value: ["a"] }, { value: [] })).toEqual({ value: [] });
  });

  it("applies nested object key add, update, and delete diffs", () => {
    expect(
      applyDiff(
        { user: { name: "Ada" } },
        { user: { name: "Ada", role: "admin" } }
      )
    ).toEqual({ user: { name: "Ada", role: "admin" } });
    expect(
      applyDiff(
        { user: { name: "Ada", role: "admin" } },
        { user: { name: "Ada" } }
      )
    ).toEqual({ user: { name: "Ada" } });
    expect(
      applyDiff(
        { user: { name: "Ada", prefs: { theme: "light" } } },
        { user: { name: "Bea", prefs: { theme: "dark" } } }
      )
    ).toEqual({ user: { name: "Bea", prefs: { theme: "dark" } } });
  });

  it("keeps plain-object patch compatibility", () => {
    const target: any = { foo: "old", removed: true, nested: { a: 1, b: 2 } };
    patch(target, { foo: "bar", removed: null, nested: { b: 3 } });
    expect(target).toEqual({ foo: "bar", nested: { a: 1, b: 3 } });
  });

  it("ignores prototype pollution keys", () => {
    const target: any = { safe: 1 };
    patch(
      target,
      JSON.parse(
        '{"__proto__": {"polluted": true}, "constructor": {"prototype": {"polluted": true}}, "prototype": {"polluted": true}, "safe": 2}'
      )
    );
    expect(target.safe).toBe(2);
    expect(({} as any).polluted).toBeUndefined();
    expect(Object.getPrototypeOf(target)).toBe(Object.prototype);
    expect(Object.prototype.hasOwnProperty.call(target, "__proto__")).toBe(
      false
    );
  });

  it("patches live store arrays in place", () => {
    const s = store({ cards: [] as string[] });
    s.cards.push("c1");
    const remote = store({ cards: [] as string[] });
    patch(remote, diff({ cards: [] }, json(s)) as any);
    expect(json(remote).cards).toEqual(["c1"]);
    expect(Array.isArray(remote.cards)).toBe(true);
  });
});

describe("sync() array and marker diffs", () => {
  const stops: Array<() => void> = [];

  afterEach(() => {
    while (stops.length) stops.pop()?.();
  });

  async function syncPair(
    initial: any,
    mutate: (s: any) => void,
    sockets = createPairedSockets()
  ) {
    const a = store(json(initial));
    const b = store(json(initial));
    stops.push(sync(sockets[0], a, { throttle: 0 }));
    stops.push(sync(sockets[1], b, { throttle: 0, receiveOnly: true }));
    mutate(a);
    await flushSync();
    return { a, b };
  }

  it("syncs array push, replace, pop, splice, and clear over a custom socket", async () => {
    let pair = await syncPair({ cards: [] as string[] }, (s) => {
      s.cards.push("c1");
    });
    expect(json(pair.b).cards).toEqual(["c1"]);

    pair = await syncPair({ cards: [] as string[] }, (s) => {
      s.cards = ["c1", "c2"];
    });
    expect(json(pair.b).cards).toEqual(["c1", "c2"]);

    pair = await syncPair({ cards: ["c1", "c2"] }, (s) => {
      s.cards.pop();
    });
    expect(json(pair.b).cards).toEqual(["c1"]);

    pair = await syncPair({ cards: ["a", "b", "c"] }, (s) => {
      s.cards.splice(1, 1);
    });
    expect(json(pair.b).cards).toEqual(["a", "c"]);

    pair = await syncPair({ cards: ["c1"] }, (s) => {
      s.cards = [];
    });
    expect(json(pair.b).cards).toEqual([]);
  });

  it("syncs nested array items and nested arrays", async () => {
    let pair = await syncPair(
      { items: [{ id: 1, title: "a" }] },
      (s) => {
        s.items[0].title = "b";
      }
    );
    expect(json(pair.b).items).toEqual([{ id: 1, title: "b" }]);

    pair = await syncPair({ items: [{ id: 1, title: "a" }] }, (s) => {
      s.items.push({ id: 2, title: "c" });
    });
    expect(json(pair.b).items).toEqual([
      { id: 1, title: "a" },
      { id: 2, title: "c" },
    ]);

    pair = await syncPair(
      {
        items: [
          { id: 1, title: "a" },
          { id: 2, title: "c" },
        ],
      },
      (s) => {
        s.items.splice(1, 1);
      }
    );
    expect(json(pair.b).items).toEqual([{ id: 1, title: "a" }]);

    pair = await syncPair({ nested: [[1, 2], [3]] }, (s) => {
      s.nested[0][1] = 9;
    });
    expect(json(pair.b).nested).toEqual([[1, 9], [3]]);
  });

  it("syncs object key adds, deletes, and primitive edge values", async () => {
    let pair = await syncPair({ user: { name: "Ada" } } as any, (s) => {
      s.user.role = "admin";
    });
    expect(json(pair.b).user).toEqual({ name: "Ada", role: "admin" });

    pair = await syncPair({ user: { name: "Ada", role: "admin" } }, (s) => {
      delete s.user.role;
    });
    expect(json(pair.b).user).toEqual({ name: "Ada" });

    pair = await syncPair(
      { n: 1, flag: true, text: "x", empty: "y" },
      (s) => {
        s.n = 0;
        s.flag = false;
        s.text = "";
        s.empty = null;
      }
    );
    expect(json(pair.b)).toEqual({ n: 0, flag: false, text: "", empty: null });
  });

  it("syncs array diffs over MessagePort", async () => {
    const sockets = createMessagePortSockets();
    const { b } = await syncPair(
      { cards: [] as string[] },
      (s) => {
        s.cards.push("c1");
      },
      sockets
    );
    expect(json(b).cards).toEqual(["c1"]);
  });

  it("syncs array diffs over BroadcastChannel", async () => {
    const a = store({ cards: [] as string[] });
    const b = store({ cards: [] as string[] });
    const channel = "jods-sync-patch-arrays";
    stops.push(syncWithBroadcastChannel(a, channel, { throttle: 0 }));
    stops.push(
      syncWithBroadcastChannel(b, channel, { throttle: 0, receiveOnly: true })
    );
    a.cards.push("c1");
    await flushSync();
    expect(json(b).cards).toEqual(["c1"]);
    a.cards = ["c1", "c2"];
    await flushSync();
    expect(json(b).cards).toEqual(["c1", "c2"]);
    a.cards.pop();
    await flushSync();
    expect(json(b).cards).toEqual(["c1"]);
  });
});

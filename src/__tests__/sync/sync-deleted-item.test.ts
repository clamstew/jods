import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../core/store";
import { computed } from "../../computed";
import { json } from "../../json";
import { onUpdate } from "../../life-cycle/on-update";
import { patch, sync } from "../../sync";
import type { SyncOptions } from "../../sync";

const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const card = (n: unknown = "a") => ({ title: n, col: n, tag: { x: n, y: n } });

/** Peers that all hear each other, on an ordered wire that takes `delay` ms. */
function peers(count: number, init: () => any, o: SyncOptions<any> = {}, delay = 10) {
  const all = Array.from({ length: count }, () => {
    const socket: any = { sent: [], onmessage: null };
    socket.send = (data: string) => {
      socket.sent.push(JSON.parse(data).changes);
      setTimeout(() => {
        for (const other of all) if (other.socket !== socket) other.socket.onmessage({ data });
      }, delay);
    };
    return { socket, s: store<any>(init()) };
  });
  for (const { socket, s } of all) sync(socket, s, { throttleMs: 0, ...o });
  return all;
}

describe("a change to a deleted item (#373)", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it.each([{}, { throttleMs: 100 }, { batchUpdates: true }, { sensitiveKeys: ["pw"] }])(
    "stays deleted for three peers (%o)",
    async (o) => {
      const [a, b, c] = peers(3, () => ({ cards: { c: card() } }), o);
      delete a.s.cards.c;
      b.s.cards.c.title = "b";
      c.s.cards.c.tag.z = "c";
      await tick(1000);
      for (const { s } of [a, b, c]) expect(json(s)).toEqual({ cards: {} });
    }
  );

  it("is dropped at every depth, and for a parent that is null or a primitive", () => {
    const changes = { u: { tag: { x: { __new: 1 } }, plain: 1 }, n: { __new: 1 } };
    for (const start of [{}, { u: null }, { u: 5 }, { u: undefined }])
      expect(patch({ ...start } as any, changes)).toEqual({ ...start, n: 1 });
  });

  it("does not make an item in a list that got shorter", () => {
    const s: any = store({ l: [card(1)] });
    patch(s, { l: { 2: { title: { __old: 3, __new: 4 } } } });
    expect(json(s)).toEqual({ l: [card(1)] });
  });

  it("a new item, and a plain value, still arrive whole", async () => {
    const [a, b] = peers(2, () => ({ cards: {}, x: 5 }));
    a.s.cards.c = card();
    await tick(50);
    expect(json(b.s).cards).toEqual({ c: card() });
    const plain = JSON.parse('{"7":{"a":null},"e":{},"constructor":{"p":1},"__proto__":{"p":1}}');
    for (const target of [{}, { x: 5 }, { x: null }]) {
      const { x } = patch(target as any, { x: plain }) as any;
      expect(x).toEqual({ 7: { a: null }, e: {} });
      expect(Object.keys(x)).toEqual(["7", "e"]);
    }
    const when = new Date(0);
    expect((patch({} as any, { when }) as any).when).toBe(when);
  });

  it("a deep plain value is checked for markers once", () => {
    let deep: any = {};
    for (let i = 0; i < 200; i++) deep = { a: deep };
    const values = vi.spyOn(Object, "values");
    patch({} as any, { deep });
    const calls = values.mock.calls.length;
    values.mockRestore();
    expect(calls).toBeLessThan(300);
  });

  it("random sessions never leave an item with only some of its fields", async () => {
    let seed = 11;
    const rnd = (n: number) => ((seed = (seed * 16807) % 2147483647) >> 8) % n;
    let raced = 0;
    for (let run = 0; run < 60; run++) {
      const all = peers(
        2 + rnd(2),
        () => ({ cards: { a: card(), b: card() } }),
        { throttleMs: [0, 20, 100][rnd(3)], batchUpdates: !rnd(3), batchTimeWindow: 60 },
        rnd(40)
      );
      for (let i = 0; i < 20; i++) {
        const { cards } = all[rnd(all.length)].s;
        const id = "ab"[rnd(2)];
        if (!cards[id]) cards[id] = card(i);
        else
          [
            () => delete cards[id],
            () => (cards[id].title = i),
            () => (cards[id].tag.x = i),
            () => (cards[id] = card(i)),
          ][rnd(4)]();
        await tick(rnd(30));
        for (const { s } of all)
          for (const item of Object.values<any>(json(s).cards)) {
            expect(Object.keys(item).sort(), `run ${run}`).toEqual(["col", "tag", "title"]);
            expect(Object.keys(item.tag).sort(), `run ${run}`).toEqual(["x", "y"]);
          }
        if (new Set(all.map(({ s }) => Object.keys(json(s).cards).length)).size > 1) raced++;
      }
      await tick(1000);
    }
    expect(raced).toBeGreaterThan(100); // peers did disagree while it ran
  });
});

describe("what a remote can send (#318)", () => {
  const receiver = (init: any, o: SyncOptions<any> = {}) => {
    const socket: any = { sent: [], onmessage: null, send: (m: string) => socket.sent.push(m) };
    const s: any = store(init);
    sync(socket, s, { throttleMs: 0, ...o });
    return {
      s,
      socket,
      receive: (changes: any) =>
        socket.onmessage({ data: JSON.stringify({ clientId: "remote", changes }) }),
    };
  };

  it.each([{ __new: 3000000 }, { __new: -1 }, 0, null, { __removed: 1 }])(
    "cannot set the length of a list to %o",
    (length) => {
      const { s, receive } = receiver({ l: [1, 2], x: 0 });
      receive({ l: { length, name: { __new: 1 } }, x: { __new: 1 } });
      expect(json(s)).toEqual({ l: [1, 2], x: 1 });
      expect(Object.keys(s.l)).toEqual(["0", "1"]);
    }
  );

  it("cannot store a change object, or an unsafe key, over a primitive", () => {
    const { s, receive } = receiver({ x: 5 });
    receive(JSON.parse('{"x":{"constructor":{"__new":1},"__proto__":{"p":1},"y":{"__new":2}}}'));
    expect(json(s)).toEqual({ x: 5 });
    receive(JSON.parse('{"x":{"constructor":1,"__proto__":{"p":1},"y":2}}'));
    expect(Object.getOwnPropertyNames(json(s).x)).toEqual(["y"]);
  });

  it("empty slots and undefined arrive as null, not as {}", () => {
    const a = receiver({ l: [1], o: {} });
    const b = receiver({ l: [1], o: {} });
    a.s.l[3] = 4;
    a.s.l.push(undefined);
    a.s.o.u = undefined;
    for (const data of a.socket.sent) b.socket.onmessage({ data });
    expect(json(b.s)).toEqual({ l: [1, null, null, 4, null], o: { u: null } });
    a.s.l.pop();
    b.socket.onmessage({ data: a.socket.sent.at(-1) });
    expect(json(b.s).l).toEqual([1, null, null, 4]);
  });

  it("a relay passes a remote change on whole, as one message", () => {
    const init = () => ({ l: [{ i: 1, t: 1 }, { i: 2, t: 2 }, { i: 3, t: 3 }], x: 0 });
    const from = receiver(init());
    const hub: any = store(init());
    const [in_, out] = [0, 1].map(() => {
      const socket: any = { sent: [], onmessage: null, send: (m: string) => socket.sent.push(m) };
      sync(socket, hub, { throttleMs: 0 });
      return socket;
    });
    const to = receiver(init());
    from.s.l.splice(0, 1);
    in_.onmessage({ data: from.socket.sent[0] });
    expect(out.sent).toHaveLength(1);
    expect(in_.sent).toEqual([]);
    to.socket.onmessage({ data: out.sent[0] });
    expect(json(to.s)).toEqual(json(from.s));
    hub.x = 1; // a local write still goes out at once
    expect(out.sent).toHaveLength(2);
  });

  it.each(["filter", "send"])("a relay whose second %s throws still tells the third", (what) => {
    const hub: any = store({ x: 0, y: 0 });
    const errors: string[] = [];
    const socket = (send: (m: string) => void) => ({ onmessage: null as any, send });
    const first = socket(() => {});
    const second = socket(() => {
      if (what === "send") throw new Error("second");
    });
    const sent: any[] = [];
    const third = socket((m) => sent.push(JSON.parse(m).changes));
    const o = { throttleMs: 0, onError: (e: Error) => void errors.push(e.message) };
    const fail = () => {
      throw new Error("second");
    };
    sync(first, hub, o);
    sync(second, hub, { ...o, ...(what === "filter" ? { filter: fail } : { onError: fail }) });
    sync(third, hub, o);
    let broken = true;
    onUpdate(hub, () => {
      if (broken && hub.x) throw new Error("subscriber");
    });
    const changes = { x: { __new: 1 }, y: { __new: 1 } };
    first.onmessage({ data: JSON.stringify({ clientId: "remote", changes }) });
    expect(sent).toEqual([{ x: { __old: 0, __new: 1 }, y: { __old: 0, __new: 1 } }]);
    expect(errors).toEqual(["subscriber", "second"]);
    broken = false;
  });

  it("an onError that throws is called once for each error", () => {
    const onError = vi.fn(() => {
      throw new Error("mine");
    });
    const { receive } = receiver({ x: 0 }, { onError, sanitize: () => { throw new Error("bad"); } });
    expect(() => receive({ x: 1 })).toThrow("mine");
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("onPatchReceive sees only the four known fields", () => {
    const seen = vi.fn();
    const { socket } = receiver({ x: 0 }, { onPatchReceive: seen });
    const message = { clientId: "remote", changes: { x: 1 }, prefix: "jods-sync", timestamp: 5 };
    socket.onmessage({ data: JSON.stringify({ ...message, admin: true }) });
    expect(seen).toHaveBeenCalledWith(message);
  });

  it("receiveOnly never copies the baseline", () => {
    const { s, receive } = receiver({ big: { a: 1 }, x: 0 }, { receiveOnly: true });
    const before = json(s).big;
    const keys = vi.spyOn(Object, "keys");
    s.x = 1; // would wait for a send
    receive({ x: { __new: 2 } });
    const copied = keys.mock.calls.some(([value]) => value === before);
    keys.mockRestore();
    expect(copied).toBe(false);
    expect(json(s).x).toBe(2);
  });
});

describe("a subscriber that throws does not stop a patch", () => {
  const run = (init: any, changes: any) => {
    const s: any = store(init);
    let on = false;
    onUpdate(s, () => {
      if (on) throw new Error("first");
    });
    on = true;
    expect(() => patch(s, changes)).toThrow("first");
    return s;
  };

  it("closes every gap in a list", () => {
    const l = { 1: { __removed: 1 }, 2: { __removed: 4 } };
    const s = run({ l: ["a", "b", "c", "d", "e"] }, { l });
    expect(s.l.length).toBe(3);
    expect(json(s)).toEqual({ l: ["a", "d", "e"] });
  });

  it("sets and removes every key next to a computed one", () => {
    const item = () => ({ q: 1, n: 0, gone: 1, sum: computed(() => 7) });
    const next = { q: 5, n: 5, z: 5 };
    const s = run({ u: item(), l: [item(), 2, 3] }, { u: { __new: next }, l: { __new: [next, 4] } });
    expect(json(s)).toEqual({ u: { ...next, sum: 7 }, l: [{ ...next, sum: 7 }, 4] });
  });

  it("a subscriber can patch too, and keeps its own errors", () => {
    const s: any = store({ x: 0, y: 0 });
    const inner: any = store({ z: 0 });
    onUpdate(inner, () => {
      if (inner.z) throw new Error("inner");
    });
    const seen: string[] = [];
    onUpdate(s, () => {
      if (!s.x || seen.length) return;
      try {
        patch(inner, { z: 1 });
      } catch (e) {
        seen.push((e as Error).message);
      }
    });
    patch(s, { x: 1, y: 1 });
    expect([seen, json(s)]).toEqual([["inner"], { x: 1, y: 1 }]);
  });

  it("circular data on both sides fails at once", () => {
    const mk = () => {
      const o: any = { n: 1 };
      o.a = o;
      o.b = o;
      return o;
    };
    const target = { c: computed(() => 1), x: mk() };
    expect(() => patch(target as any, { c: 1, x: mk() })).toThrow(RangeError);
    expect(() => patch({ x: mk() } as any, { x: mk() })).toThrow(RangeError);
  });
});

describe("send and onError both throw", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const setup = (text: string) => {
    const sent: any[] = [];
    let broken = true;
    const socket: any = {
      readyState: 1,
      onmessage: null,
      send: (m: string) => {
        if (broken) throw new Error(text);
        sent.push(JSON.parse(m).changes);
      },
    };
    const s: any = store({ x: 0, y: 0 });
    const onError = () => {
      throw new Error("mine");
    };
    sync(socket, s, { throttleMs: 0, reconnectDelay: 100, onError });
    expect(() => (s.x = 1)).toThrow("mine");
    broken = false;
    return { s, sent };
  };

  it("sends the change with the next write", () => {
    const { s, sent } = setup("network");
    s.y = 1;
    expect(sent).toEqual([{ x: { __old: 0, __new: 1 }, y: { __old: 0, __new: 1 } }]);
  });

  it("sends it again after the reconnect delay when the socket is closed", async () => {
    const { sent } = setup("socket closed");
    await tick(99);
    expect(sent).toEqual([]);
    await tick(1);
    expect(sent).toEqual([{ x: { __old: 0, __new: 1 } }]);
  });
});

describe("the retry count (#318)", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const setup = () => {
    const on: Record<string, (e?: any) => void> = {};
    const socket: any = {
      readyState: 3,
      reconnect: vi.fn(),
      send: vi.fn(),
      addEventListener: (type: string, fn: any) => (on[type] = fn),
    };
    const s: any = store({ x: 0 });
    sync(socket, s, { throttleMs: 0, reconnectDelay: 100 });
    return { on, socket, s };
  };

  it.each(["send", "message", "open"])("goes back to zero after a %s", async (type) => {
    const { on, socket, s } = setup();
    await tick(100); // the first try
    on.close();
    await tick(199);
    expect(socket.reconnect).toHaveBeenCalledTimes(1); // the second waits longer
    await tick(1);
    expect(socket.reconnect).toHaveBeenCalledTimes(2);
    socket.readyState = 1;
    if (type === "send") s.x = 1;
    else on[type]({ data: "{}" });
    expect(socket.send).toHaveBeenCalledTimes(type === "send" ? 1 : 0);
    on.close();
    await tick(100);
    expect(socket.reconnect).toHaveBeenCalledTimes(3);
  });
});

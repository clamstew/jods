import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../core/store";
import { computed } from "../../computed";
import { json } from "../../json";
import { onUpdate } from "../../life-cycle/on-update";
import { patch, sync } from "../../sync";
import type { SyncOptions } from "../../sync";
import { flush } from "../../index";

const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms);

/** Two sides on a wire that delivers at once. `a` has the state, `b` starts with `start`. */
function link(state: any, start: any, oa: SyncOptions<any> = {}, ob: SyncOptions<any> = {}) {
  const [x, y] = [0, 1].map(() => ({ sent: [] as any[], onmessage: null as any, send: null as any }));
  for (const [me, other] of [[x, y], [y, x]])
    me.send = (data: string) => {
      me.sent.push(JSON.parse(data).changes);
      flush();
      other.onmessage({ data });
    };
  const [a, b] = [store<any>(state), store<any>(start)];
  sync(x, a, { throttleMs: 0, ...oa });
  sync(y, b, { throttleMs: 0, ...ob });
  return { a, b, x, y };
}

describe("a side that does not have the object yet (#398, 6.0)", () => {
  it("a client that starts empty does not get a half-filled object from later changes", () => {
    const empty = link({ messages: [], settings: { theme: "l", size: 1 } }, {});
    empty.a.messages.push("hi");
    flush();
    empty.a.settings.theme = "d";
    flush();
    expect(json(empty.b)).toEqual({});

    // Seed the empty side with plain state, then later changes arrive
    const seeded = link({ messages: [], settings: { theme: "l", size: 1 } }, {});
    seeded.y.onmessage({
      data: JSON.stringify({
        clientId: "seed",
        changes: { messages: [], settings: { theme: "l", size: 1 } },
      }),
    });
    flush();
    expect(json(seeded.b)).toEqual({ messages: [], settings: { theme: "l", size: 1 } });
    seeded.a.messages.push("hi");
    flush();
    seeded.a.settings.theme = "d";
    flush();
    expect(json(seeded.b)).toEqual({ messages: ["hi"], settings: { theme: "d", size: 1 } });
  });

  it("a server that starts empty drops a partial settings change, and passes a plain seed on", () => {
    const hub = store<any>({});
    const all = [0, 1].map(() => {
      const socket: any = { sent: [], onmessage: null, send: (m: string) => socket.sent.push(m) };
      sync(socket, hub, { throttleMs: 0 });
      return socket;
    });
    const changes = { settings: { theme: { __old: "l", __new: "d" } } };
    all[0].onmessage({ data: JSON.stringify({ clientId: "remote", changes }) });
    flush();
    expect(json(hub)).toEqual({});
    expect(all[1].sent).toEqual([]);
    all[0].onmessage({
      data: JSON.stringify({
        clientId: "remote",
        changes: { settings: { theme: "d", size: 1 } },
      }),
    });
    flush();
    expect(json(hub)).toEqual({ settings: { theme: "d", size: 1 } });
    expect(all[1].sent.map((m: string) => JSON.parse(m).changes)).toEqual([
      { settings: { __added: { theme: "d", size: 1 } } },
    ]);
  });

  it("changes that mapToPatch or mapFromPatch put under a new key need a plain seed", () => {
    const cursors = (changes: any) => ({ cursors: { ann: changes.me } });
    for (const [oa, ob, seed] of [
      [{ mapToPatch: cursors }, {}, { cursors: { ann: { x: 0, y: 0 } } }],
      // mapFromPatch remaps incoming `me`; seed with that shape
      [{}, { mapFromPatch: cursors }, { me: { x: 0, y: 0 } }],
    ]) {
      const dropped = link({ me: { x: 0, y: 0 } }, {}, oa as any, ob as any);
      dropped.a.me.x = 5;
      flush();
      dropped.a.me.y = 6;
      flush();
      expect(json(dropped.b)).toEqual({});

      const { a, b, y } = link({ me: { x: 0, y: 0 } }, {}, oa as any, ob as any);
      y.onmessage({
        data: JSON.stringify({ clientId: "seed", changes: seed }),
      });
      flush();
      a.me.x = 5;
      flush();
      a.me.y = 6;
      flush();
      expect(json(b)).toEqual({ cursors: { ann: { x: 5, y: 6 } } });
    }
  });

  it("a new item that was refused at first stays missing until a whole item arrives", () => {
    const filter = (changes: any) => !JSON.stringify(changes).includes("draft");
    const { a, b } = link({ docs: {} }, { docs: {} }, { filter });
    a.docs.d = { state: "draft", title: "t" };
    flush();
    a.docs.d.title = "t2";
    flush();
    expect(json(b)).toEqual({ docs: {} });
    // A field-only edit would still be a marker update and stay dropped; re-add whole
    delete a.docs.d;
    flush();
    a.docs.d = { state: "ready", title: "t2" };
    flush();
    expect(json(b)).toEqual({ docs: { d: { state: "ready", title: "t2" } } });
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
    // 5.x vivified `{ y: 2 }` from markers; 6.0 drops a marker update over a primitive
    const { s, receive } = receiver({ x: 5 });
    receive(JSON.parse('{"x":{"constructor":{"__new":1},"__proto__":{"p":1},"y":{"__new":2}}}'));
    expect(json(s)).toEqual({ x: 5 });
    receive(JSON.parse('{"x":{"constructor":1,"__proto__":{"p":1},"y":2}}'));
    expect(Object.getOwnPropertyNames(json(s).x)).toEqual(["y"]);
  });

  it("a relay passes a remote change on whole, as one message", () => {
    const init = () => ({ l: [{ i: 1, t: 1 }, { i: 2, t: 2 }, { i: 3, t: 3 }], x: 0 });
    const from = receiver(init());
    const hub: any = store(init());
    const [in_, out] = [0, 1].map(() => {
      const socket: any = { sent: [], onmessage: null, send: (m: string) => socket.sent.push(m) };
      sync(socket, hub, { throttleMs: 0 });
      flush();
      return socket;
    });
    const to = receiver(init());
    from.s.l.splice(0, 1);
    flush();
    in_.onmessage({ data: from.socket.sent[0] });
    flush();
    expect(out.sent).toHaveLength(1);
    expect(in_.sent).toEqual([]);
    to.socket.onmessage({ data: out.sent[0] });
    flush();
    expect(json(to.s)).toEqual(json(from.s));
    hub.x = 1;
    flush(); // a local write still goes out at once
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
        flush();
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
    socket.readyState = 3;
    on.close();
    await tick(199);
    expect(socket.reconnect).toHaveBeenCalledTimes(1); // the second waits longer
    await tick(1);
    expect(socket.reconnect).toHaveBeenCalledTimes(2);
    socket.readyState = 1;
    if (type === "send") s.x = 1;
    else on[type]({ data: "{}" });
    expect(socket.send).toHaveBeenCalledTimes(type === "send" ? 1 : 0);
    socket.readyState = 3;
    on.close();
    await tick(100);
    expect(socket.reconnect).toHaveBeenCalledTimes(3);
  });
});

describe("open cancels a pending reconnect (#534)", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const setup = (readyState: number) => {
    const on: Record<string, (e?: any) => void> = {};
    const socket: any = {
      readyState,
      reconnect: vi.fn(),
      send: vi.fn(),
      addEventListener: (type: string, fn: any) => (on[type] = fn),
    };
    const stop = sync(socket, store({ x: 0 }), {
      throttleMs: 0,
      reconnectDelay: 100,
    });
    return { on, socket, stop };
  };

  it("does not call reconnect() when a CONNECTING socket opens before the delay", async () => {
    const { on, socket, stop } = setup(0);
    socket.readyState = 1;
    on.open();
    await tick(100);
    expect(socket.reconnect).not.toHaveBeenCalled();
    stop();
  });

  it("does not call reconnect() when open fires before a scheduled retry", async () => {
    const { on, socket, stop } = setup(3);
    await tick(50);
    socket.readyState = 1;
    on.open();
    await tick(100);
    expect(socket.reconnect).not.toHaveBeenCalled();
    stop();
  });

  it("still reconnects a socket that stays closed", async () => {
    const { socket, stop } = setup(3);
    await tick(100);
    expect(socket.reconnect).toHaveBeenCalledTimes(1);
    stop();
  });

  it("still reconnects after a CONNECTING socket closes", async () => {
    const { on, socket, stop } = setup(0);
    socket.readyState = 3;
    on.close();
    await tick(199);
    expect(socket.reconnect).not.toHaveBeenCalled();
    await tick(1);
    expect(socket.reconnect).toHaveBeenCalledTimes(1);
    stop();
  });

  it("still reconnects a CONNECTING socket that never opens", async () => {
    const { socket, stop } = setup(0);
    await tick(100);
    expect(socket.reconnect).toHaveBeenCalledTimes(1);
    stop();
  });
});

describe("a socket without readyState still reconnects (#534)", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const setup = () => {
    const on: Record<string, (e?: any) => void> = {};
    const statuses: string[] = [];
    const socket: any = {
      reconnect: vi.fn(),
      send: vi.fn(),
      addEventListener: (type: string, fn: any) => (on[type] = fn),
    };
    const stop = sync(socket, store({ x: 0 }), {
      throttleMs: 0,
      reconnectDelay: 100,
      onConnectionStatusChange: (status) => statuses.push(status),
    });
    return { on, socket, statuses, stop };
  };

  it.each(["close", "error"])(
    "calls reconnect() after %s and does not resume as connected",
    async (type) => {
      const { on, socket, statuses, stop } = setup();
      on[type]();
      await tick(100);
      expect(socket.reconnect).toHaveBeenCalledTimes(1);
      expect(statuses.at(-1)).not.toBe("connected");
      expect(socket.send).not.toHaveBeenCalled();
      stop();
    },
  );
});

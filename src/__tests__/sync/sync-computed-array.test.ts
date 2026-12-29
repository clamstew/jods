import { describe, it, expect, afterEach } from "vitest";
import { store } from "../../core/store";
import { computed } from "../../computed";
import { json } from "../../json";
import { patch } from "../../sync/patch";
import { sync } from "../../test/withFilter";
import { flush } from "../../index";

function createPairedSockets() {
  const left: any = {
    send(msg: string) {
      left.sent.push(msg);
      queueMicrotask(() => right.onmessage?.({ data: msg }));
    },
    onmessage: null as ((event: { data: string }) => void) | null,
    readyState: 1,
    sent: [] as string[],
  };
  const right: any = {
    send(msg: string) {
      right.sent.push(msg);
      queueMicrotask(() => left.onmessage?.({ data: msg }));
    },
    onmessage: null as ((event: { data: string }) => void) | null,
    readyState: 1,
    sent: [] as string[],
  };
  return [left, right] as const;
}

async function flushSync() {
  await new Promise((r) => setTimeout(r, 30));
}

describe("sync computed() keys and throttle: 0 array deletion", () => {
  const stops: Array<() => void> = [];

  afterEach(() => {
    while (stops.length) stops.pop()?.();
  });

  async function syncPeers(
    a: any,
    b: any,
    options: Record<string, unknown> = {}
  ) {
    const sockets = createPairedSockets();
    const errors: Error[] = [];
    const onError = (err: Error) => {
      errors.push(err);
    };
    stops.push(sync(sockets[0], a, { throttle: 0, onError, ...options }));
    stops.push(sync(sockets[1], b, { throttle: 0, onError, ...options }));
    return { sockets, errors };
  }

  it("syncs stores with top-level computed() declared in store()", async () => {
    const a = store({
      items: ["a", "b"],
      count: computed(function (this: { items: string[] }) {
        return this.items.length;
      }),
    });
    const b = store({
      items: ["a", "b"],
      count: computed(function (this: { items: string[] }) {
        return this.items.length;
      }),
    });
    const { sockets, errors } = await syncPeers(a, b);

    a.items.push("c");
    await flushSync();

    expect(errors).toEqual([]);
    expect(json(a).items).toEqual(["a", "b", "c"]);
    expect(json(b).items).toEqual(["a", "b", "c"]);
    expect(a.count).toBe(3);
    expect(b.count).toBe(3);
    expect(sockets[0].sent).toHaveLength(1);
    expect(JSON.parse(sockets[0].sent[0]).changes).not.toHaveProperty("count");
    b.items.push("d");
    expect(b.count).toBe(4);
  });

  it("syncs stores with top-level computed() attached after creation", async () => {
    const a = store({ items: ["a", "b"] });
    const b = store({ items: ["a", "b"] });
    (a as any).count = computed(() => a.items.length);
    (b as any).count = computed(() => b.items.length);
    const { errors } = await syncPeers(a, b);

    a.items.push("c");
    await flushSync();

    expect(errors).toEqual([]);
    expect(json(b).items).toEqual(["a", "b", "c"]);
    expect((b as any).count).toBe(3);
    b.items.push("d");
    expect((b as any).count).toBe(4);
  });

  it("syncs nested object computed() with and without allowKeys", async () => {
    for (const options of [{}, { allowKeys: ["user"] }]) {
      const a = store({ user: { first: "Ada", last: "Lovelace" } });
      const b = store({ user: { first: "Ada", last: "Lovelace" } });
      (a.user as any).full = computed(() => `${a.user.first} ${a.user.last}`);
      (b.user as any).full = computed(() => `${b.user.first} ${b.user.last}`);
      const { errors } = await syncPeers(a, b, options);

      a.user.first = "Grace";
      await flushSync();

      expect(errors).toEqual([]);
      expect(b.user.first).toBe("Grace");
      expect((b.user as any).full).toBe("Grace Lovelace");
      b.user.last = "Hopper";
      expect((b.user as any).full).toBe("Grace Hopper");
    }
  });

  it("syncs array-element computed() and keeps it reactive", async () => {
    for (const options of [{}, { allowKeys: ["items"] }]) {
      const a = store({ items: [{ x: 1, y: 2 }] });
      const b = store({ items: [{ x: 1, y: 2 }] });
      (a.items[0] as any).d = computed(() => a.items[0].x * 2);
      (b.items[0] as any).d = computed(() => b.items[0].x * 2);
      const { sockets, errors } = await syncPeers(a, b, options);

      a.items[0].x = 4;
      await flushSync();

      expect(errors).toEqual([]);
      expect(b.items[0].x).toBe(4);
      expect(b.items[0].y).toBe(2);
      expect("d" in b.items[0]).toBe(true);
      expect((b.items[0] as any).d).toBe(8);
      b.items[0].x = 5;
      expect((b.items[0] as any).d).toBe(10);
      const payload = JSON.parse(sockets[0].sent[0]);
      expect(JSON.stringify(payload.changes)).not.toContain('"d"');
    }
  });

  it("syncs computed() inside arrays nested in objects", async () => {
    for (const options of [{}, { allowKeys: ["box"] }]) {
      const a = store({ box: { items: [{ x: 1 }] } });
      const b = store({ box: { items: [{ x: 1 }] } });
      (a.box.items[0] as any).d = computed(() => a.box.items[0].x * 2);
      (b.box.items[0] as any).d = computed(() => b.box.items[0].x * 2);
      const { errors } = await syncPeers(a, b, options);

      a.box.items[0].x = 6;
      await flushSync();

      expect(errors).toEqual([]);
      expect(b.box.items[0].x).toBe(6);
      expect((b.box.items[0] as any).d).toBe(12);
      b.box.items[0].x = 7;
      expect((b.box.items[0] as any).d).toBe(14);
    }
  });

  it("ignores a legacy incoming patch that still contains computed() keys", () => {
    const s = store({ items: ["a", "b"], label: "old" });
    (s as any).count = computed(() => s.items.length);
    const socket: any = {
      send() {},
      onmessage: null,
      readyState: 1,
    };
    const errors: Error[] = [];
    stops.push(
      sync(socket, s, {
        throttle: 0,
        onError: (err) => errors.push(err),
      })
    );

    socket.onmessage({
      data: JSON.stringify({
        clientId: "legacy-peer",
        changes: {
          count: { __old: 2, __new: 99 },
          label: { __old: "old", __new: "new" },
          items: {
            1: { __old: "b", __new: "c" },
          },
        },
      }),
    });

    flush();
    expect(errors).toEqual([]);
    expect(s.label).toBe("new");
    expect(s.items).toEqual(["a", "c"]);
    expect((s as any).count).toBe(2);
    s.items.push("d");
    flush();
    expect((s as any).count).toBe(3);
  });

  it("skips computed() keys in patch() and still applies writable keys", () => {
    const s = store({ n: 1, label: "a" });
    (s as any).doubled = computed(() => s.n * 2);

    patch(s, {
      doubled: { __old: 2, __new: 50 },
      n: { __old: 1, __new: 4 },
      label: { __old: "a", __new: "b" },
    } as any);

    expect(s.n).toBe(4);
    expect(s.label).toBe("b");
    expect((s as any).doubled).toBe(8);
    s.n = 6;
    expect((s as any).doubled).toBe(12);
  });

  it("merges array elements in place so computed() survives object replacement diffs", () => {
    const s = store({ items: [{ x: 1, y: 2 }] });
    (s.items[0] as any).d = computed(() => s.items[0].x * 2);

    patch(s, {
      items: {
        0: { __old: { x: 1, y: 2, d: 2 }, __new: { x: 9, y: 2, d: 18 } },
      },
    } as any);

    expect(s.items[0].x).toBe(9);
    expect(s.items[0].y).toBe(2);
    expect("d" in s.items[0]).toBe(true);
    expect((s.items[0] as any).d).toBe(18);
    s.items[0].x = 3;
    expect((s.items[0] as any).d).toBe(6);
  });

  async function expectArrayDeletion(
    mutate: (items: string[]) => void,
    throttle: number
  ) {
    const a = store({ items: ["a", "b", "c"] });
    const b = store({ items: ["a", "b", "c"] });
    const sockets = createPairedSockets();
    stops.push(sync(sockets[0], a, { throttle }));
    stops.push(sync(sockets[1], b, { throttle }));

    mutate(a.items);
    await new Promise((r) => setTimeout(r, throttle > 0 ? throttle + 40 : 40));

    expect(json(a).items).toEqual(["a", "c"]);
    expect(json(b).items).toEqual(["a", "c"]);
    expect(a.items).toHaveLength(2);
    expect(b.items).toHaveLength(2);
    expect(sockets[0].sent.length + sockets[1].sent.length).toBe(1);
    expect(sockets[1].sent).toHaveLength(0);
  }

  it("converges splice(1, 1) with throttle: 0 in one message", async () => {
    await expectArrayDeletion((items) => {
      items.splice(1, 1);
    }, 0);
  });

  it("converges pop() with throttle: 0 in one message", async () => {
    const a = store({ items: ["a", "c", "b"] });
    const b = store({ items: ["a", "c", "b"] });
    const sockets = createPairedSockets();
    stops.push(sync(sockets[0], a, { throttle: 0 }));
    stops.push(sync(sockets[1], b, { throttle: 0 }));

    a.items.pop();
    await flushSync();

    expect(json(a).items).toEqual(["a", "c"]);
    expect(json(b).items).toEqual(["a", "c"]);
    expect(sockets[0].sent.length + sockets[1].sent.length).toBe(1);
  });

  it("converges filter() deletion with throttle: 0 in one message", async () => {
    await expectArrayDeletion((items) => {
      const next = items.filter((item) => item !== "b");
      items.splice(0, items.length, ...next);
    }, 0);
  });

  it("converges shift() with throttle: 0 in one message", async () => {
    const a = store({ items: ["b", "a", "c"] });
    const b = store({ items: ["b", "a", "c"] });
    const sockets = createPairedSockets();
    stops.push(sync(sockets[0], a, { throttle: 0 }));
    stops.push(sync(sockets[1], b, { throttle: 0 }));

    a.items.shift();
    await flushSync();

    expect(json(a).items).toEqual(["a", "c"]);
    expect(json(b).items).toEqual(["a", "c"]);
    expect(sockets[0].sent.length + sockets[1].sent.length).toBe(1);
  });

  it("still converges array deletion with the default throttle", async () => {
    await expectArrayDeletion((items) => {
      items.splice(1, 1);
    }, 100);
  });
});

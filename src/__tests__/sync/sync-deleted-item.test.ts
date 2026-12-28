import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../core/store";
import { json } from "../../json";
import { patch } from "../../sync";
import { sync, type SyncOptions } from "../../test/withFilter";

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

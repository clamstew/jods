import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../core/store";
import { computed } from "../../computed";
import { json } from "../../json";
import { sync } from "../../sync";
import type { SyncOptions } from "../../sync";

const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms);

/** Two sockets joined by an ordered wire that takes `delay` ms. */
function wire(delay = 0) {
  const make = (): any => ({ readyState: 1, sent: [] as any[] });
  const ends = [make(), make()];
  const on = ends.map(() => ({}) as Record<string, (e?: any) => void>);
  ends.forEach((end, i) => {
    end.addEventListener = (t: string, fn: any) => (on[i][t] = fn);
    end.removeEventListener = () => {};
    end.send = (data: string) => {
      if (end.readyState !== 1) throw new Error("socket is closed");
      end.sent.push(JSON.parse(data).changes);
      setTimeout(() => {
        if (ends[1 - i].readyState === 1) on[1 - i].message({ data });
      }, delay);
    };
    end.close = () => {
      end.readyState = 3;
      on[i].close();
    };
    end.open = () => {
      end.readyState = 1;
      on[i].open();
    };
  });
  return ends;
}

function pair<T extends object>(
  init: () => T,
  o: SyncOptions<any> = {},
  delay = 0,
) {
  const [a, b] = wire(delay);
  const A = store<any>(init() as any);
  const B = store<any>(init() as any);
  sync(a, A, { autoReconnect: false, ...o });
  sync(b, B, { autoReconnect: false, ...o });
  return { A, B, a, b };
}

describe("jods/sync keeps every write (#288)", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it.each([0, 5, 50, 95])(
    "keeps a write that waits while a remote patch arrives (%i ms apart)",
    async (gap) => {
      const { A, B } = pair(() => ({ x: 0, y: 0 }), {}, 10);
      B.y = 1;
      await tick(gap);
      A.x = 1;
      await tick(1000);
      expect(json(A)).toEqual({ x: 1, y: 1 });
      expect(json(B)).toEqual({ x: 1, y: 1 });
    },
  );

  it("notices a later edit inside an object the other side sent", async () => {
    const { A, B } = pair(() => ({ x: 0, u: null as any }), {}, 10);
    B.u = { n: 1 };
    await tick(60);
    A.x = 1; // waiting while { u } arrives
    await tick(60);
    A.u.n = 2;
    await tick(1000);
    expect(json(B)).toEqual({ x: 1, u: { n: 2 } });
  });

  it("does not delete a plain key that is computed on one side", async () => {
    const [a, b] = wire(10);
    const A = store<any>({ n: 1, twice: 0 });
    const B: any = store<any>({ n: 1, twice: computed((): number => B.n * 2) });
    sync(a, A);
    sync(b, B);
    A.twice = 5;
    await tick(50);
    B.n = 2;
    await tick(1000);
    expect(json(A)).toEqual({ n: 2, twice: 5 });
  });

  it("batchUpdates sends every nested change, as one message", async () => {
    const o = { batchUpdates: true, throttle: 10 };
    const { A, B, a } = pair(() => ({ u: { name: "", email: "" } }), o);
    A.u.name = "N";
    await tick(50);
    A.u.email = "E";
    await tick(1000);
    expect(json(B)).toEqual({ u: { name: "N", email: "E" } });
    expect(a.sent).toHaveLength(1);
  });

  it("removing and adding list items at once leaves no hole", async () => {
    const { A, B } = pair(() => ({ l: [1, 2, 3] }), { throttle: 0 }, 10);
    A.l.shift();
    B.l.push(4);
    await tick(1000);
    expect(json(A)).toEqual({ l: [2, 3, 4] });
    expect(json(B)).toEqual({ l: [2, 3, 4] });
  });

  it.each([{}, { batchUpdates: true }, { throttle: 0 }])(
    "sends writes made while the socket was closed (%o)",
    async (o) => {
      const { A, B, a } = pair(() => ({ x: 0, y: 0 }), o);
      A.x = 1;
      a.close();
      await tick(1000);
      A.y = 1;
      await tick(1000);
      expect(json(B)).toEqual({ x: "throttle" in o ? 1 : 0, y: 0 });
      a.open();
      await tick(1000);
      expect(json(B)).toEqual({ x: 1, y: 1 });
    },
  );

  it("tries again when send throws, but not when the message is too large", async () => {
    const { A, B, a } = pair(() => ({ x: "", y: 0 }), {
      throttle: 0,
      maxMessageSize: 1000,
      onError: () => {},
    });
    const { send } = a;
    a.send = () => {
      throw new Error("network");
    };
    A.x = "a";
    a.send = send;
    A.y = 1;
    await tick(10);
    expect(json(B)).toEqual({ x: "a", y: 1 });
    A.x = "z".repeat(2000);
    A.y = 2;
    await tick(10);
    expect(json(B)).toEqual({ x: "a", y: 2 });
  });

  it("a change that filter blocks does not hold back later ones", async () => {
    const { A, B } = pair(() => ({ draft: "", name: "" }), {
      throttle: 0,
      filter: (p: any) => !("draft" in p),
    });
    A.draft = "x";
    A.name = "n";
    await tick(10);
    expect(json(B)).toEqual({ draft: "", name: "n" });
  });

  it("both sides end equal in random sessions with one writer per key", async () => {
    let seed = 5;
    const rnd = (n: number) =>
      ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8) % n;
    const init = () => ({
      a: { p: 0, q: { r: 0 } },
      b: { p: 0, q: { r: 0 } },
      la: [0],
      lb: [0],
    });
    for (let run = 0; run < 300; run++) {
      const { A, B, a, b } = pair(
        init,
        {
          batchUpdates: !rnd(3),
          throttle: [0, 20, 100][rnd(3)],
          batchTimeWindow: 60,
        },
        rnd(40),
      );
      let down = false;
      for (let i = 1; i < 14; i++) {
        const [s, k] = rnd(2) ? [A, "a"] : [B, "b"];
        const list = s["l" + k];
        [
          () => (s[k].p = i),
          () => (s[k].q.r = i),
          () => (s[k] = { p: i, q: { r: i } }),
          () => (s[k]["n" + rnd(3)] = i),
          () => delete s[k]["n" + rnd(3)],
          () => list.push(i),
          () => list.shift(),
          () => list.splice(rnd(3), rnd(2), i),
        ][rnd(8)]();
        await tick(rnd(70));
        if (!down && !rnd(8)) {
          await tick(300); // nothing on the wire: jods does not resend that
          down = true;
          a.close();
          b.close();
        } else if (down && rnd(2)) {
          down = false;
          a.open();
          b.open();
        }
      }
      if (down) {
        a.open();
        b.open();
      }
      await tick(2000);
      expect(json(A), `run ${run}`).toEqual(json(B));
    }
  });
});

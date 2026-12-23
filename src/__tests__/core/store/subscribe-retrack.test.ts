/**
 * Regression tests for dynamic dependency re-tracking (#95 / #105).
 */
import { describe, it, expect } from "vitest";
import { store } from "../../../core/store";
import { computed, markComputedDirty } from "../../../computed";
import { history } from "../../../history";
import { getCurrentSubscriber } from "../../../core/store/signal";
import { STORE_CTX } from "../../../core/store/store-meta";
import { batch } from "../../../batch/index";

describe("subscribe dynamic dependency re-tracking", () => {
  it("picks up conditional reads after a branch flips", () => {
    const s = store({ show: false, secret: "v1" });
    let calls = 0;
    s.subscribe(() => {
      calls++;
      if (s.show) void s.secret;
    });

    calls = 0;
    s.show = true;
    expect(calls).toBeGreaterThan(0);

    calls = 0;
    s.secret = "v2";
    expect(calls).toBeGreaterThan(0);
  });

  it("drops deps that are no longer read", () => {
    const s = store({ mode: "a", a: 1, b: 1 });
    let calls = 0;
    s.subscribe(() => {
      calls++;
      if (s.mode === "a") void s.a;
      else void s.b;
    });

    calls = 0;
    s.mode = "b";
    expect(calls).toBeGreaterThan(0);

    calls = 0;
    s.a = 2;
    expect(calls).toBe(0);

    calls = 0;
    s.b = 2;
    expect(calls).toBeGreaterThan(0);
  });

  it("clears currentSubscriber and busy if the subscriber throws", () => {
    const s = store({ n: 0 });
    expect(() => {
      s.subscribe(() => {
        void s.n;
        throw new Error("boom");
      });
    }).toThrow("boom");

    expect(getCurrentSubscriber()).toBeNull();

    // Throwing during the initial call unsubscribes; later writes still work.
    let saw = false;
    s.subscribe(() => {
      void s.n;
      saw = true;
    });
    saw = false;
    s.n = 1;
    expect(saw).toBe(true);
    expect(getCurrentSubscriber()).toBeNull();
  });

  it("preserves prior deps when notify callback does not read (deferred UI)", async () => {
    const s = store({ a: 1, b: 1 });
    let paints = 0;
    let queued = false;
    let first = true;

    s.subscribe(() => {
      if (first) {
        first = false;
        paints++;
        void s.a; // establish fine-grained deps on initial run
        return;
      }
      if (queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        paints++;
        void s.a;
      });
    });

    expect(paints).toBe(1);

    s.b = 2;
    await new Promise<void>((r) => setTimeout(r));
    expect(paints).toBe(1);

    s.a = 2;
    await new Promise<void>((r) => setTimeout(r));
    expect(paints).toBe(2);
  });

  it("does not keep notifying after switching away from a branch that read another store", () => {
    const nav = store({ tab: "home" as "home" | "users" });
    const users = store({ search: "" });
    let calls = 0;
    nav.subscribe(() => {
      calls++;
      if (nav.tab === "users") void users.search;
    });

    calls = 0;
    nav.tab = "users";
    expect(calls).toBeGreaterThan(0);

    calls = 0;
    users.search = "q";
    expect(calls).toBeGreaterThan(0); // still on users tab

    calls = 0;
    nav.tab = "home";
    expect(calls).toBeGreaterThan(0);

    calls = 0;
    users.search = "q2";
    expect(calls).toBe(0); // switched away — users must not drive nav
  });

  it("notifies on every foreign-store write (STORE_SNAP must not leak)", () => {
    const nav = store({ tab: "users" as "home" | "users" });
    const users = store({ search: "" });
    const seen: string[] = [];
    nav.subscribe(() => {
      if (nav.tab === "users") seen.push(users.search);
    });

    users.search = "q1";
    users.search = "q2";
    users.search = "q3";
    expect(seen.filter((s) => s.startsWith("q"))).toEqual(["q1", "q2", "q3"]);
  });

  it("notifies when a nested foreign path changes", () => {
    const nav = store({ tab: "users" as "home" | "users" });
    const users = store({ profile: { name: "a" } });
    let calls = 0;
    nav.subscribe(() => {
      calls++;
      if (nav.tab === "users") void users.profile.name;
    });

    calls = 0;
    users.profile.name = "b";
    expect(calls).toBeGreaterThan(0);

    calls = 0;
    users.profile.name = "c";
    expect(calls).toBeGreaterThan(0);
  });

  it("keeps outer deps when a nested subscribe runs inside the callback", () => {
    const outer = store({ a: 1 });
    const inner = store({ n: 0 });
    let outerCalls = 0;
    outer.subscribe(() => {
      outerCalls++;
      void outer.a;
      // Nested subscribe must restore currentSubscriber so outer.a still tracks.
      inner.subscribe(() => {
        void inner.n;
      });
    });

    outerCalls = 0;
    outer.a = 2;
    expect(outerCalls).toBe(1);
    expect(getCurrentSubscriber()).toBeNull();
  });

  it("restores prior deps when retrack throws before reading anything", () => {
    const s = store({ a: 1 });
    let calls = 0;
    let shouldThrow = false;
    s.subscribe(() => {
      calls++;
      if (shouldThrow) throw new Error("boom");
      void s.a;
    });

    shouldThrow = true;
    calls = 0;
    expect(() => {
      s.a = 2;
    }).toThrow("boom");
    expect(getCurrentSubscriber()).toBeNull();

    // Prior dep on `a` restored — subscription still live.
    shouldThrow = false;
    calls = 0;
    s.a = 3;
    expect(calls).toBe(1);
  });

  it("does not restore stale own deps when retrack is foreign-only", () => {
    const s = store({ a: 1 });
    const other = store({ n: 0 });
    let calls = 0;
    let phase: "own" | "foreign" = "own";
    s.subscribe(() => {
      calls++;
      if (phase === "own") void s.a;
      else void other.n;
    });

    phase = "foreign";
    calls = 0;
    s.a = 2; // still subscribed to a → retracks as foreign-only
    expect(calls).toBe(1);

    calls = 0;
    s.a = 3;
    expect(calls).toBe(0); // stale own dep must be gone

    calls = 0;
    other.n = 1;
    expect(calls).toBe(1);
  });

  it("notifies once when subscriber reads both a dep and its computed", () => {
    const s = store({
      a: 1,
      dbl: computed(function (this: { a: number }) {
        return this.a * 2;
      }),
    });
    let calls = 0;
    s.subscribe(() => {
      calls++;
      void s.a;
      void s.dbl;
    });

    calls = 0;
    s.a = 2;
    expect(calls).toBe(1);
  });

  it("notifies once when subscriber only reads a computed of the changed dep", () => {
    const s = store({
      a: 1,
      dbl: computed(function (this: { a: number }) {
        return this.a * 2;
      }),
    });
    let calls = 0;
    let last = 0;
    s.subscribe(() => {
      calls++;
      last = s.dbl as unknown as number;
    });

    calls = 0;
    s.a = 2;
    expect(calls).toBe(1);
    expect(last).toBe(4);
  });

  it("drops stale computed.subscribers when branch stops reading the computed", () => {
    const s = store({
      mode: "on" as "on" | "off",
      a: 1,
      dbl: computed(function (this: { a: number }) {
        return this.a * 2;
      }),
    });
    let calls = 0;
    s.subscribe(() => {
      calls++;
      if (s.mode === "on") void s.dbl;
      else void s.mode;
    });

    calls = 0;
    s.mode = "off";
    expect(calls).toBeGreaterThan(0);

    calls = 0;
    s.a = 99;
    expect(calls).toBe(0);
  });

  it("notifies peer-store subscribers when written inside another store's batch", () => {
    const s1 = store({ x: 0 });
    const s2 = store({ b: 1 });
    let saw: number | undefined;
    s2.subscribe(() => {
      saw = s2.b;
    });
    batch(s1, () => {
      s2.b = 5;
    });
    expect(saw).toBe(5);
  });

  it("notifies cross-store computed subscribers on every write", () => {
    const a = store({ x: 1 });
    const b = store({ y: 0 });
    const c = computed(() => a.x * 2);
    const seen: number[] = [];
    b.subscribe(() => {
      void b.y;
      seen.push(c());
    });
    expect(seen).toEqual([2]);
    a.x = 2;
    a.x = 3;
    expect(seen).toEqual([2, 4, 6]);
  });

  it("notifies when a foreign store's computed is the only read", () => {
    const s1 = store({ n: 0 });
    const s2 = store({
      b: 1,
      dbl: computed(function (this: { b: number }) {
        return this.b * 2;
      }),
    });
    void s2.dbl; // warm
    const seen: number[] = [];
    s1.subscribe(() => {
      seen.push(s2.dbl as unknown as number);
    });
    seen.length = 0;
    s2.b = 5;
    expect(seen).toEqual([10]);
  });

  it("notifies when a standalone computed of another store is the only read", () => {
    const s1 = store({ n: 0 });
    const s2 = store({ b: 1 });
    const c = computed(() => s2.b * 3);
    expect(c()).toBe(3); // warm
    const seen: number[] = [];
    s1.subscribe(() => {
      seen.push(c());
    });
    seen.length = 0;
    s2.b = 4;
    expect(seen).toEqual([12]);
  });

  it("sees a fresh foreign computed when also reading the underlying dep", () => {
    const s1 = store({ n: 0 });
    const s2 = store({
      b: 1,
      dbl: computed(function (this: { b: number }) {
        return this.b * 2;
      }),
    });
    void s2.dbl;
    const seen: number[] = [];
    s1.subscribe(() => {
      void s2.b;
      seen.push(s2.dbl as unknown as number);
    });
    expect(seen).toEqual([2]);
    s2.b = 5;
    expect(seen).toEqual([2, 10]);
  });

  it("notifies cross-store subscriber of a standalone length computed after push", () => {
    const s = store({ items: [1, 2] as number[] });
    const s2 = store({ n: 0 });
    const c = computed(() => s.items.length * 10);
    expect(c()).toBe(20); // warm
    const seen: number[] = [];
    s2.subscribe(() => {
      seen.push(c());
    });
    seen.length = 0;
    s.items.push(3);
    // Array mutators may notify via root clone and nested length sync (#121);
    // assert freshness, not exact paint count.
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.at(-1)).toBe(30);
  });

  it("notifies same-store subscriber that only reads a peer computed key", () => {
    const s2 = store({
      b: 1,
      dbl: computed(function (this: { b: number }) {
        return this.b * 2;
      }),
    });
    const s1 = store({
      dbl: computed(() => (s2.b as number) * 2),
    });
    const seen: number[] = [];
    s1.subscribe(() => {
      seen.push(s1.dbl as unknown as number);
    });
    seen.length = 0;
    s2.b = 10;
    expect(seen).toEqual([20]);
  });

  it("notifies subscriber reading own key plus a foreign computed", () => {
    const s2 = store({
      b: 1,
      dbl: computed(function (this: { b: number }) {
        return this.b * 2;
      }),
    });
    const s1 = store({ a: 1 });
    const seen: number[] = [];
    s1.subscribe(() => {
      seen.push((s1.a as number) + (s2.dbl as unknown as number));
    });
    seen.length = 0;
    s2.b = 10;
    expect(seen).toEqual([21]);
  });

  it("restores prior deps when notify throws after a partial read", () => {
    const s = store({ a: 1, b: 1 });
    let calls = 0;
    let shouldThrow = false;
    s.subscribe(() => {
      calls++;
      void s.a;
      if (shouldThrow) throw new Error("boom");
      void s.b;
    });

    shouldThrow = true;
    calls = 0;
    expect(() => {
      s.a = 2;
    }).toThrow("boom");

    shouldThrow = false;
    calls = 0;
    s.b = 3;
    expect(calls).toBe(1);
  });

  it("notifies computed-only subscriber via setState and does not leak __pc", () => {
    const s = store({
      a: 1,
      unrelated: 0,
      dbl: computed(function (this: { a: number }) {
        return this.a * 2;
      }),
    });
    const seen: number[] = [];
    s.subscribe(() => {
      seen.push(s.dbl as unknown as number);
    });
    seen.length = 0;
    (s as any).setState({ a: 5 });
    expect(seen).toEqual([10]);
    const after = seen.length;
    s.unrelated = 1;
    expect(seen.length).toBe(after); // no leftover __pc fire
  });

  it("notifies via markComputedDirty and does not leak __pc to later writes", () => {
    const s = store({ a: 1, unrelated: 0 });
    const c = computed(() => s.a * 2);
    expect(c()).toBe(2);
    const seen: number[] = [];
    s.subscribe(() => {
      seen.push(c());
    });
    seen.length = 0;
    markComputedDirty(c);
    expect(seen).toEqual([2]);
    const n = seen.length;
    s.unrelated = 1;
    expect(seen.length).toBe(n); // no leftover pending computed notify
  });

  it("restores foreign-only deps when notify throws before any own-store read", () => {
    const s1 = store({ x: 0 });
    const s2 = store({ b: 1 });
    const seen: number[] = [];
    let shouldThrow = false;
    s1.subscribe(() => {
      if (shouldThrow) throw new Error("boom");
      seen.push(s2.b);
    });
    expect(seen).toEqual([1]);

    shouldThrow = true;
    expect(() => {
      s2.b = 2;
    }).toThrow("boom");

    shouldThrow = false;
    seen.length = 0;
    s2.b = 3;
    expect(seen).toEqual([3]); // foreign dep restored

    const n = seen.length;
    s1.x = 1;
    expect(seen.length).toBe(n); // must not have become a global on s1
  });

  it("clears STORE_SNAP when a notify subscriber throws", () => {
    const s = store({ a: 1, b: 1 });
    let shouldThrow = false;
    let lastA = 0;
    s.subscribe(() => {
      lastA = s.a;
      if (shouldThrow) throw new Error("boom");
      void s.b;
    });

    shouldThrow = true;
    expect(() => {
      s.a = 2;
    }).toThrow("boom");

    shouldThrow = false;
    s.a = 3;
    expect(lastA).toBe(3); // fresh snapshot, not stale a=2
  });

  it("notifies peer nested write inside another store's batch", () => {
    const s1 = store({ a: 1 });
    const s2 = store({ nested: { x: 1 } });
    const seen: number[] = [];
    s2.subscribe(() => {
      seen.push(s2.nested.x);
    });
    seen.length = 0;
    batch(s1, () => {
      s1.a = 2;
      s2.nested.x = 10;
    });
    expect(seen).toEqual([10]);
  });

  it("notifies peer top-level delete inside another store's batch", () => {
    const s1 = store({ a: 1 });
    const s3 = store({ x: 1 } as { x?: number });
    const seen: unknown[] = [];
    s3.subscribe(() => {
      seen.push(s3.x);
    });
    seen.length = 0;
    batch(s1, () => {
      s1.a = 2;
      delete s3.x;
    });
    expect(seen).toEqual([undefined]);
  });

  it("notifies peer array mutator inside another store's batch", () => {
    const s1 = store({ a: 1 });
    const s2 = store({ items: [1] });
    const seen: number[] = [];
    s2.subscribe(() => {
      seen.push(s2.items.length);
    });
    seen.length = 0;
    batch(s1, () => {
      s1.a = 2;
      s2.items.push(2);
    });
    expect(seen).toEqual([2]);
  });

  it("notifies peer nested delete inside another store's batch", () => {
    const s1 = store({ a: 1 });
    const s2 = store({ nested: { x: 1 } as { x?: number } });
    const seen: unknown[] = [];
    s2.subscribe(() => {
      seen.push(s2.nested.x);
    });
    seen.length = 0;
    batch(s1, () => {
      s1.a = 2;
      delete s2.nested.x;
    });
    expect(seen).toEqual([undefined]);
  });

  it("flushes pending computed on setState even when a subscriber throws", () => {
    const s = store({ a: 1, unrelated: 0 });
    const c = computed(() => s.a * 2);
    const seenC: number[] = [];
    let boom = false;
    s.subscribe(() => {
      void s.a;
      if (boom) throw new Error("sub1 fail");
    });
    s.subscribe(() => {
      seenC.push(c());
    });
    seenC.length = 0;
    boom = true;
    expect(() => {
      (s as any).setState({ a: 2 });
    }).toThrow("sub1 fail");
    boom = false;
    // Delivered in setState's finally (a=2 → c=4), not leaked to a later write.
    // (main can leave c stale at 2; we keep the computed fresh.)
    expect(seenC).toEqual([4]);
    const n = seenC.length;
    s.unrelated = 1;
    expect(seenC.length).toBe(n);
  });

  it("runs later computed subscriber when an earlier assign subscriber throws", () => {
    const s = store({ a: 1, unrelated: 0 });
    const c = computed(() => s.a * 2);
    const seenC: number[] = [];
    let boom = false;
    s.subscribe(() => {
      void s.a;
      if (boom) throw new Error("sub1");
    });
    s.subscribe(() => {
      seenC.push(c());
    });
    seenC.length = 0;
    boom = true;
    expect(() => {
      s.a = 2;
    }).toThrow("sub1");
    boom = false;
    expect(seenC).toEqual([4]);
    const n = seenC.length;
    s.unrelated = 1;
    expect(seenC.length).toBe(n);
  });

  it("re-runs a busy cross-store reader when a peer write cascades", () => {
    const a = store({ x: 0 });
    const b = store({ y: 0 });
    const seen: string[] = [];
    a.subscribe(() => {
      seen.push(`${a.x}/${b.y}`);
    });
    a.subscribe(() => {
      b.y = a.x * 10;
    });
    seen.length = 0;
    a.x = 1;
    expect(seen).toContain("1/10");
    expect(seen[0]).toBe("1/0");
  });

  it("lets a reader observe a value written by another subscriber", () => {
    for (const order of ["reader-first", "writer-first"] as const) {
      const s = store({ a: 0, b: 0 });
      const seen: number[] = [];
      const reader = () => {
        seen.push(s.b);
      };
      const writer = () => {
        if (s.a === 1) s.b = 8;
      };
      if (order === "reader-first") {
        s.subscribe(reader);
        s.subscribe(writer);
      } else {
        s.subscribe(writer);
        s.subscribe(reader);
      }
      seen.length = 0;
      s.a = 1;
      expect(s.b).toBe(8);
      expect(seen.at(-1)).toBe(8);
      seen.length = 0;
      s.b = 9;
      expect(seen.at(-1)).toBe(9);
    }
  });

  it("removes a self-unsubscribing subscriber from globals", () => {
    const s = store({ a: 1 });
    let unsub = () => {};
    let armed = false;
    unsub = s.subscribe(() => {
      // Initial subscribe assigns `unsub` only after the first run returns,
      // so self-unsub on the next notify (once armed).
      if (armed) unsub();
    });
    armed = true;
    s.a = 2; // unsubscribes during this notify
    const sc = (s as any)[STORE_CTX];
    expect(sc.globals.size).toBe(0);
    expect(sc.active.size).toBe(0);
    expect(sc.sd.size).toBe(0);
    expect(sc.cbs.size).toBe(0);

    let n = 0;
    s.subscribe(() => {
      n++;
    });
    n = 0;
    s.a = 3;
    expect(n).toBe(1);
  });

  it("notifies snapshot-style subscribers that also read computed on unrelated writes", () => {
    // Use the snapshot args so esbuild cannot DCE them (void-only is stripped).
    const forms: Array<[string, (s: any, c: () => number, n: { v: number }) => void]> = [
      [
        "(cur)",
        (s, c, n) =>
          s.subscribe((cur: unknown) => {
            n.v += cur ? 1 : 1;
            void c();
          }),
      ],
      [
        "(cur,prev)",
        (s, c, n) =>
          s.subscribe((cur: unknown, prev: unknown) => {
            n.v += cur || prev ? 1 : 1;
            void c();
          }),
      ],
      [
        "(...args)",
        (s, c, n) =>
          s.subscribe((...args: unknown[]) => {
            n.v += args.length >= 0 ? 1 : 0;
            void c();
          }),
      ],
      [
        "(cur=null)",
        (s, c, n) =>
          s.subscribe((cur: unknown = null) => {
            n.v += cur !== undefined ? 1 : 1;
            void c();
          }),
      ],
    ];
    for (const [label, setup] of forms) {
      const s = store({ p: 1, q: 0 });
      const c = computed(() => s.p * 2);
      const n = { v: 0 };
      setup(s, c, n);
      n.v = 0;
      s.q = 1;
      expect(n.v, label).toBe(1);
    }

    // Body `arguments` is not snapshot intent — computed-only stays fine-grained.
    {
      const s = store({ p: 1, q: 0 });
      const c = computed(() => s.p * 2);
      let n = 0;
      s.subscribe(function (this: void) {
        n += arguments.length >= 0 ? 1 : 0;
        void c();
      });
      n = 0;
      s.q = 1;
      expect(n).toBe(0);
    }

    // Classic function bodies with `=` or `...` are not snapshot intent.
    {
      const s = store({ p: 1, q: 0 });
      const c = computed(() => s.p * 2);
      let n = 0;
      s.subscribe(function () {
        const f = function (x = 1) {
          return x;
        };
        void f;
        n++;
        void c();
      });
      n = 0;
      s.q = 1;
      expect(n).toBe(0);
    }
    {
      const s = store({ p: 1, q: 0 });
      const c = computed(() => s.p * 2);
      let n = 0;
      s.subscribe(function () {
        const xs = [1];
        const f = function (...ys: number[]) {
          return ys;
        };
        void f(...xs);
        n++;
        void c();
      });
      n = 0;
      s.q = 1;
      expect(n).toBe(0);
    }
    {
      const s = store({ p: 1, q: 0 });
      const c = computed(() => s.p * 2);
      let n = 0;
      s.subscribe(() => {
        const f = function (x = 1) {
          return x;
        };
        void f;
        n++;
        void c();
      });
      n = 0;
      s.q = 1;
      expect(n).toBe(0);
    }

    // Destructured parameters, including defaults, are snapshot intent.
    {
      const forms: Array<[string, (s: any, c: () => number, n: { v: number }) => void]> = [
        [
          "function ({ p = 0 } = {})",
          (s, c, n) =>
            s.subscribe(function ({ p = 0 }: { p?: number } = {}) {
              n.v++;
              void c();
              void p;
            }),
        ],
        [
          "({ p = 0 } = {}) =>",
          (s, c, n) =>
            s.subscribe(({ p = 0 }: { p?: number } = {}) => {
              n.v++;
              void c();
              void p;
            }),
        ],
        [
          "function ({ p } = {})",
          (s, c, n) =>
            s.subscribe(function ({ p }: { p?: number } = {}) {
              n.v++;
              void c();
              void p;
            }),
        ],
        [
          "({ p } = {}) =>",
          (s, c, n) =>
            s.subscribe(({ p }: { p?: number } = {}) => {
              n.v++;
              void c();
              void p;
            }),
        ],
        [
          "function ({ p })",
          (s, c, n) =>
            s.subscribe(function ({ p }: { p?: number }) {
              n.v++;
              void c();
              void p;
            }),
        ],
        [
          "(...[st]) =>",
          (s, c, n) =>
            s.subscribe((...[st]: unknown[]) => {
              n.v++;
              void c();
              void st;
            }),
        ],
        [
          "async function ({ p = 0 } = {})",
          (s, c, n) =>
            s.subscribe(async function ({ p = 0 }: { p?: number } = {}) {
              n.v++;
              void c();
              void p;
            }),
        ],
      ];
      for (const [label, setup] of forms) {
        const s = store({ p: 1, q: 0, nested: { a: 1 } });
        const c = computed(() => s.p * 2);
        const n = { v: 0 };
        setup(s, c, n);
        n.v = 0;
        s.q = 2;
        expect(n.v, label + " q").toBe(1);
        s.nested.a = 5;
        expect(n.v, label + " nested").toBe(2);
        s.p = 3;
        expect(n.v, label + " p").toBe(3);
      }
    }

    // Method shorthand bodies with `=` or `...` are not snapshot intent.
    {
      const s = store({ p: 1, q: 0 });
      const c = computed(() => s.p * 2);
      let n = 0;
      const reader = {
        m() {
          const f = function (x = 1) {
            return x;
          };
          void f;
          n++;
          void c();
        },
      };
      s.subscribe(reader.m);
      n = 0;
      s.q = 1;
      expect(n).toBe(0);
    }
    {
      const s = store({ p: 1, q: 0 });
      const c = computed(() => s.p * 2);
      let n = 0;
      const reader = {
        m() {
          const xs = [1];
          const f = function (...ys: number[]) {
            return ys;
          };
          void f(...xs);
          n++;
          void c();
        },
      };
      s.subscribe(reader.m);
      n = 0;
      s.q = 1;
      expect(n).toBe(0);
    }

    // Named, rest, and default parameters stay snapshot intent for classic functions.
    {
      const s = store({ p: 1, q: 0 });
      const c = computed(() => s.p * 2);
      let n = 0;
      s.subscribe(function (state: { p: number; q: number }) {
        n++;
        void c();
        void state;
      });
      n = 0;
      s.q = 1;
      expect(n).toBe(1);
    }
    {
      const s = store({ p: 1, q: 0 });
      const c = computed(() => s.p * 2);
      let n = 0;
      s.subscribe(function (state: { p: number; q: number } = { p: 1, q: 0 }) {
        n++;
        void c();
        void state;
      });
      n = 0;
      s.q = 1;
      expect(n).toBe(1);
    }

    // Bare computed-only stays on __pc — unrelated must not re-fire.
    const s = store({ p: 1, q: 0 });
    const c = computed(() => s.p * 2);
    let n = 0;
    s.subscribe(() => {
      n++;
      void c();
    });
    n = 0;
    s.q = 1;
    expect(n).toBe(0);
  });

  it("notifies no-arg getState()+computed subscribers on unrelated writes", () => {
    const s = store({ a: 1, q: 0 }) as {
      a: number;
      q: number;
      getState: () => { a: number; q: number };
      subscribe: (fn: () => void) => () => void;
    };
    const c = computed(() => s.a + 1);
    const seen: Array<[string, number]> = [];
    s.subscribe(() => {
      seen.push([JSON.stringify(s.getState()), c()]);
    });
    seen.length = 0;
    s.q = 1;
    expect(seen).toEqual([[JSON.stringify({ a: 1, q: 1 }), 2]]);
  });

  it("notifies no-arg getState()+store-computed subscribers on unrelated writes", () => {
    const s = store({ a: 1, q: 0 }) as {
      a: number;
      q: number;
      c?: number;
      getState: () => { a: number; q: number; c?: number };
      subscribe: (fn: () => void) => () => void;
    };
    s.c = computed(() => s.a * 2);
    let n = 0;
    s.subscribe(() => {
      n++;
      const st = s.getState();
      void st.a;
      void s.c; // live computed via proxy registers ._c fx
    });
    n = 0;
    s.q = 1;
    expect(n).toBe(1);
  });

  it("updates in-check computed after delete and assignment re-add", () => {
    const s = store({ a: 1 } as { a?: number }) as {
      a?: number;
      c?: number;
    };
    s.c = computed(() => ("a" in s ? s.a! : -1));
    expect(s.c).toBe(1);
    delete s.a;
    expect(s.c).toBe(-1);
    expect("a" in s).toBe(false);
    s.a = 3;
    expect(s.c).toBe(3);
    s.a = 5;
    expect(s.c).toBe(5);
  });

  it("updates in-check computed after delete and revive with undefined", () => {
    const s = store({ a: 1 } as { a?: number });
    const c = computed(() => ("a" in s ? s.a : -1));
    expect(c()).toBe(1);
    delete s.a;
    expect(c()).toBe(-1);
    s.a = undefined;
    expect("a" in s).toBe(true);
    expect(c()).toBeUndefined();
  });

  it("updates in-check computed after delete and setState undefined", () => {
    const s = store({ a: 1 } as { a?: number });
    const c = computed(() => ("a" in s ? s.a : -1));
    expect(c()).toBe(1);
    delete s.a;
    expect(c()).toBe(-1);
    (s as any).setState({ a: undefined });
    expect("a" in s).toBe(true);
    expect(c()).toBeUndefined();
  });

  it("re-notifies after a subscriber clamps a write", () => {
    const s = store({ x: 0 });
    const seen: number[] = [];
    s.subscribe(() => {
      seen.push(s.x);
      if (s.x > 10) s.x = 10;
    });
    seen.length = 0;
    s.x = 20;
    expect(seen).toEqual([20, 10]);
    expect(s.x).toBe(10);
  });

  it("re-notifies after a subscriber clamps with setState", () => {
    const s = store({ x: 0 });
    const seen: number[] = [];
    s.subscribe(() => {
      seen.push(s.x);
      if (s.x > 10) (s as any).setState({ x: 10 });
    });
    seen.length = 0;
    s.x = 20;
    expect(seen).toEqual([20, 10]);
    expect(s.x).toBe(10);
  });

  it("re-notifies after a subscriber clamps inside batch", () => {
    const s = store({ x: 0 });
    const seen: number[] = [];
    s.subscribe(() => {
      seen.push(s.x);
      if (s.x > 10) s.x = 10;
    });
    seen.length = 0;
    batch(s, () => {
      s.x = 20;
    });
    expect(seen).toEqual([20, 10]);
    expect(s.x).toBe(10);
  });

  it("re-notifies after a subscriber increments its own key", () => {
    const s = store({ x: 0 });
    const seen: number[] = [];
    s.subscribe(() => {
      seen.push(s.x);
      if (s.x > 0 && s.x < 3) s.x = s.x + 1;
    });
    seen.length = 0;
    s.x = 1;
    expect(seen).toEqual([1, 2]);
    expect(s.x).toBe(3);
  });

  it("appends from a subscriber twice after a write", () => {
    const s = store({ x: 0, items: [1] as number[] });
    let runs = 0;
    s.subscribe(() => {
      runs++;
      void s.x;
      s.items.push(2);
    });
    runs = 0;
    const before = s.items.length;
    s.x = 1;
    expect(runs).toBe(2);
    expect(s.items.length).toBe(before + 2);
  });

  it("increments a counter from a subscriber twice after a write", () => {
    const s = store({ x: 0, count: 0 });
    s.subscribe(() => {
      void s.x;
      s.count = s.count + 1;
    });
    const before = s.count;
    s.x = 1;
    expect(s.count - before).toBe(2);
  });

  it("re-runs a cross-store push subscriber twice after a write", () => {
    const a = store({ x: 0 });
    const b = store({ items: [1] as number[] });
    let runs = 0;
    a.subscribe(() => {
      runs++;
      void a.x;
      b.items.push(2);
    });
    runs = 0;
    const before = b.items.length;
    a.x = 1;
    expect(runs).toBe(2);
    expect(b.items.length).toBe(before + 2);
  });

  it("notifies skipInitialCall subscribers on later writes", () => {
    const s = store({ n: 1 });
    let calls = 0;
    s.subscribe(() => {
      calls++;
    }, { skipInitialCall: true });
    expect(calls).toBe(0);
    s.n = 2;
    expect(calls).toBe(1);
  });

  it("updates in-check computed after delete and setState restore", () => {
    const s = store({ a: 1, q: 0 } as { a?: number; q: number });
    const c = computed(() => ("a" in s ? s.a! : -1));
    expect(c()).toBe(1);
    delete s.a;
    expect(c()).toBe(-1);
    expect("a" in s).toBe(false);
    (s as any).setState({ a: 3 });
    expect("a" in s).toBe(true);
    expect(c()).toBe(3);
  });

  it("updates in-check computed after delete and history.back()", () => {
    const s = store({ a: 1, q: 0 } as { a?: number; q: number });
    const h = history(s);
    const c = computed(() => ("a" in s ? s.a! : -1));
    expect(c()).toBe(1);
    s.a = 2;
    expect(c()).toBe(2);
    delete s.a;
    expect(c()).toBe(-1);
    expect("a" in s).toBe(false);
    h.back();
    expect(s.a).toBe(2);
    expect("a" in s).toBe(true);
    expect(c()).toBe(2);
  });

  it("notifies computed-only readers on delete, re-add, and update", () => {
    const s = store({ a: 1 } as { a?: number });
    const c = computed(() => (s.a ?? 0) * 2);
    const seen: number[] = [];
    s.subscribe(() => {
      seen.push(c());
    });
    seen.length = 0;
    delete s.a;
    expect(seen).toEqual([0]);
    expect(c()).toBe(0);
    expect("a" in s).toBe(false);

    seen.length = 0;
    s.a = 4;
    expect(seen).toEqual([8]);
    expect(c()).toBe(8);

    seen.length = 0;
    s.a = 5;
    expect(seen).toEqual([10]);
    expect(c()).toBe(10);
  });

  it("notifies cross-store subscriber listing an object's keys on nested delete", () => {
    const s1 = store({ a: { b: 1 } as { b?: number } });
    const s2 = store({ z: 0 });
    let n = 0;
    s2.subscribe(() => {
      n++;
      Object.keys(s1.a);
    });
    n = 0;
    delete s1.a.b;
    expect(n).toBe(1);
  });

  it("does not notify a cross-store subscriber that only holds the object (#290)", () => {
    const s1 = store({ a: { b: 1 } as { b?: number; c?: number } });
    const s2 = store({ z: 0 });
    let n = 0;
    s2.subscribe(() => {
      n++;
      void s1.a;
    });
    n = 0;
    s1.a.b = 2;
    s1.a.c = 3;
    delete s1.a.b;
    expect(n).toBe(0);
  });

});

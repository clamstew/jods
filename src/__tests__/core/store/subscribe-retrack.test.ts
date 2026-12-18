/**
 * Regression tests for dynamic dependency re-tracking (#95 / #105).
 */
import { describe, it, expect } from "vitest";
import { store } from "../../../core/store";
import { getCurrentSubscriber } from "../../../core/store/signal";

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

});

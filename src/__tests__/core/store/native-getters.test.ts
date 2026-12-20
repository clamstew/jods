import { describe, it, expect } from "vitest";
import { store } from "../../../core/store";
import { computed } from "../../../computed";
import { json } from "../../../json";
import { diff } from "../../../diff";
import { onUpdate } from "../../../life-cycle/on-update";
import { batch } from "../../../batch";

describe("native JS getters / setters in store({ ... })", () => {
  it("keeps getters fresh after dependency writes (no stale flatten)", () => {
    const user = store({
      first: "Clay",
      last: "Stewart",
      get fullName() {
        return `${this.first} ${this.last}`;
      },
    });

    expect(user.fullName).toBe("Clay Stewart");
    user.first = "Burt";
    expect(user.fullName).toBe("Burt Stewart");
    user.last = "Macklin";
    expect(user.fullName).toBe("Burt Macklin");
  });

  it("preserves accessor descriptors (does not flatten on create)", () => {
    const user = store({
      first: "Clay",
      last: "Stewart",
      get fullName() {
        return `${this.first} ${this.last}`;
      },
    });

    const desc = Object.getOwnPropertyDescriptor(user, "fullName");
    expect(desc).toBeDefined();
    expect(typeof desc!.get).toBe("function");
    expect(desc!.set).toBeUndefined();
    expect(desc!.enumerable).toBe(true);
    expect(desc!.value).toBeUndefined();
    expect(desc!.get!()).toBe("Clay Stewart");
  });

  it("supports chained getters on the same store", () => {
    const s = store({
      first: "Clay",
      last: "Stewart",
      get fullName() {
        return `${this.first} ${this.last}`;
      },
      get greeting() {
        return `Hello, ${this.fullName}`;
      },
    });

    expect(s.greeting).toBe("Hello, Clay Stewart");
    s.first = "Burt";
    expect(s.greeting).toBe("Hello, Burt Stewart");
  });

  it("tracks fine-grained deps for effect-style subscribe via getter reads", () => {
    const user = store({
      first: "Clay",
      last: "Stewart",
      age: 40,
      get fullName() {
        return `${this.first} ${this.last}`;
      },
    });

    const seen: string[] = [];
    user.subscribe(() => {
      seen.push(user.fullName);
    });

    expect(seen).toEqual(["Clay Stewart"]);
    user.first = "Burt";
    expect(seen).toEqual(["Clay Stewart", "Burt Stewart"]);
    user.age = 41; // unrelated — should not re-run
    expect(seen).toEqual(["Clay Stewart", "Burt Stewart"]);
    user.last = "Macklin";
    expect(seen).toEqual(["Clay Stewart", "Burt Stewart", "Burt Macklin"]);
  });

  it("delivers evaluated getter values to snapshot-style subscribe", () => {
    const user = store({
      first: "Clay",
      last: "Stewart",
      get fullName() {
        return `${this.first} ${this.last}`;
      },
    });

    const snaps: Array<{ cur: unknown; prev: unknown }> = [];
    user.subscribe((cur, prev) => {
      snaps.push({ cur: cur.fullName, prev: prev?.fullName });
    });

    expect(snaps[0].cur).toBe("Clay Stewart");
    expect(snaps[0].cur).not.toBeUndefined();

    user.first = "Burt";
    expect(snaps[1]).toEqual({
      cur: "Burt Stewart",
      prev: "Clay Stewart",
    });
  });

  it("delivers evaluated getter values to onUpdate", () => {
    const user = store({
      first: "Clay",
      last: "Stewart",
      get fullName() {
        return `${this.first} ${this.last}`;
      },
    });

    const seen: Array<{ cur: unknown; prev: unknown }> = [];
    onUpdate(user, (cur, prev) => {
      seen.push({ cur: cur.fullName, prev: prev?.fullName });
    });

    expect(seen[0].cur).toBe("Clay Stewart");
    expect(typeof seen[0].cur).toBe("string");

    user.first = "Burt";
    expect(seen[1]).toEqual({
      cur: "Burt Stewart",
      prev: "Clay Stewart",
    });
  });

  it("includes getters in json(), getState(), Object.keys, and `in`", () => {
    const user = store({
      first: "Clay",
      last: "Stewart",
      get fullName() {
        return `${this.first} ${this.last}`;
      },
    });

    expect(json(user)).toEqual({
      first: "Clay",
      last: "Stewart",
      fullName: "Clay Stewart",
    });
    expect(user.getState().fullName).toBe("Clay Stewart");
    expect(Object.keys(user).sort()).toEqual(
      ["first", "fullName", "last"].sort()
    );
    expect("fullName" in user).toBe(true);
    expect("missing" in user).toBe(false);

    user.first = "Burt";
    expect(json(user).fullName).toBe("Burt Stewart");
    expect(user.getState().fullName).toBe("Burt Stewart");
  });

  it("diff() sees getter value changes after dependency writes", () => {
    const a = store({
      first: "Clay",
      last: "Stewart",
      get fullName() {
        return `${this.first} ${this.last}`;
      },
    });
    const before = json(a);
    a.first = "Burt";
    const after = json(a);

    expect(diff(before, after)).toEqual({
      first: { __old: "Clay", __new: "Burt" },
      fullName: { __old: "Clay Stewart", __new: "Burt Stewart" },
    });
  });

  it("setState skips read-only getter keys", () => {
    const user = store({
      first: "Clay",
      last: "Stewart",
      get fullName() {
        return `${this.first} ${this.last}`;
      },
    });

    const result = user.setState({
      first: "Burt",
      fullName: "Nope",
    } as any);

    expect(result!.changedKeys.has("first")).toBe(true);
    expect(result!.changedKeys.has("fullName")).toBe(false);
    expect(user.fullName).toBe("Burt Stewart");
  });

  it("rejects writes to getter-only keys", () => {
    const user = store({
      first: "Clay",
      last: "Stewart",
      get fullName() {
        return `${this.first} ${this.last}`;
      },
    });

    expect(() => {
      (user as any).fullName = "Nope";
    }).toThrow(TypeError);
    expect(user.fullName).toBe("Clay Stewart");
  });

  it("supports optional paired setters", () => {
    const user = store({
      first: "Clay",
      last: "Stewart",
      get fullName() {
        return `${this.first} ${this.last}`;
      },
      set fullName(v: string) {
        const parts = String(v).split(" ");
        this.first = parts[0] || "";
        this.last = parts.slice(1).join(" ") || "";
      },
    });

    expect(user.fullName).toBe("Clay Stewart");
    user.fullName = "Burt Macklin";
    expect(user.first).toBe("Burt");
    expect(user.last).toBe("Macklin");
    expect(user.fullName).toBe("Burt Macklin");

    const desc = Object.getOwnPropertyDescriptor(user, "fullName");
    expect(typeof desc!.get).toBe("function");
    expect(typeof desc!.set).toBe("function");
  });

  it("deletes getter keys cleanly", () => {
    const user = store({
      first: "Clay",
      last: "Stewart",
      get fullName() {
        return `${this.first} ${this.last}`;
      },
    });

    expect("fullName" in user).toBe(true);
    expect(delete (user as any).fullName).toBe(true);
    expect("fullName" in user).toBe(false);
    expect(user.fullName).toBeUndefined();
    expect(Object.keys(user).sort()).toEqual(["first", "last"].sort());
  });

  it("coexists with computed() on the same store", () => {
    const user = store({
      first: "Clay",
      last: "Stewart",
      get fullName() {
        return `${this.first} ${this.last}`;
      },
      initials: computed(function (this: { first: string; last: string }) {
        return `${this.first[0]}${this.last[0]}`;
      }),
    });

    expect(user.fullName).toBe("Clay Stewart");
    expect(user.initials).toBe("CS");

    user.first = "Burt";
    user.last = "Macklin";
    expect(user.fullName).toBe("Burt Macklin");
    expect(user.initials).toBe("BM");

    expect(json(user)).toMatchObject({
      fullName: "Burt Macklin",
      initials: "BM",
    });

    // getState stays raw for computed(), evaluated for native getters
    expect(user.getState().fullName).toBe("Burt Macklin");
    expect(typeof user.getState().initials).toBe("function");
  });

  it("tracks cross-store reads inside native getters for subscribe", () => {
    const settings = store({ taxRate: 10 });
    const cart = store({
      subtotal: 200,
      get total() {
        return Math.round(this.subtotal * (1 + settings.taxRate / 100));
      },
    });

    const seen: number[] = [];
    cart.subscribe(() => {
      seen.push(cart.total);
    });

    expect(seen).toEqual([220]);
    settings.taxRate = 20;
    expect(seen).toEqual([220, 240]);
    cart.subtotal = 100;
    expect(seen).toEqual([220, 240, 120]);
  });

  it("works inside jods/batch (getter stays live after flush)", () => {
    const s = store({
      a: 1,
      b: 2,
      get sum() {
        return this.a + this.b;
      },
    });

    const seen: number[] = [];
    s.subscribe(() => {
      seen.push(s.sum);
    });
    seen.length = 0;

    batch(s, () => {
      s.a = 10;
      s.b = 20;
      expect(s.sum).toBe(30);
    });

    expect(s.sum).toBe(30);
    expect(seen).toEqual([30]);
  });

  it("can rebind a native getter key to computed()", () => {
    const s = store({
      n: 2,
      get doubled() {
        return this.n * 2;
      },
    });

    expect(s.doubled).toBe(4);
    (s as any).doubled = computed(function (this: { n: number }) {
      return this.n * 3;
    });
    expect(s.doubled).toBe(6);
    s.n = 5;
    expect(s.doubled).toBe(15);
  });
});

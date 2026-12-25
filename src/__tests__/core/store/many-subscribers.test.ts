import { describe, expect, it } from "vitest";
import { batch, beginBatch, commitBatch } from "../../../batch";
import { computed, store } from "../../../index";

const context = (s: any) => s[Symbol.for("jods.sc")];

/** Subscribers "a", "b", ... that note each call. `during` runs inside a call. */
function setup(names: string, during: Record<string, () => void> = {}) {
  const s: any = store({ x: 0, y: 0 } as any);
  const calls: string[] = [];
  const stop: Record<string, () => void> = {};
  const add = (name: string, read: () => void = () => {}) => {
    stop[name] = s.subscribe(() => {
      calls.push(name);
      read();
      const work = during[name];
      delete during[name];
      work?.();
    });
  };
  for (const name of names) add(name);
  return { s, add, stop, take: () => calls.splice(0).join("") };
}

describe("many subscribers on one store", () => {
  it("keeps the list of keys when a call reads the same ones", () => {
    const s: any = store({ x: 0, y: 0 });
    const read = () => void (s.x + s.y + s.x);
    s.subscribe(read);
    s.x = 1;
    const keys = context(s).sd.get(read);
    s.y = 1;
    s.x = 2;
    expect(context(s).sd.get(read)).toBe(keys);
    expect([...keys]).toEqual(["x", "y"]);
  });

  it("follows other keys as soon as it reads them", () => {
    const s: any = store({ on: true, x: 0, y: 0, z: 0 });
    let calls = 0;
    s.subscribe(() => {
      calls++;
      if (s.on) void (s.x + s.y);
      else void (s.y + s.z);
    });
    const told = (write: () => void) => {
      calls = 0;
      write();
      return calls;
    };
    expect(told(() => (s.x = 1))).toBe(1);
    expect(told(() => (s.z = 1))).toBe(0);
    expect(told(() => (s.on = false))).toBe(1);
    expect(told(() => (s.x = 2))).toBe(0);
    expect(told(() => (s.y = 2))).toBe(1);
    expect(told(() => (s.z = 2))).toBe(1);
    expect(told(() => (s.on = true))).toBe(1);
    expect(told(() => (s.z = 3))).toBe(0);
    expect(told(() => (s.x = 3))).toBe(1);
  });

  it("follows fewer keys when it reads fewer", () => {
    const s: any = store({ x: 0, y: 0 });
    let calls = 0;
    s.subscribe(() => {
      calls++;
      if (s.x < 1) void s.y;
    });
    s.x = 1;
    calls = 0;
    s.y = 1;
    expect(calls).toBe(0);
  });

  it("a write to a key that it has not read yet in this call does not call it again", () => {
    const s: any = store({ x: 0, y: 0 });
    let calls = 0;
    s.subscribe(() => {
      calls++;
      void s.x;
      s.y = s.x * 2; // read in the last call, and below, but not yet in this one
      void s.y;
    });
    calls = 0;
    s.x = 1;
    expect(calls).toBe(1);
    expect(s.y).toBe(2);
  });

  it("a write to a key that it has read calls it again", () => {
    const s: any = store({ x: 0 });
    let calls = 0;
    s.subscribe(() => {
      calls++;
      if (s.x === 1) s.x = 2;
    });
    calls = 0;
    s.x = 1;
    expect(calls).toBe(2);
  });

  it("calls them in the same order each time", () => {
    const { s, take } = setup("abcd");
    take();
    for (let i = 1; i < 4; i++) {
      s.x = i;
      expect(take()).toBe("abcd");
    }
  });

  it("a write inside a call: those who wait go first, as before", () => {
    const during: Record<string, () => void> = {};
    const { s, take } = setup("abcd", during);
    take();
    s.x = 1;
    take();
    during.b = () => (s.y = 1);
    s.x = 2;
    expect(take()).toBe("ab" + "cda");
    s.x = 3;
    expect(take()).toBe("cdab");
  });

  it("a batch inside a call keeps that order too", () => {
    const during: Record<string, () => void> = {};
    const { s, take } = setup("abcd", during);
    take();
    during.b = () => batch(s, () => (s.y = 1));
    s.x = 1;
    take();
    during.b = () => batch(s, () => (s.y = 2));
    s.x = 2;
    const order = take();
    s.x = 3;
    expect([order, take()]).toEqual(["cdab" + "cda", "cdab"]);
  });

  it("one that is removed inside a call is not called, one that is added is", () => {
    const during: Record<string, () => void> = {};
    const { s, add, stop, take } = setup("abcd", during);
    take();
    s.x = 1;
    take();
    during.b = () => {
      stop.a();
      stop.c();
      add("e");
    };
    s.x = 2;
    expect(take()).toBe("ab" + "e" + "de"); // "e": its first call, then for this change
    s.x = 3;
    expect(take()).toBe("bde");
  });

  it("one that throws keeps its place and its keys", () => {
    const s: any = store({ x: 0, y: 0 });
    let calls = "";
    s.subscribe(() => {
      calls += "a";
      void s.y;
      if (s.x === 1) throw new Error("no");
    });
    s.subscribe(() => void (calls += "b"));
    calls = "";
    void s.x;
    expect(() => (s.x = 1)).toThrow("no");
    expect(calls).toBe("ab");
    calls = "";
    expect(() => (s.y = 1)).toThrow("no");
    s.x = 2;
    s.y = 2;
    expect(calls).toBe("abab" + "ab");
  });

  it("the same function twice is called once, also after one of them ends", () => {
    const s: any = store({ x: 0 });
    const other: any = store({ z: 0 });
    let calls = 0;
    const f = () => void (calls++, s.x, other.z);
    const stop = s.subscribe(f);
    s.subscribe(f);
    calls = 0;
    s.x = 1;
    expect(calls).toBe(1);
    stop();
    s.x = 2;
    other.z = 1;
    expect(calls).toBe(1);
  });

  it("a function subscribed again while it runs follows what the inner call read", () => {
    const s: any = store({ x: 0 });
    let calls = 0;
    const f = () => {
      if (++calls === 1) s.subscribe(f);
      else void s.x;
    };
    s.subscribe(f);
    expect(calls).toBe(2);
    expect([...context(s).sd.get(f)]).toEqual(["x"]);
  });

  it("one that is called for a change inside a change is not called again for the outer one", () => {
    const s: any = store({ x: 0, y: 0 });
    const calls: string[] = [];
    let stop = () => {};
    let again = false;
    const b = () => void calls.push("b" + s.x + s.y);
    s.subscribe(() => {
      calls.push("a" + s.x + s.y);
      if (s.x === 1 && s.y === 0) s.y = 1;
      if (again) {
        again = false;
        stop();
        stop = s.subscribe(b);
      }
    });
    stop = s.subscribe(b);
    calls.length = 0;
    s.x = 1;
    expect(calls.splice(0)).toEqual(["a10", "b11", "a11"]);
    again = true;
    s.x = 2;
    expect(calls).toEqual(["a21", "b21", "b21"]);
  });

  it("keeps the order with a computed key that calls getState()", () => {
    const s: any = store({ x: 0, y: 0, all: computed(() => s.getState().x) });
    const calls: string[] = [];
    let write = false;
    s.subscribe(() => void calls.push("a"));
    s.subscribe(() => {
      calls.push("b");
      if (write) {
        write = false;
        s.y = 1;
      }
    });
    s.subscribe(() => void calls.push("c"));
    s.x = 1;
    calls.length = 0;
    write = true;
    s.x = 2;
    expect(calls.join("")).toBe("abca");
  });

  it("one that ended itself, read another store and is subscribed again hears each change", () => {
    const s: any = store({ x: 0 });
    const other: any = store({ z: 0 });
    let calls = 0;
    let end = false;
    let stop = () => {};
    const f = () => {
      calls++;
      if (end) {
        end = false;
        stop();
      }
      void (s.x + other.z);
    };
    stop = s.subscribe(f);
    s.x = 1;
    end = true;
    s.x = 2;
    stop = s.subscribe(f, { skipInitialCall: true });
    other.z = 1;
    calls = 0;
    s.x = 3;
    expect(calls).toBe(1);
  });

  it("a batch leaves the inner object of a store as it was", () => {
    const s: any = store({ x: 0 });
    let calls = 0;
    s.subscribe(() => void (calls++, s.x));
    batch(s, () => (s.x = 1));
    beginBatch(s);
    s.x = 2;
    commitBatch();
    // `delete` would make each later use of this object slower in V8.
    expect("bq" in context(s)).toBe(true);
    expect(context(s).bq).toBeFalsy();
    calls = 0;
    s.x = 3;
    expect(calls).toBe(1);
  });

  it("one that ended itself and then threw is not called or changed", () => {
    const s: any = store({ x: 0 });
    let calls = 0;
    const f = Object.freeze(() => {
      if (++calls === 1) return;
      stop();
      throw new Error("no");
    });
    const stop = s.subscribe(f);
    let others = 0;
    s.subscribe(() => void others++);
    expect(() => (s.x = 1)).toThrow("no");
    calls = others = 0;
    s.x = 2;
    expect([calls, others]).toEqual([0, 1]);
  });
});

import { describe, expect, it } from "vitest";
import { computed, json, store, flush, onUpdate } from "../../..";
import { JodsElement } from "../../../element";
import { html } from "../../../html";

it("a subscriber that read nothing for a while still hears of what was replaced meanwhile", () => {
  const s = store({ b: { n: 1 } as any, other: 0 }), seen: string[] = [];
  let paused = false, runs = 0;
  onUpdate(s, () => {
    runs++;
    flush();
    if (!paused) seen.push(JSON.stringify(json(s).b));
  });
  flush();
  paused = true;
  flush();
  s.b = { n: 2 };
  flush();
  s.b.more = 1;
  flush();
  paused = false;
  flush();
  s.b.n = 3;
  flush();
  expect(seen).toEqual(['{"n":1}', '{"n":3,"more":1}']);
  expect(runs).toBe(4);
});

// It saw the key before there was an object, so it never looked into the object. It still has to hear of it.
describe("a reader hears of an object that it did not look at", () => {
  const make = (): any => store({ e: 0, deep: { e: 0 }, i: 0, rows: [{ v: 1 }, { v: 2 }], none: [] });
  const paused = (write: (s: any) => void, read: (s: any) => void, edit: (s: any) => void, from?: any, fail?: boolean) => {
    const s = make();
    let pause = false, runs = 0;
    onUpdate(from || s, () => {
      if (pause && fail) throw new Error("not now");
      if (pause) return;
      read(s);
      runs++;
    });
    pause = true;
    try {
      write(s);
      flush();
    } catch {
      // it throws in the write
    }
    pause = false;
    runs = 0;
    edit(s);
    flush();
    return runs;
  };

  it.each<[string, (s: any) => void, (s: any) => void, (s: any) => void]>([
    ["that a key got, with json()", (s) => (s.e = { v: 1 }), json, (s) => (s.e.v = 2)],
    ["of a new key, with json()", (s) => (s.z = { v: 1 }), json, (s) => (s.z.v = 2)],
    ["that a key got", (s) => (s.e = { v: 1 }), (s) => void s.e, (s) => (s.e.v = 2)],
    ["that a nested key got", (s) => (s.deep.e = { v: 1 }), (s) => void s.deep.e, (s) => (s.deep.e.v = 2)],
    ["in a list", (s) => (s.rows[1] = { v: 1 }), (s) => s.rows.map((r: any) => r.v), (s) => (s.rows[1].v = 2)],
    ["in a list that was empty", (s) => s.none.push({ v: 1 }), (s) => s.none.map((r: any) => r.v), (s) => (s.none[0].v = 2)],
    ["at the end of a list that was empty", (s) => s.none.push({ v: 1 }), (s) => void s.none.at(-1)?.v, (s) => (s.none[0].v = 2)],
  ])("%s, when it paused, threw, or belongs to another store", (_, write, read, edit) => {
    expect(paused(write, read, edit)).toBe(1);
    expect(paused(write, read, edit, undefined, true)).toBe(1);
    // A subscriber of another store hears nothing of one that it takes as a whole, as in 4.x
    expect(paused(write, read, edit, store({ x: 0 }))).toBe(read === json ? 0 : 1);
  });

  it("at most one run too many for another key: then it knows again what it reads", () => {
    const write = (s: any) => (s.e = { v: 1 }), read = (s: any) => void s.e;
    expect(paused(write, read, (s) => (s.deep.e = 1))).toBe(1);
    expect(paused(write, read, (s) => (s.deep.e = 1, s.deep.e = 2, s.i++))).toBe(1);
  });

  it("that a computed value gives", () => {
    const s = make(), row = computed(() => s.rows[s.i]) as any, other = store({ x: 0 });
    let pause = false, seen;
    onUpdate(other, () => {
      if (!pause) seen = row().v;
    });
    pause = true;
    s.i = 1;
    pause = false;
    s.rows[1].v = 3;
    flush();
    expect(seen).toBe(3);
  });

  it("that it made itself in its first run", () => {
    const s = make();
    let runs = 0;
    onUpdate(s, () => {
      runs++;
      if (!s.e) s.e = { v: 1 };
    });
    s.e.v = 2;
    flush();
    expect(runs).toBe(1); // it read s.e, not s.e.v, and the first run is not asked again
    s.deep.e = 1;
    flush();
    expect(runs).toBe(1);
  });

  it("when a computed value threw meanwhile", () => {
    const s = make();
    let fail = false, seen;
    const value = computed(() => {
      if (fail) throw new Error("not now");
      return s.e?.v;
    });
    onUpdate(s, () => {
      try {
        seen = value();
      } catch {
        seen = "error";
      }
    });
    fail = true;
    s.e = { v: 1 };
    flush();
    expect(seen).toBe("error");
    fail = false;
    s.e.v = 2;
    flush();
    expect(seen).toBe(2);
  });

  it("in an element without `store` that draws nothing for a while", async () => {
    const s = make();
    let pause = false;
    class Paused extends JodsElement {
      render() {
        return pause ? undefined : html`${s.e?.v}`;
      }
    }
    Paused.define("x-paused-reader");
    const el = document.body.appendChild(document.createElement("x-paused-reader"));
    pause = true;
    s.e = { v: 1 };
    await null;
    await null;
    pause = false;
    s.e.v = 2;
    await null;
    await null;
    expect(el.textContent).toBe("2");
    el.remove();
  });

  it("in random programs: when it runs again, it has the values of now", () => {
    let ran = 0;
    for (let seed = 1; seed <= 400; seed++) {
      let x = (seed * 2654435761) >>> 0;
      const rnd = (n: number) => {
        x ^= x << 13;
        x >>>= 0;
        x ^= x >>> 17;
        x ^= x << 5;
        x >>>= 0;
        return x % n;
      };
      const s: any = store({ a: 0, e: 0, q: { v: 1 }, rows: rnd(2) ? [{ v: 1 }] : [] });
      const read = [
        () => JSON.stringify(json(s)),
        () => JSON.stringify([s.e?.v, s.e?.d?.v]),
        () => JSON.stringify(s.rows.map((r: any) => [r.v, r.d?.v])),
        () => JSON.stringify(Object.keys(s).map((k) => s[k]?.v)),
      ][rnd(4)];
      let mode = 0, seen: string | undefined;
      onUpdate(s, () => {
        if (mode === 1) return;
        if (mode === 2) throw new Error("not now");
        seen = read();
      });
      for (let i = 0; i < 14; i++) {
        mode = rnd(3) ? 0 : 1 + rnd(2);
        const k = ["a", "e", "q", "z"][rnd(4)], v = rnd(5), was = read();
        try {
          [
            () => (s[k] = v),
            () => (s[k] = { v, d: { v } }),
            () => s[k]?.d && (s[k].d.v = v + 20),
            () => s.rows.push({ v }),
            () => (s.rows[rnd(s.rows.length || 1)] = { v, d: { v } }),
            () => s.rows[0] && (s.rows[0].v = v + 10),
            () => s.rows.push(typeof s.q === "object" ? s.q : { v }),
            () => (s.q = s.rows[0] || 0),
          ][rnd(8)]();
        } catch {
          // it throws in the write
        }
        if (mode || read() === was) continue;
        ran++;
        flush();
        expect([seed, i, seen]).toEqual([seed, i, read()]);
      }
    }
    flush();
    expect(ran).toBeGreaterThan(1000);
  });
});

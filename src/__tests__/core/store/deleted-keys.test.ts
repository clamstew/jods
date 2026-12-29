import { describe, it, expect, afterEach } from "vitest";
import { store } from "../../../core/store";
import { computed } from "../../../computed";
import { json } from "../../../json";
import { batch } from "../../../batch/index";
import { readersOf, elementsThatListen } from "../../../test/engineTestUtils";
import { JodsElement, define } from "../../../element";
import { assign } from "../../../core/store/engine";
import { flush, onUpdate } from "../../../index";

const tick = () => new Promise<void>((r) => setTimeout(r));
let uid = 0;

describe("deleted keys", () => {
  it("a computed value hears of a key that is deleted and comes back", () => {
    const s = store({ a: 1 as number | undefined });
    const c = computed(() => ("a" in s ? s.a : -1));
    expect(c()).toBe(1);

    delete s.a;
    expect(c()).toBe(-1);

    s.a = 4;
    expect(c()).toBe(4);
    expect("a" in s).toBe(true);
  });

  it("a computed value that lists the whole store hears of keys that come and go", () => {
    for (const read of [
      (s: any) => Object.keys(s).length,
      (s: any) => Object.keys(json(s)).length,
      (s: any) => Object.keys(json(s)).length,
    ]) {
      const s = store<Record<string, number>>({ a: 1 });
      const other = store({ n: 0 });
      const c = computed(() => read(s));
      const seen: number[] = [];
      onUpdate(other, () => void seen.push(c()));
      for (let i = 0; i < 20; i++) {
        s["k" + i] = i;
        flush();
        expect(c()).toBe(2);
        delete s["k" + i];
        flush();
        expect(c()).toBe(1);
      }
      flush();
      expect(seen.at(-1)).toBe(1);
      expect(seen.length).toBe(41);
    }
  });

  it("a reader that skipped a computed during the delete still hears later writes", () => {
    for (const read of [
      (s: any) => s.k ?? 0,
      (s: any) => Object.keys(s).map((k) => s[k]).join(),
    ]) {
      const s = store<Record<string, number>>({ k: 1, z: 1 });
      const other = store({ n: 0 });
      const c = computed(() => read(s));
      const seen: unknown[] = [];
      let look = true;
      onUpdate(other, () => {
        if (look) seen.push(c());
      });
      look = false;
      delete s.k;
      s.k = 5;
      look = true;
      s.k = 6;
      flush();
      expect(seen).toHaveLength(2);
      expect(seen[1]).toBe(read(s));
    }
  });

  it("a run that throws does not make a computed forget a deleted key", () => {
    const s = store<Record<string, any>>({ k: 1, other: 0 });
    let fail = false;
    const c = computed(() => {
      void s.other;
      if (fail) throw new Error("not now");
      return s.k ?? "none";
    });
    expect(c()).toBe(1);
    delete s.k;
    expect(c()).toBe("none");
    fail = true;
    s.other = 1;
    expect(() => c()).toThrow("not now");
    fail = false;
    s.k = 5;
    expect(c()).toBe(5);
  });

  it("a subscriber can add the key back while it is being deleted", () => {
    const s = store<Record<string, number>>({ k: 1 });
    onUpdate(s, () => {
      if (!("k" in s)) s.k = 2;
    });
    delete s.k;
    flush();
    expect(json(s)).toEqual({ k: 2 });
  });

  it("a computed value over many missing keys hears of the one it read last", () => {
    const s = store<Record<string, any>>({ current: 0 });
    const c = computed(() => s["id" + s.current] ?? "none");
    for (let i = 0; i < 50; i++) {
      s.current = i;
      expect(c()).toBe("none");
    }
    s.id49 = "found";
    expect(c()).toBe("found");
  });

  it("recomputes a value-reading computed after delete and re-add", () => {
    const s = store({ a: 1 as number | undefined });
    const c = computed(() => (s.a == null ? 0 : s.a * 2));
    const seen: number[] = [];
    onUpdate(s, () => {
      seen.push(c() as number);
    });
    seen.length = 0;

    delete s.a;
    flush();
    expect(c()).toBe(0);
    expect(seen).toEqual([0]);

    s.a = 5;
    flush();
    expect(c()).toBe(10);
    expect(seen).toEqual([0, 10]);
  });

  it("keys deleted in a batch are gone", () => {
    const s = store<Record<string, number>>({ a: 1, b: 2 });
    batch(s, () => {
      delete s.a;
      delete s.b;
    });
    expect(json(s)).toEqual({});
  });

  it("still notifies computed readers when a depended key is deleted in a batch", () => {
    const s = store({ a: 1 as number | undefined });
    const c = computed(() => ("a" in s ? s.a : -1));
    expect(c()).toBe(1);

    batch(s, () => {
      delete s.a;
    });
    expect(c()).toBe(-1);
    s.a = 7;
    expect(c()).toBe(7);
  });

  it("keeps notifying a cross-store subscriber after delete and re-add", () => {
    const t = store({ n: 0 });
    const s = store({ temp: "a" as string | undefined });
    const seen: Array<string | undefined> = [];
    onUpdate(t, () => {
      seen.push(s.temp);
      flush();
    });
    flush();
    seen.length = 0;
    flush();

    delete s.temp;
    flush();
    s.temp = "b";
    flush();
    s.temp = "c";
    flush();
    expect(seen).toEqual([undefined, "b", "c"]);
  });

  it("json() has no deleted keys, with and without a reader of them", () => {
    const idle = store({ a: 1 as number | undefined, b: 2 });
    delete idle.a;
    expect(json(idle)).toEqual({ b: 2 });

    const held = store({ a: 1 as number | undefined, b: 2 });
    const c = computed(() => ("a" in held ? held.a : -1));
    expect(c()).toBe(1);
    delete held.a;
    expect(c()).toBe(-1);
    expect(json(held)).toEqual({ b: 2 });
  });
});

describe("JodsElement auto-track after delete and re-add", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    flush();
  });

  it("re-renders when a tracked key is deleted then re-added", async () => {
    const s = store({ temp: "a" as string | undefined });
    class El extends JodsElement {
      render() {
        this.textContent = String(s.temp);
      }
    }
    define(`del-readd-${++uid}`, El);
    const el = new El();
    document.body.appendChild(el);
    flush();
    expect(el.textContent).toBe("a");

    delete s.temp;
    await tick();
    expect(el.textContent).toBe("undefined");

    s.temp = "b";
    await tick();
    expect(el.textContent).toBe("b");

    s.temp = "c";
    await tick();
    expect(el.textContent).toBe("c");
  });
});

async function exerciseBoundReadd(
  kind: "assign" | "field" | "stores",
  mode: "assign" | "batch" | "assign"
) {
  const s = store({ show: "on", temp: "a" as string | undefined });
  class El extends JodsElement {
    store = kind === "field" ? s : undefined;
    stores = kind === "stores" ? [s] : undefined;
    render() {
      this.textContent = s.show + ":" + s.temp;
      flush();
    }
  }
  define(`del-bound-${++uid}`, El);
  const el = new El();
  if (kind === "assign") el.store = s;
  document.body.appendChild(el);
  flush();
  expect(el.textContent).toBe("on:a");

  if (mode === "batch") {
    batch(s, () => {
      delete s.temp;
      flush();
    });
  } else {
    delete s.temp;
    flush();
  }
  await tick();
  expect(el.textContent).toBe("on:undefined");

  if (mode === "assign") assign(s, { temp: "b" });
  else s.temp = "b";
  await tick();
  expect(el.textContent).toBe("on:b");

  if (mode === "assign") assign(s, { temp: "c" });
  else s.temp = "c";
  await tick();
  expect(el.textContent).toBe("on:c");
}

describe("JodsElement instance bindings after delete and re-add", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    flush();
  });

  it.each([
    ["el.store = s", "assign"],
    ["store = s class field", "field"],
    ["stores = [s]", "stores"],
  ] as const)("%s re-renders after delete and re-add of a multi-key read", async (_label, kind) => {
    await exerciseBoundReadd(kind, "assign");
  });

  it.each([
    ["el.store = s", "assign"],
    ["store = s class field", "field"],
    ["stores = [s]", "stores"],
  ] as const)("%s re-renders after batched delete and re-add", async (_label, kind) => {
    await exerciseBoundReadd(kind, "batch");
  });

  it.each([
    ["el.store = s", "assign"],
    ["store = s class field", "field"],
    ["stores = [s]", "stores"],
  ] as const)("%s re-renders after delete and assign re-add", async (_label, kind) => {
    await exerciseBoundReadd(kind, "assign");
  });

  it("an element that left reads nothing any more, of a deleted key either", async () => {
    const s = store({ show: "on", temp: "a" as string | undefined });
    class El extends JodsElement {
      store = s;
      render() {
        this.textContent = s.show + ":" + s.temp;
      }
    }
    define(`del-disc-${++uid}`, El);
    const el = new El();
    document.body.appendChild(el);
    delete s.temp;
    await tick();
    const before = elementsThatListen();

    el.remove();
    expect(elementsThatListen()).toBe(before - 1);
  });

});

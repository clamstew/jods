import { describe, it, expect, afterEach } from "vitest";
import { store } from "../../../core/store";
import { computed } from "../../../computed";
import { json } from "../../../json";
import { batch } from "../../../batch/index";
import { STORE_CTX } from "../../../core/store/store-meta";
import { JodsElement, define } from "../../../element";

const tick = () => new Promise<void>((r) => setTimeout(r));
let uid = 0;

function signalsOf(s: object) {
  return (s as any)[STORE_CTX].signals as Map<string, [{ __del?: number }, unknown]>;
}

describe("deleted-key __del tombstone pruning", () => {
  it("does not accumulate tombstones for dynamic keys with no computed dependents", () => {
    const s = store<Record<string, number>>({});
    const signals = signalsOf(s);

    for (let i = 0; i < 50; i++) {
      const key = "k" + i;
      s[key] = i;
      delete s[key];
      expect(signals.has(key)).toBe(false);
    }

    expect(signals.size).toBe(0);
    expect(Object.keys(s)).toEqual([]);
  });

  it("keeps a tombstone while a computed depends on the deleted key", () => {
    const s = store({ a: 1 as number | undefined });
    const c = computed(() => ("a" in s ? s.a : -1));
    expect(c()).toBe(1);

    delete s.a;
    const signals = signalsOf(s);
    expect(c()).toBe(-1);
    expect(signals.has("a")).toBe(true);
    expect((signals.get("a")![0] as any).__del).toBeTruthy();

    s.a = 4;
    expect(c()).toBe(4);
    expect("a" in s).toBe(true);
  });

  it("does not accumulate tombstones when a computed lists the whole store", () => {
    for (const read of [
      (s: any) => Object.keys(s).length,
      (s: any) => Object.keys(json(s)).length,
      (s: any) => Object.keys(s.getState()).length,
    ]) {
      const s = store<Record<string, number>>({ a: 1 });
      const other = store({ n: 0 });
      const c = computed(() => read(s));
      const seen: number[] = [];
      other.subscribe(() => void seen.push(c()));
      for (let i = 0; i < 20; i++) {
        s["k" + i] = i;
        expect(c()).toBe(2);
        delete s["k" + i];
        expect(c()).toBe(1);
      }
      expect(signalsOf(s).size).toBe(1);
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
      other.subscribe(() => {
        if (look) seen.push(c());
      });
      look = false;
      delete s.k;
      s.k = 5;
      look = true;
      s.k = 6;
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
    s.subscribe(() => {
      if (!("k" in s)) s.k = 2;
    });
    delete s.k;
    expect(s.getState()).toEqual({ k: 2 });
  });

  it("a computed keeps only the missing keys it read last", () => {
    const s = store<Record<string, any>>({ current: 0 });
    const c = computed(() => s["id" + s.current] ?? "none");
    for (let i = 0; i < 50; i++) {
      s.current = i;
      expect(c()).toBe("none");
    }
    expect(signalsOf(s).size).toBe(2);
    s.id49 = "found";
    expect(c()).toBe("found");
  });

  it("recomputes a value-reading computed after delete and re-add", () => {
    const s = store({ a: 1 as number | undefined });
    const c = computed(() => (s.a == null ? 0 : s.a * 2));
    const seen: number[] = [];
    s.subscribe(() => {
      seen.push(c() as number);
    });
    seen.length = 0;

    delete s.a;
    expect(c()).toBe(0);
    expect(seen).toEqual([0]);

    s.a = 5;
    expect(c()).toBe(10);
    expect(seen).toEqual([0, 10]);
  });

  it("prunes an unrelated deleted key even when another computed is live", () => {
    const s = store({ keep: 1, drop: 2 } as { keep: number; drop?: number });
    const c = computed(() => s.keep);
    expect(c()).toBe(1);

    delete s.drop;
    const signals = signalsOf(s);
    expect(signals.has("drop")).toBe(false);
    expect(signals.has("keep")).toBe(true);
    expect(c()).toBe(1);
  });

  it("prunes idle tombstones deleted inside a batch", () => {
    const s = store<Record<string, number>>({ a: 1, b: 2 });
    batch(s, () => {
      delete s.a;
      delete s.b;
    });
    const signals = signalsOf(s);
    expect(signals.has("a")).toBe(false);
    expect(signals.has("b")).toBe(false);
    expect(s.getState()).toEqual({});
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
    t.subscribe(() => {
      seen.push(s.temp);
    });
    seen.length = 0;

    delete s.temp;
    expect(signalsOf(s).has("temp")).toBe(true);
    s.temp = "b";
    s.temp = "c";
    expect(seen).toEqual([undefined, "b", "c"]);
  });

  it("omits deleted keys from json() whether or not a tombstone is retained", () => {
    const idle = store({ a: 1 as number | undefined, b: 2 });
    delete idle.a;
    expect(json(idle)).toEqual({ b: 2 });
    expect(signalsOf(idle).has("a")).toBe(false);

    const held = store({ a: 1 as number | undefined, b: 2 });
    const c = computed(() => ("a" in held ? held.a : -1));
    expect(c()).toBe(1);
    delete held.a;
    expect(c()).toBe(-1);
    expect(signalsOf(held).has("a")).toBe(true);
    expect(json(held)).toEqual({ b: 2 });
  });
});

describe("JodsElement auto-track after delete and re-add", () => {
  afterEach(() => {
    document.body.innerHTML = "";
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
    expect(el.textContent).toBe("a");

    delete s.temp;
    await tick();
    expect(el.textContent).toBe("undefined");
    expect(signalsOf(s).has("temp")).toBe(true);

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
  mode: "assign" | "batch" | "setState"
) {
  const s = store({ show: "on", temp: "a" as string | undefined });
  class El extends JodsElement {
    store = kind === "field" ? s : undefined;
    stores = kind === "stores" ? [s] : undefined;
    render() {
      this.textContent = s.show + ":" + s.temp;
    }
  }
  define(`del-bound-${++uid}`, El);
  const el = new El();
  if (kind === "assign") el.store = s;
  document.body.appendChild(el);
  expect(el.textContent).toBe("on:a");

  if (mode === "batch") {
    batch(s, () => {
      delete s.temp;
    });
  } else {
    delete s.temp;
  }
  await tick();
  expect(el.textContent).toBe("on:undefined");
  expect(signalsOf(s).has("temp")).toBe(true);

  if (mode === "setState") s.setState({ temp: "b" });
  else s.temp = "b";
  await tick();
  expect(el.textContent).toBe("on:b");

  if (mode === "setState") s.setState({ temp: "c" });
  else s.temp = "c";
  await tick();
  expect(el.textContent).toBe("on:c");
}

describe("JodsElement instance bindings after delete and re-add", () => {
  afterEach(() => {
    document.body.innerHTML = "";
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
  ] as const)("%s re-renders after delete and setState re-add", async (_label, kind) => {
    await exerciseBoundReadd(kind, "setState");
  });

  it("prunes a retained tombstone after disconnect", async () => {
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
    expect(signalsOf(s).has("temp")).toBe(true);

    el.remove();
    expect(signalsOf(s).has("temp")).toBe(false);
  });

  it("prunes tombstones across 10000-key churn with no remaining subscribers", () => {
    const s = store<Record<string, number>>({});
    const signals = signalsOf(s);
    for (let i = 0; i < 10000; i++) {
      const key = "k" + i;
      s[key] = i;
      delete s[key];
    }
    expect(signals.size).toBe(0);
  });

  it("prunes tombstones across 10000-key churn after a bound element disconnects", async () => {
    const s = store<Record<string, number | string>>({ show: "on" });
    class El extends JodsElement {
      store = s;
      render() {
        this.textContent = String(s.show);
      }
    }
    define(`del-churn-${++uid}`, El);
    const el = new El();
    document.body.appendChild(el);
    el.remove();

    const signals = signalsOf(s);
    for (let i = 0; i < 10000; i++) {
      const key = "k" + i;
      s[key] = i;
      delete s[key];
    }
    expect(signals.has("show")).toBe(true);
    expect(signals.size).toBe(1);
  });
});

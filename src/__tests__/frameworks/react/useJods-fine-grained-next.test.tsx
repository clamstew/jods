/**
 * @vitest-environment jsdom
 */
import { describe, expect, it, vi } from "vitest";
import React, { Suspense, startTransition, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { computed, onUpdate, store, flush } from "../../..";
import { useJods } from "../../../frameworks/react/useJods";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

function mount(ui: React.ReactElement) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  flush();
  const root = createRoot(el);
  act(() => {
    root.render(ui);
  });
  return {
    el,
    unmount() {
      act(() => root.unmount());
      el.remove();
      flush();
    },
  };
}

describe("useJods fine-grained on next core", () => {
  it("skips re-render when an unread key changes", async () => {
    const s = store({ a: 1, b: 2 });
    let renders = 0;
    function View() {
      renders++;
      const st = useJods(s);
      return <span>{st.a}</span>;
    }
    const { el, unmount } = mount(<View />);
    flush();
    expect(el.textContent).toBe("1");
    const before = renders;
    await act(async () => {
      s.b = 99;
    });
    expect(renders).toBe(before);
    await act(async () => {
      s.a = 3;
    });
    expect(el.textContent).toBe("3");
    expect(renders).toBe(before + 1);
    unmount();
  });

  it("50 siblings / 100 updates to one key: only the active slice re-renders", async () => {
    const s = store({ n: 0, other: 0 });
    const counts = Array.from({ length: 50 }, () => 0);
    function Slice({ i }: { i: number }) {
      counts[i]++;
      const st = useJods(s);
      return <span>{i === 0 ? st.n : st.other}</span>;
    }
    const { unmount } = mount(
      <>
        {counts.map((_, i) => (
          <Slice key={i} i={i} />
        ))}
      </>
    );
    // reset after mount renders
    for (let i = 0; i < 50; i++) counts[i] = 0;
    for (let u = 0; u < 100; u++) {
      await act(async () => {
        s.n++;
      });
    }
    flush();
    expect(counts[0]).toBe(100);
    const untouched = counts.slice(1).reduce((a, b) => a + b, 0);
    flush();
    expect(untouched).toBe(0);
    unmount();
  });

  it("wakes after a conditional read switches to another key", async () => {
    const s = store({ flag: false, a: 1, b: 10 });
    function View() {
      const st = useJods(s);
      return <span>{st.flag ? st.b : st.a}</span>;
    }
    const { el, unmount } = mount(<View />);
    flush();
    expect(el.textContent).toBe("1");
    await act(async () => {
      s.a = 2;
    });
    expect(el.textContent).toBe("2");
    await act(async () => {
      s.flag = true;
    });
    expect(el.textContent).toBe("10");
    await act(async () => {
      s.b = 99;
    });
    expect(el.textContent).toBe("99");
    unmount();
  });

  it("wakes after a prop switch reads a different key", async () => {
    const s = store({ a: 1, b: 10 });
    function View({ mode }: { mode: "a" | "b" }) {
      const st = useJods(s);
      return <span>{mode === "a" ? st.a : st.b}</span>;
    }
    const el = document.createElement("div");
    document.body.appendChild(el);
    const root = createRoot(el);
    act(() => {
      root.render(<View mode="a" />);
    });
    flush();
    expect(el.textContent).toBe("1");
    await act(async () => {
      s.a = 2;
    });
    expect(el.textContent).toBe("2");
    act(() => {
      root.render(<View mode="b" />);
    });
    flush();
    expect(el.textContent).toBe("10");
    await act(async () => {
      s.b = 20;
    });
    expect(el.textContent).toBe("20");
    act(() => root.unmount());
    el.remove();
  });

  it("keeps committed keys after a suspended transition is abandoned", async () => {
    const s = store({ a: 1, b: 10 });
    let resolve!: () => void;
    const pending = new Promise<void>((r) => {
      resolve = r;
    });
    let suspend = false;
    function MaybeSuspend({ on }: { on: boolean }) {
      if (on && suspend) throw pending;
      return null;
    }
    function View() {
      const [mode, setMode] = useState<"a" | "b">("a");
      const st = useJods(s);
      return (
        <div>
          <span>{mode === "a" ? st.a : st.b}</span>
          <button
            onClick={() => {
              suspend = true;
              startTransition(() => setMode("b"));
            }}
          >
            go
          </button>
          <Suspense fallback={<i>wait</i>}>
            <MaybeSuspend on={mode === "b"} />
          </Suspense>
        </div>
      );
    }
    const { el, unmount } = mount(<View />);
    flush();
    expect(el.querySelector("span")!.textContent).toBe("1");
    await act(async () => {
      el.querySelector("button")!.click();
    });
    expect(el.querySelector("span")!.textContent).toBe("1");
    await act(async () => {
      s.a = 42;
    });
    expect(el.querySelector("span")!.textContent).toBe("42");
    unmount();
    await act(async () => {
      suspend = false;
      resolve();
    });
  });
});

type NestedStore = {
  user: { name: string; age: number };
  other: number;
};

function fresh(): NestedStore & ReturnType<typeof store<NestedStore>> {
  return store({ user: { name: "Ada", age: 1 }, other: 0 });
}

/** Core wake for the same read and write: computed() and onUpdate() must agree. */
function coreWoke(
  read: (s: NestedStore) => unknown,
  write: (s: NestedStore) => void
): boolean {
  const s = fresh();
  let computedRuns = 0;
  const c = computed(() => {
    computedRuns++;
    read(s);
    return 0;
  });
  c();
  let updateRuns = 0;
  const stop = onUpdate(s, () => {
    updateRuns++;
    read(s);
  });
  const computedBefore = computedRuns;
  const updateBefore = updateRuns;
  write(s);
  flush();
  c();
  stop();
  const computedWoke = computedRuns > computedBefore;
  const updateWoke = updateRuns > updateBefore;
  expect(updateWoke).toBe(computedWoke);
  return computedWoke;
}

async function hookWoke(
  read: (s: NestedStore) => unknown,
  write: (s: NestedStore) => void
): Promise<boolean> {
  const s = fresh();
  let renders = 0;
  function View() {
    renders++;
    read(useJods(s));
    flush();
    return null;
  }
  const { unmount } = mount(<View />);
  const before = renders;
  await act(async () => {
    write(s);
    flush();
  });
  const woke = renders > before;
  unmount();
  return woke;
}

describe("useJods nested reads match core", () => {
  const cases: {
    name: string;
    read: (s: NestedStore) => unknown;
    write: (s: NestedStore) => void;
  }[] = [
    {
      name: "user.name stays quiet when user.age changes",
      read: (s) => s.user.name,
      write: (s) => {
        s.user.age = 2;
        flush();
      },
    },
    {
      name: "user.name wakes when user.name changes",
      read: (s) => s.user.name,
      write: (s) => {
        s.user.name = "Bea";
        flush();
      },
    },
    {
      name: "user.name wakes when user is replaced with the same name",
      read: (s) => s.user.name,
      write: (s) => {
        s.user = { name: "Ada", age: 1 };
        flush();
      },
    },
    {
      name: "user.name wakes when user is replaced with a new name",
      read: (s) => s.user.name,
      write: (s) => {
        s.user = { name: "Cara", age: 1 };
        flush();
      },
    },
    {
      name: "reading only user stays quiet when user.name changes in place",
      read: (s) => s.user,
      write: (s) => {
        s.user.name = "Bea";
        flush();
      },
    },
    {
      name: "user.name stays quiet when other changes",
      read: (s) => s.user.name,
      write: (s) => {
        s.other = 1;
        flush();
      },
    },
  ];

  for (const c of cases) {
    it(c.name, async () => {
      const core = coreWoke(c.read, c.write);
      const hook = await hookWoke(c.read, c.write);
      expect(hook).toBe(core);
    });
  }
});

type DictStore = {
  dict: Record<string, number>;
  other: number;
};

function freshDict(withY = false): DictStore & ReturnType<typeof store<DictStore>> {
  return store({
    dict: (withY ? { x: 1, y: 0 } : { x: 1 }) as Record<string, number>,
    other: 0,
  });
}

function coreDictWoke(
  withY: boolean,
  read: (s: DictStore) => unknown,
  write: (s: DictStore) => void
): boolean {
  const s = freshDict(withY);
  let computedRuns = 0;
  const c = computed(() => {
    computedRuns++;
    read(s);
    return 0;
  });
  c();
  let updateRuns = 0;
  const stop = onUpdate(s, () => {
    updateRuns++;
    read(s);
  });
  const computedBefore = computedRuns;
  const updateBefore = updateRuns;
  write(s);
  flush();
  c();
  stop();
  const computedWoke = computedRuns > computedBefore;
  const updateWoke = updateRuns > updateBefore;
  expect(updateWoke).toBe(computedWoke);
  return computedWoke;
}

async function hookDictWoke(
  withY: boolean,
  read: (s: DictStore) => unknown,
  write: (s: DictStore) => void
): Promise<boolean> {
  const s = freshDict(withY);
  let renders = 0;
  function View() {
    renders++;
    read(useJods(s));
    flush();
    return null;
  }
  const { unmount } = mount(<View />);
  const before = renders;
  await act(async () => {
    write(s);
    flush();
  });
  const woke = renders > before;
  unmount();
  return woke;
}

describe("useJods key-set reads match core", () => {
  const cases: {
    name: string;
    withY?: boolean;
    read: (s: DictStore) => unknown;
    write: (s: DictStore) => void;
  }[] = [
    {
      name: "Object.keys(dict) wakes when a key is added",
      read: (s) => Object.keys(s.dict).join(","),
      write: (s) => {
        s.dict.y = 2;
        flush();
      },
    },
    {
      name: "Object.keys(dict) wakes when a key is deleted",
      withY: true,
      read: (s) => Object.keys(s.dict).join(","),
      write: (s) => {
        delete s.dict.y;
        flush();
      },
    },
    {
      name: '"y" in dict wakes when y is added',
      read: (s) => "y" in s.dict,
      write: (s) => {
        s.dict.y = 2;
        flush();
      },
    },
    {
      name: "spread of dict wakes when a key is added",
      read: (s) => Object.keys({ ...s.dict }).join(","),
      write: (s) => {
        s.dict.y = 2;
        flush();
      },
    },
    {
      name: "Object.keys(store) wakes when a root key is added",
      read: (s) => [s.other, Object.keys(s).join(",")],
      write: (s) => {
        (s as DictStore & { added?: number }).added = 2;
        flush();
      },
    },
  ];

  for (const c of cases) {
    it(c.name, async () => {
      const core = coreDictWoke(!!c.withY, c.read, c.write);
      const hook = await hookDictWoke(!!c.withY, c.read, c.write);
      expect(core).toBe(true);
      expect(hook).toBe(core);
    });
  }

  it("shows a key added after Object.keys during render", async () => {
    const s = store({ dict: { x: 1 } as Record<string, number> });
    function View() {
      const st = useJods(s);
      return <span>{Object.keys(st.dict).join(",")}</span>;
    }
    const { el, unmount } = mount(<View />);
    flush();
    expect(el.textContent).toBe("x");
    await act(async () => {
      s.dict.y = 2;
    });
    expect(el.textContent).toBe("x,y");
    unmount();
  });

  it("reads a store with an own Symbol key and re-renders when a string key is added", async () => {
    const sym = Symbol("tag");
    const s = store({ a: 1 } as Record<string, number>);
    (s as any)[sym] = "meta";
    let renders = 0;
    function View() {
      renders++;
      const st = useJods(s);
      return (
        <span>
          {[
            Object.keys(st).join(","),
            "a" in st ? "in" : "out",
            Object.keys({ ...st }).join(","),
            JSON.stringify(st),
          ].join("|")}
        </span>
      );
    }
    const { el, unmount } = mount(<View />);
    expect(el.textContent).toBe('a|in|a|{"a":1}');
    const mounted = renders;
    await act(async () => {
      s.b = 2;
    });
    expect(el.textContent).toBe('a,b|in|a,b|{"a":1,"b":2}');
    expect(renders).toBe(mounted + 1);
    const beforeSymbol = renders;
    await act(async () => {
      (s as any)[Symbol("other")] = 1;
    });
    expect(renders).toBe(beforeSymbol); // a Symbol key is not followed
    unmount();
  });

  it("does not re-render Object.keys when a Symbol key is added", async () => {
    const tag = Symbol("tag");
    const s = store({ a: 1 } as Record<string, number>);
    let renders = 0;
    function View() {
      renders++;
      const st = useJods(s);
      return <span>{Object.keys(st).join(",")}</span>;
    }
    const { el, unmount } = mount(<View />);
    flush();
    expect(el.textContent).toBe("a");
    const mounted = renders;
    await act(async () => {
      (s as any)[tag] = 1;
    });
    expect(renders).toBe(mounted);
    await act(async () => {
      s.b = 2;
    });
    expect(el.textContent).toBe("a,b");
    expect(renders).toBe(mounted + 1);
    unmount();
  });

  it("does not follow the whole store when render reads only a Symbol key", async () => {
    const tag = Symbol("tag");
    const s = store({ a: 1 } as Record<string, number>);
    (s as any)[tag] = 0;
    let renders = 0;
    function View() {
      renders++;
      const st = useJods(s);
      return <span>{String((st as any)[tag])}</span>;
    }
    const { unmount } = mount(<View />);
    const mounted = renders;
    await act(async () => {
      (s as any)[tag] = 1;
    });
    expect(renders).toBe(mounted);
    await act(async () => {
      s.a = 2;
    });
    expect(renders).toBe(mounted);
    unmount();
  });

  it("still follows the whole store when render only calls String(state)", async () => {
    const s = store({ a: 1 });
    let renders = 0;
    function View() {
      renders++;
      const st = useJods(s);
      return <span>{String(st)}</span>;
    }
    const { unmount } = mount(<View />);
    const mounted = renders;
    await act(async () => {
      s.a = 2;
    });
    expect(renders).toBe(mounted + 1);
    unmount();
  });
});

describe("useJods stops tracking after commit", () => {
  it("does not re-render when an effect or handler reads another key", async () => {
    const s = store({ a: 1, secret: 0 });
    let renders = 0;
    let held: { secret: number } | undefined;
    function View() {
      renders++;
      const st = useJods(s);
      held = st;
      useEffect(() => {
        void st.secret;
      }, [st]);
      return (
        <button
          onClick={() => {
            void st.secret;
          }}
        >
          {st.a}
        </button>
      );
    }
    const { el, unmount } = mount(<View />);
    flush();
    expect(el.textContent).toBe("1");
    await act(async () => {
      el.querySelector("button")!.click();
    });
    const before = renders;
    await act(async () => {
      s.secret = 1;
    });
    expect(renders).toBe(before);
    await act(async () => {
      s.a = 2;
    });
    expect(el.textContent).toBe("2");
    const afterRead = renders;
    await act(async () => {
      void held!.secret;
      s.secret = 2;
    });
    expect(renders).toBe(afterRead);
    await act(async () => {
      s.a = 3;
    });
    expect(el.textContent).toBe("3");
    expect(renders).toBe(afterRead + 1);
    unmount();
  });
});

describe("useJods array key-set reads", () => {
  it("re-renders a parent map when a sparse index is deleted or filled", async () => {
    const s = store({ items: ["a", "b", "c"] as Array<string | undefined> });
    function View() {
      const st = useJods(s);
      return (
        <span>
          {st.items.map((x, i) => (i in st.items ? x : "-")).join(",")}
        </span>
      );
    }
    const { el, unmount } = mount(<View />);
    flush();
    expect(el.textContent).toBe("a,b,c");
    await act(async () => {
      delete s.items[1];
    });
    expect(s.items.length).toBe(3);
    expect(el.textContent).toBe("a,,c");
    await act(async () => {
      s.items[1] = "b";
    });
    expect(el.textContent).toBe("a,b,c");
    unmount();
  });

  it("re-renders when a custom key is added to an array, and not when a Symbol key is added", async () => {
    const tag = Symbol("tag");
    const s = store({ items: ["a"] as string[] & { extra?: number } });
    function View() {
      const st = useJods(s);
      return (
        <span>
          {[
            "extra" in st.items ? "extra" : "plain",
            tag in st.items ? "sym" : "nosym",
            st.items.length,
          ].join("|")}
        </span>
      );
    }
    const { el, unmount } = mount(<View />);
    flush();
    expect(el.textContent).toBe("plain|nosym|1");
    await act(async () => {
      (s.items as string[] & { extra?: number }).extra = 1;
    });
    expect(s.items.length).toBe(1);
    expect(el.textContent).toBe("extra|nosym|1");
    await act(async () => {
      (s.items as any)[tag] = 1;
    });
    expect(s.items.length).toBe(1);
    expect(el.textContent).toBe("extra|nosym|1");
    unmount();
  });

  it("does not enumerate items on every index check in a parent map", () => {
    const n = 200;
    const s = store({
      items: Array.from({ length: n }, (_, i) => ({ text: String(i) })),
    });
    const items = s.items;
    const own = Reflect.ownKeys;
    let calls = 0;
    const spy = vi.spyOn(Reflect, "ownKeys").mockImplementation((o) => {
      if (o === items) calls++;
      return own(o);
    });
    function View() {
      const st = useJods(s);
      return <span>{st.items.map((item) => item.text).join(",")}</span>;
    }
    const { unmount } = mount(<View />);
    spy.mockRestore();
    flush();
    expect(calls).toBeLessThan(n);
    unmount();
  });
});

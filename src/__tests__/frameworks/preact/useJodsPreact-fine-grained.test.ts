/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { h, render } from "preact";
import { Suspense } from "preact/compat";
import { act, cleanup } from "@testing-library/preact";
import { useEffect, useState } from "preact/hooks";
import { computed, onUpdate, store, flush } from "../../..";
import { useJods } from "../../../frameworks/preact/useJodsPreact";
import type { TrackBox } from "../../../frameworks/track";

const tracked: { box?: TrackBox } = {};

vi.mock("../../../frameworks/track", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../frameworks/track")>();
  return {
    ...actual,
    track(o: object, b: TrackBox) {
      tracked.box = b;
      flush();
      return actual.track(o, b);
    },
  };
});

afterEach(() => {
  cleanup();
});

function mount(vnode: preact.ComponentChild) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  flush();
  act(() => {
    render(vnode, el);
  });
  return {
    el,
    unmount() {
      act(() => {
        render(null, el);
      });
      el.remove();
      flush();
    },
  };
}

describe("useJods Preact fine-grained tracking", () => {
  it("skips re-render when an unread key changes", async () => {
    const s = store({ a: 1, b: 2 });
    let renders = 0;
    function View() {
      renders++;
      const st = useJods(s);
      return h("span", null, st.a);
    }
    const { el, unmount } = mount(h(View, null));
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

  it("wakes after a conditional read switches to another key", async () => {
    const s = store({ flag: false, a: 1, b: 10 });
    function View() {
      const st = useJods(s);
      return h("span", null, st.flag ? st.b : st.a);
    }
    const { el, unmount } = mount(h(View, null));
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
      return h("span", null, mode === "a" ? st.a : st.b);
    }
    const el = document.createElement("div");
    document.body.appendChild(el);
    act(() => {
      render(h(View, { mode: "a" }), el);
    });
    flush();
    expect(el.textContent).toBe("1");
    await act(async () => {
      s.a = 2;
    });
    expect(el.textContent).toBe("2");
    act(() => {
      render(h(View, { mode: "b" }), el);
    });
    flush();
    expect(el.textContent).toBe("10");
    await act(async () => {
      s.b = 20;
    });
    expect(el.textContent).toBe("20");
    act(() => {
      render(null, el);
    });
    el.remove();
  });

  it("keeps committed keys when a render throws before commit", async () => {
    const s = store({ a: 1, b: 10 });
    let boom = false;
    function View() {
      const st = useJods(s);
      const text = boom ? String(st.b) : String(st.a);
      if (boom) throw new Error("abandon");
      return h("span", null, text);
    }
    const { el, unmount } = mount(h(View, null));
    flush();
    expect(el.textContent).toBe("1");
    boom = true;
    flush();
    expect(() => {
      act(() => {
        render(h(View, null), el);
      });
    }).toThrow("abandon");
    expect(el.textContent).toBe("1");
    boom = false;
    await act(async () => {
      s.a = 42;
    });
    expect(el.textContent).toBe("42");
    await act(async () => {
      s.b = 99;
    });
    expect(el.textContent).toBe("42");
    unmount();
  });

  it("follows the keys from a parent that commits while a child suspends", async () => {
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
      return h("div", null, [
        h("span", null, mode === "a" ? st.a : st.b),
        h(
          "button",
          {
            onClick: () => {
              suspend = true;
              setMode("b");
            },
          },
          "go"
        ),
        h(
          Suspense,
          { fallback: h("i", null, "wait") },
          h(MaybeSuspend, { on: mode === "b" })
        ),
      ]);
    }
    const { el, unmount } = mount(h(View, null));
    flush();
    expect(el.querySelector("span")!.textContent).toBe("1");
    await act(async () => {
      el.querySelector("button")!.click();
    });
    // Preact commits the parent, so the span now reads b.
    expect(el.querySelector("span")!.textContent).toBe("10");
    await act(async () => {
      s.a = 42;
    });
    expect(el.querySelector("span")!.textContent).toBe("10");
    await act(async () => {
      s.b = 77;
    });
    expect(el.querySelector("span")!.textContent).toBe("77");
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
  const { unmount } = mount(h(View, null));
  const before = renders;
  await act(async () => {
    write(s);
    flush();
  });
  const woke = renders > before;
  unmount();
  return woke;
}

describe("useJods Preact nested reads match core", () => {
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
  const { unmount } = mount(h(View, null));
  const before = renders;
  await act(async () => {
    write(s);
    flush();
  });
  const woke = renders > before;
  unmount();
  return woke;
}

describe("useJods Preact key-set reads match core", () => {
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
      return h("span", null, Object.keys(st.dict).join(","));
    }
    const { el, unmount } = mount(h(View, null));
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
      return h(
        "span",
        null,
        [
          Object.keys(st).join(","),
          "a" in st ? "in" : "out",
          Object.keys({ ...st }).join(","),
          JSON.stringify(st),
        ].join("|")
      );
    }
    const { el, unmount } = mount(h(View, null));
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
      return h("span", null, Object.keys(st).join(","));
    }
    const { el, unmount } = mount(h(View, null));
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
      return h("span", null, String((st as any)[tag]));
    }
    const { unmount } = mount(h(View, null));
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
      return h("span", null, String(st));
    }
    const { unmount } = mount(h(View, null));
    const mounted = renders;
    await act(async () => {
      s.a = 2;
    });
    expect(renders).toBe(mounted + 1);
    unmount();
  });
});

describe("useJods Preact stops tracking after commit", () => {
  it("does not grow the committed reads when an effect or handler reads another key", async () => {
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
      return h(
        "button",
        {
          onClick: () => {
            void st.secret;
          },
        },
        String(st.a)
      );
    }
    const { el, unmount } = mount(h(View, null));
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

  it("keeps the committed read list from growing when an effect reads another key", async () => {
    const s = store({ a: 1, secret: 0 });
    function View() {
      const st = useJods(s);
      useEffect(() => {
        void st.secret;
      }, [st]);
      return h("span", null, String(st.a));
    }
    const { unmount } = mount(h(View, null));
    flush();
    expect(tracked.box?.l.length).toBe(3);
    unmount();
  });
});

describe("useJods Preact array key-set reads", () => {
  it("re-renders a parent map when a sparse index is deleted or filled", async () => {
    const s = store({ items: ["a", "b", "c"] as Array<string | undefined> });
    function View() {
      const st = useJods(s);
      return h(
        "span",
        null,
        st.items.map((x, i) => (i in st.items ? x : "-")).join(",")
      );
    }
    const { el, unmount } = mount(h(View, null));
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
      return h(
        "span",
        null,
        [
          "extra" in st.items ? "extra" : "plain",
          tag in st.items ? "sym" : "nosym",
          st.items.length,
        ].join("|")
      );
    }
    const { el, unmount } = mount(h(View, null));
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
      return h("span", null, st.items.map((item) => item.text).join(","));
    }
    const { unmount } = mount(h(View, null));
    spy.mockRestore();
    flush();
    expect(calls).toBeLessThan(n);
    unmount();
  });
});

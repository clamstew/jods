/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, afterEach } from "vitest";
import { h, render } from "preact";
import { Suspense } from "preact/compat";
import { act, cleanup } from "@testing-library/preact";
import { useState } from "preact/hooks";
import { computed, onUpdate, store } from "../../..";
import { useJods } from "../../../frameworks/preact/useJodsPreact";

afterEach(() => {
  cleanup();
});

function mount(vnode: preact.ComponentChild) {
  const el = document.createElement("div");
  document.body.appendChild(el);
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
    expect(el.textContent).toBe("1");
    await act(async () => {
      s.a = 2;
    });
    expect(el.textContent).toBe("2");
    act(() => {
      render(h(View, { mode: "b" }), el);
    });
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
    expect(el.textContent).toBe("1");
    boom = true;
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
    return null;
  }
  const { unmount } = mount(h(View, null));
  const before = renders;
  await act(async () => {
    write(s);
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
      },
    },
    {
      name: "user.name wakes when user.name changes",
      read: (s) => s.user.name,
      write: (s) => {
        s.user.name = "Bea";
      },
    },
    {
      name: "user.name wakes when user is replaced with the same name",
      read: (s) => s.user.name,
      write: (s) => {
        s.user = { name: "Ada", age: 1 };
      },
    },
    {
      name: "user.name wakes when user is replaced with a new name",
      read: (s) => s.user.name,
      write: (s) => {
        s.user = { name: "Cara", age: 1 };
      },
    },
    {
      name: "reading only user stays quiet when user.name changes in place",
      read: (s) => s.user,
      write: (s) => {
        s.user.name = "Bea";
      },
    },
    {
      name: "user.name stays quiet when other changes",
      read: (s) => s.user.name,
      write: (s) => {
        s.other = 1;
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

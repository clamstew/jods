/**
 * @vitest-environment jsdom
 */
import { describe, expect, it } from "vitest";
import React, { Suspense, startTransition, useState } from "react";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { computed, onUpdate, store } from "../../..";
import { useJods } from "../../../frameworks/react/useJods";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

function mount(ui: React.ReactElement) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  act(() => {
    root.render(ui);
  });
  return {
    el,
    unmount() {
      act(() => root.unmount());
      el.remove();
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
    expect(counts[0]).toBe(100);
    const untouched = counts.slice(1).reduce((a, b) => a + b, 0);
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
    expect(el.textContent).toBe("1");
    await act(async () => {
      s.a = 2;
    });
    expect(el.textContent).toBe("2");
    act(() => {
      root.render(<View mode="b" />);
    });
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
  const { unmount } = mount(<View />);
  const before = renders;
  await act(async () => {
    write(s);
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

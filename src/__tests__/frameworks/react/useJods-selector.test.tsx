/** @jsxImportSource react */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  render,
  screen,
  cleanup,
  act,
  fireEvent,
} from "@testing-library/react";
import { useLayoutEffect } from "react";
import { renderToString } from "react-dom/server";
import * as React from "react";
import { useJods } from "../../../frameworks/react/useJods";
import { store } from "../../../core/store";
import { computed } from "../../../computed";
import { flush, json } from "../../../index";

interface AppState {
  count: number;
  name: string;
  other: number;
  items: { id: number; label: string }[];
  user: { name: string };
}

describe("useJods selector + useSyncExternalStore", () => {
  beforeEach(() => {
    cleanup();
  });

  afterEach(() => {
    cleanup();
  });

  it("skips re-renders when an unrelated key changes", async () => {
    const app = store<AppState>({
      count: 0,
      name: "Ada",
      other: 0,
      items: [],
      user: { name: "Ada" },
    });
    const renders = vi.fn();

    function CountOnly() {
      renders();
      const count = useJods(app, (s) => s.count);
      return <div data-testid="count">{count}</div>;
    }

    render(<CountOnly />);
    renders.mockClear();

    await act(async () => {
      app.name = "Grace";
    });
    expect(renders).not.toHaveBeenCalled();
    expect(screen.getByTestId("count").textContent).toBe("0");

    await act(async () => {
      app.count = 3;
    });
    expect(renders).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("count").textContent).toBe("3");
  });

  it("keeps a stable snapshot with a custom isEqual for new object slices", async () => {
    const app = store<AppState>({
      count: 1,
      name: "Ada",
      other: 0,
      items: [{ id: 1, label: "a" }],
      user: { name: "Ada" },
    });
    const renders = vi.fn();
    const shallowItems = (
      a: { id: number; label: string }[],
      b: { id: number; label: string }[]
    ) =>
      a.length === b.length &&
      a.every((item, i) => item.id === b[i].id && item.label === b[i].label);

    function ItemsView() {
      renders();
      const items = useJods(
        app,
        (s) => s.items.map((item) => ({ ...item })),
        shallowItems
      );
      return <div data-testid="items">{items.map((i) => i.label).join(",")}</div>;
    }

    render(<ItemsView />);
    renders.mockClear();

    await act(async () => {
      app.name = "changed";
    });
    expect(renders).not.toHaveBeenCalled();

    await act(async () => {
      app.items = [{ id: 1, label: "a" }, { id: 2, label: "b" }];
    });
    expect(renders).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("items").textContent).toBe("a,b");
  });

  it("updates when a dynamic selector closure captures a new prop", async () => {
    const app = store<AppState>({
      count: 0,
      name: "Ada",
      other: 0,
      items: [
        { id: 1, label: "one" },
        { id: 2, label: "two" },
      ],
      user: { name: "Ada" },
    });

    function ItemLabel({ id }: { id: number }) {
      const label = useJods(app, (s) => s.items.find((item) => item.id === id)?.label);
      return <div data-testid="label">{label ?? ""}</div>;
    }

    const { rerender } = render(<ItemLabel id={1} />);
    flush();
    expect(screen.getByTestId("label").textContent).toBe("one");

    rerender(<ItemLabel id={2} />);
    flush();
    expect(screen.getByTestId("label").textContent).toBe("two");
  });

  it("renders the store snapshot on the server with getServerSnapshot", () => {
    const app = store<AppState>({
      count: 7,
      name: "SSR",
      other: 0,
      items: [],
      user: { name: "SSR" },
    });

    function App() {
      const count = useJods(app, (s) => s.count);
      const name = useJods(app, (s) => s.name);
      return (
        <div>
          <span data-count={count}>{count}</span>
          <span data-name={name}>{name}</span>
        </div>
      );
    }

    const html = renderToString(<App />);
    flush();
    expect(html).toContain("7");
    expect(html).toContain("SSR");
  });

  it("stays backwards-compatible without a selector", async () => {
    const app = store<AppState>({
      count: 0,
      name: "Ada",
      other: 0,
      items: [],
      user: { name: "Ada" },
    });
    const renders = vi.fn();

    function Full() {
      renders();
      const state = useJods(app);
      return (
        <div>
          <span data-testid="count">{state.count}</span>
          <span data-testid="name">{state.name}</span>
          <button
            data-testid="bump"
            onClick={() => {
              app.count++;
            }}
          />
        </div>
      );
    }

    render(<Full />);
    flush();
    expect(screen.getByTestId("count").textContent).toBe("0");

    await act(async () => {
      fireEvent.click(screen.getByTestId("bump"));
    });
    expect(screen.getByTestId("count").textContent).toBe("1");

    renders.mockClear();
    await act(async () => {
      app.name = "Grace";
    });
    // No selector: a write to a key the component read still re-renders.
    expect(renders).toHaveBeenCalled();
    expect(screen.getByTestId("name").textContent).toBe("Grace");
  });

  it("infers selected and full-state types", () => {
    const app = store<AppState>({
      count: 0,
      name: "Ada",
      other: 0,
      items: [],
      user: { name: "Ada" },
    });

    function TypeProbe() {
      // Assignability is checked by `pnpm type-check`.
      const full: AppState = useJods(app);
      const snap: AppState = json(useJods(app));
      const count: number = useJods(app, (s) => s.count);
      void snap;
      return (
        <div>
          {full.name}:{count}
        </div>
      );
    }

    render(<TypeProbe />);
  });

  it("re-renders when a selected array is mutated in place", async () => {
    const app = store<AppState>({
      count: 0,
      name: "Ada",
      other: 0,
      items: [{ id: 1, label: "a" }],
      user: { name: "Ada" },
    });

    function ItemsView() {
      const items = useJods(app, (s) => s.items);
      return <div data-testid="items">{items.map((i) => i.label).join(",")}</div>;
    }

    render(<ItemsView />);
    flush();
    expect(screen.getByTestId("items").textContent).toBe("a");

    await act(async () => {
      app.items.push({ id: 2, label: "b" });
    });
    expect(screen.getByTestId("items").textContent).toBe("a,b");
  });

  it("re-renders when a selected object is mutated in place", async () => {
    const app = store<AppState>({
      count: 0,
      name: "Ada",
      other: 0,
      items: [],
      user: { name: "Ada" },
    });

    function UserView() {
      const user = useJods(app, (s) => s.user);
      return <div data-testid="user">{user.name}</div>;
    }

    render(<UserView />);
    flush();
    expect(screen.getByTestId("user").textContent).toBe("Ada");

    await act(async () => {
      app.user.name = "Grace";
    });
    expect(screen.getByTestId("user").textContent).toBe("Grace");
  });

  it("skips re-renders for nested selectors when an unrelated key changes", async () => {
    const app = store<AppState>({
      count: 0,
      name: "Ada",
      other: 0,
      items: [{ id: 1, label: "a" }],
      user: { name: "Ada" },
    });
    const renders = vi.fn();

    function ItemsView() {
      renders();
      const items = useJods(app, (s) => s.items);
      return <div data-testid="len">{items.length}</div>;
    }

    render(<ItemsView />);
    renders.mockClear();

    await act(async () => {
      app.other = 2;
    });
    expect(renders).not.toHaveBeenCalled();
    expect(screen.getByTestId("len").textContent).toBe("1");
  });

  it("does not loop on an inline object selector", async () => {
    const app = store<AppState>({
      count: 1,
      name: "Ada",
      other: 0,
      items: [],
      user: { name: "Ada" },
    });
    const renders = vi.fn();

    function Slice() {
      renders();
      const slice = useJods(app, (s) => ({ count: s.count }));
      return <div data-testid="count">{slice.count}</div>;
    }

    render(<Slice />);
    flush();
    expect(screen.getByTestId("count").textContent).toBe("1");
    expect(renders.mock.calls.length).toBeLessThan(5);

    await act(async () => {
      app.count = 4;
    });
    expect(screen.getByTestId("count").textContent).toBe("4");
    expect(renders.mock.calls.length).toBeLessThan(10);
  });

  it("preserves Date and Set selector results and updates them", async () => {
    const app = store({ ts: 1000, ids: [1], other: 0 });

    function Stamp() {
      const when = useJods(app, (s) => new Date(s.ts));
      const ids = useJods(app, (s) => new Set(s.ids));
      return (
        <div>
          <span data-testid="date">{when instanceof Date ? when.getTime() : "bad"}</span>
          <span data-testid="set">
            {ids instanceof Set ? [...ids].join(",") : "bad"}
          </span>
        </div>
      );
    }

    render(<Stamp />);
    flush();
    expect(screen.getByTestId("date").textContent).toBe("1000");
    expect(screen.getByTestId("set").textContent).toBe("1");

    await act(async () => {
      app.ts = 2000;
      app.ids.push(2);
    });
    expect(screen.getByTestId("date").textContent).toBe("2000");
    expect(screen.getByTestId("set").textContent).toBe("1,2");
  });

  it("does not re-render a NaN selector on unrelated writes", async () => {
    const app = store({ v: Number.NaN, other: 0 });
    const renders = vi.fn();

    function NanView() {
      renders();
      const v = useJods(app, (s) => s.v);
      return <div data-testid="nan">{Number.isNaN(v) ? "nan" : String(v)}</div>;
    }

    render(<NanView />);
    flush();
    expect(screen.getByTestId("nan").textContent).toBe("nan");
    expect(renders).toHaveBeenCalledTimes(1);
    renders.mockClear();

    await act(async () => {
      app.other = 1;
    });
    expect(renders).not.toHaveBeenCalled();
    expect(screen.getByTestId("nan").textContent).toBe("nan");
  });

  it("catches a store write between render and subscribe", async () => {
    const app = store({ count: 0 });

    function Reader() {
      const count = useJods(app, (s) => s.count);
      return <div data-testid="count">{count}</div>;
    }

    function Mutator() {
      useLayoutEffect(() => {
        app.count = 42;
      }, []);
      return null;
    }

    render(
      <>
        <Reader />
        <Mutator />
      </>
    );
    flush();
    expect(screen.getByTestId("count").textContent).toBe("42");
  });

  it("mounts with one render for no-selector, primitive, and object selectors", () => {
    const app = store<AppState>({
      count: 1,
      name: "Ada",
      other: 0,
      items: [{ id: 1, label: "a" }],
      user: { name: "Ada" },
    });

    for (const Mode of [
      function Full() {
        const state = useJods(app);
        return <div data-testid="v">{state.count}</div>;
      },
      function Primitive() {
        const count = useJods(app, (s) => s.count);
        return <div data-testid="v">{count}</div>;
      },
      function ObjectSlice() {
        const user = useJods(app, (s) => s.user);
        return <div data-testid="v">{user.name}</div>;
      },
    ]) {
      const renders = vi.fn();
      function Wrapped() {
        renders();
        return <Mode />;
      }
      const { unmount } = render(<Wrapped />);
      flush();
      expect(renders).toHaveBeenCalledTimes(1);
      unmount();
    }
  });

  it("works under StrictMode double-mount", async () => {
    const app = store<AppState>({
      count: 0,
      name: "Ada",
      other: 0,
      items: [],
      user: { name: "Ada" },
    });

    function Count() {
      const count = useJods(app, (s) => s.count);
      return <div data-testid="count">{count}</div>;
    }

    render(
      <React.StrictMode>
        <Count />
      </React.StrictMode>
    );
    flush();
    expect(screen.getByTestId("count").textContent).toBe("0");

    await act(async () => {
      app.count = 5;
    });
    expect(screen.getByTestId("count").textContent).toBe("5");
  });

  it("renders once on mount without a selector when the store has computed()", async () => {
    const app: any = store({
      count: 2,
      double: computed(() => app.count * 2),
    });
    const renders = vi.fn();

    function View() {
      renders();
      const state = useJods(app);
      return <div data-testid="double">{String(state.double)}</div>;
    }

    render(<View />);
    flush();
    expect(screen.getByTestId("double").textContent).toBe("4");
    expect(renders).toHaveBeenCalledTimes(1);

    await act(async () => {
      app.count = 3;
    });
    expect(screen.getByTestId("double").textContent).toBe("6");
  });

  it("catches a computed change between render and subscribe without a selector", () => {
    const app: any = store({
      count: 1,
      double: computed(() => app.count * 2),
    });
    function Reader() {
      const state = useJods(app);
      return <div data-testid="double">{String(state.double)}</div>;
    }
    function Mutator() {
      useLayoutEffect(() => {
        app.count = 5;
      }, []);
      return null;
    }
    render(
      <>
        <Reader />
        <Mutator />
      </>
    );
    flush();
    expect(screen.getByTestId("double").textContent).toBe("10");
  });

  it("re-renders when a selected nested value changes from NaN to null", async () => {
    const app = store({ changed: false });
    const renders = vi.fn();
    function View() {
      renders();
      const value = useJods(app, (s) => ({ x: s.changed ? null : Number.NaN }));
      return <div data-testid="value">{String(value.x)}</div>;
    }
    render(<View />);
    flush();
    expect(screen.getByTestId("value").textContent).toBe("NaN");
    await act(async () => {
      app.changed = true;
    });
    expect(screen.getByTestId("value").textContent).toBe("null");
    expect(renders).toHaveBeenCalledTimes(2);
  });

  it("re-renders when a selected value changes from a plain object to a Set", async () => {
    const app = store({ changed: false });
    function View() {
      const value = useJods<any, any>(app, (s) =>
        s.changed ? new Set([1, 2]) : {}
      );
      return (
        <div data-testid="value">
          {value instanceof Set ? [...value].join(",") : "Obj"}
        </div>
      );
    }
    render(<View />);
    flush();
    expect(screen.getByTestId("value").textContent).toBe("Obj");
    await act(async () => {
      app.changed = true;
    });
    expect(screen.getByTestId("value").textContent).toBe("1,2");
  });

  it("re-renders when a Set nested inside a selected object changes", async () => {
    const app = store({ ids: ["a"], other: 0 });
    const renders = vi.fn();
    function View() {
      renders();
      const value = useJods(app, (s) => ({ set: new Set(s.ids) }));
      return <div data-testid="value">{[...value.set].join(",")}</div>;
    }
    render(<View />);
    flush();
    expect(screen.getByTestId("value").textContent).toBe("a");

    renders.mockClear();
    await act(async () => {
      app.other = 1;
    });
    expect(renders).not.toHaveBeenCalled();

    await act(async () => {
      app.ids.push("b");
    });
    expect(screen.getByTestId("value").textContent).toBe("a,b");

    await act(async () => {
      app.ids[1] = "c";
    });
    expect(screen.getByTestId("value").textContent).toBe("a,c");
  });

  it("compares selected Date, Map, RegExp, array and circular values structurally", async () => {
    const app = store({ step: 0, other: 0 });
    const renders = vi.fn();
    function View() {
      renders();
      const value = useJods(app, (s) => {
        const out: any = {
          date: new Date(s.step >= 1 ? 2000 : 1000),
          map: new Map([["k", { n: s.step >= 2 ? 2 : 1 }]]),
          re: s.step >= 3 ? /b/g : /a/g,
          list: s.step >= 4 ? { 0: 1 } : [1],
        };
        out.self = out;
        return out;
      });
      return (
        <div data-testid="value">
          {[
            value.date.getTime(),
            value.map.get("k").n,
            String(value.re),
            Array.isArray(value.list) ? "array" : "object",
          ].join("|")}
        </div>
      );
    }
    render(<View />);
    renders.mockClear();
    await act(async () => {
      app.other++;
    });
    expect(renders).not.toHaveBeenCalled();

    const expected = [
      "2000|1|/a/g|array",
      "2000|2|/a/g|array",
      "2000|2|/b/g|array",
      "2000|2|/b/g|object",
    ];
    for (let i = 0; i < expected.length; i++) {
      await act(async () => {
        app.step++;
      });
      expect(screen.getByTestId("value").textContent).toBe(expected[i]);
    }
  });

  it("catches nested in-place writes between render and subscribe without a selector", () => {
    const app = store({ items: [1], user: { name: "a" } });
    function Reader() {
      const state = useJods(app);
      return (
        <div data-testid="nested">
          {state.items.join(",") + ":" + state.user.name}
        </div>
      );
    }
    function Mutator() {
      useLayoutEffect(() => {
        app.items.push(2);
        app.user.name = "b";
      }, []);
      return null;
    }
    render(
      <>
        <Reader />
        <Mutator />
      </>
    );
    flush();
    expect(screen.getByTestId("nested").textContent).toBe("1,2:b");
  });
});

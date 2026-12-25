/**
 * Selector / isEqual parity tests for the Preact useJods hook.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { h } from "preact";
import { render, screen, cleanup, act } from "@testing-library/preact";
import { useJods } from "../../../frameworks/preact/useJodsPreact";
import { store, StoreState } from "../../../core/store";
import { resetBatchState } from "../../../test/engineTestUtils";

interface AppState extends StoreState {
  count: number;
  name: string;
  other: number;
  items: { id: number; label: string }[];
  user: { name: string };
}

const seed = (): AppState => ({
  count: 0,
  name: "Ada",
  other: 0,
  items: [],
  user: { name: "Ada" },
});

describe("useJodsPreact selector", () => {
  beforeEach(() => {
    resetBatchState();
  });

  afterEach(() => {
    cleanup();
    resetBatchState();
  });

  it("skips re-renders when an unrelated key changes", async () => {
    const app = store<AppState>(seed());
    const renders = vi.fn();

    function CountOnly() {
      renders();
      const count = useJods(app, (s) => s.count);
      return h("div", { "data-testid": "count" }, String(count));
    }

    render(h(CountOnly, null));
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
      ...seed(),
      count: 1,
      items: [{ id: 1, label: "a" }],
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
      return h(
        "div",
        { "data-testid": "items" },
        items.map((i) => i.label).join(",")
      );
    }

    render(h(ItemsView, null));
    renders.mockClear();

    await act(async () => {
      app.name = "changed";
    });
    expect(renders).not.toHaveBeenCalled();

    await act(async () => {
      app.items = [
        { id: 1, label: "a" },
        { id: 2, label: "b" },
      ];
    });
    expect(renders).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("items").textContent).toBe("a,b");
  });

  it("updates when a dynamic selector closure captures a new prop", async () => {
    const app = store<AppState>({
      ...seed(),
      items: [
        { id: 1, label: "one" },
        { id: 2, label: "two" },
      ],
    });

    function ItemLabel({ id }: { id: number }) {
      const label = useJods(
        app,
        (s) => s.items.find((item) => item.id === id)?.label
      );
      return h("div", { "data-testid": "label" }, label ?? "");
    }

    const { rerender } = render(h(ItemLabel, { id: 1 }));
    expect(screen.getByTestId("label").textContent).toBe("one");

    rerender(h(ItemLabel, { id: 2 }));
    expect(screen.getByTestId("label").textContent).toBe("two");
  });

  it("stays backwards-compatible without a selector", async () => {
    const app = store<AppState>(seed());
    const renders = vi.fn();

    function Full() {
      renders();
      const state = useJods(app);
      return h("div", {}, [
        h("span", { "data-testid": "count" }, String(state.count)),
        h("span", { "data-testid": "name" }, state.name),
      ]);
    }

    render(h(Full, null));
    expect(screen.getByTestId("count").textContent).toBe("0");

    renders.mockClear();
    await act(async () => {
      app.name = "Grace";
    });
    expect(renders).toHaveBeenCalled();
    expect(screen.getByTestId("name").textContent).toBe("Grace");
  });

  it("infers selected and full-state types", () => {
    const app = store<AppState>(seed());

    function TypeProbe() {
      // Assignability is checked by `pnpm type-check`.
      const full: AppState = useJods(app);
      const count: number = useJods(app, (s) => s.count);
      return h("div", {}, `${full.name}:${count}`);
    }

    render(h(TypeProbe, null));
  });

  it("re-renders when a selected array is mutated in place", async () => {
    const app = store<AppState>({
      ...seed(),
      items: [{ id: 1, label: "a" }],
    });

    function ItemsView() {
      const items = useJods(app, (s) => s.items);
      return h(
        "div",
        { "data-testid": "items" },
        items.map((i) => i.label).join(",")
      );
    }

    render(h(ItemsView, null));
    expect(screen.getByTestId("items").textContent).toBe("a");

    await act(async () => {
      app.items.push({ id: 2, label: "b" });
    });
    expect(screen.getByTestId("items").textContent).toBe("a,b");
  });

  it("re-renders when a selected object is mutated in place", async () => {
    const app = store<AppState>(seed());

    function UserView() {
      const user = useJods(app, (s) => s.user);
      return h("div", { "data-testid": "user" }, user.name);
    }

    render(h(UserView, null));
    expect(screen.getByTestId("user").textContent).toBe("Ada");

    await act(async () => {
      app.user.name = "Grace";
    });
    expect(screen.getByTestId("user").textContent).toBe("Grace");
  });

  it("skips re-renders for nested selectors when an unrelated key changes", async () => {
    const app = store<AppState>({
      ...seed(),
      items: [{ id: 1, label: "a" }],
    });
    const renders = vi.fn();

    function ItemsView() {
      renders();
      const items = useJods(app, (s) => s.items);
      return h("div", { "data-testid": "len" }, String(items.length));
    }

    render(h(ItemsView, null));
    renders.mockClear();

    await act(async () => {
      app.other = 2;
    });
    expect(renders).not.toHaveBeenCalled();
    expect(screen.getByTestId("len").textContent).toBe("1");
  });

  it("does not re-subscribe or loop when a parent re-renders an inline selector", async () => {
    const app = store<AppState>({ ...seed(), count: 1 });
    const renders = vi.fn();

    function Slice({ tick }: { tick: number }) {
      renders();
      const slice = useJods(app, (s) => ({ count: s.count }));
      return h("div", { "data-testid": "count" }, `${slice.count}:${tick}`);
    }

    const { rerender } = render(h(Slice, { tick: 0 }));
    expect(screen.getByTestId("count").textContent).toBe("1:0");
    renders.mockClear();

    rerender(h(Slice, { tick: 1 }));
    expect(screen.getByTestId("count").textContent).toBe("1:1");
    expect(renders).toHaveBeenCalledTimes(1);

    await act(async () => {
      app.count = 4;
    });
    expect(screen.getByTestId("count").textContent).toBe("4:1");
    expect(renders.mock.calls.length).toBeLessThan(5);
  });

  it("does not loop on an inline object selector", async () => {
    const app = store<AppState>({ ...seed(), count: 1 });
    const renders = vi.fn();

    function Slice() {
      renders();
      const slice = useJods(app, (s) => ({ count: s.count }));
      return h("div", { "data-testid": "count" }, String(slice.count));
    }

    render(h(Slice, null));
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
      return h("div", {}, [
        h(
          "span",
          { "data-testid": "date" },
          when instanceof Date ? String(when.getTime()) : "bad"
        ),
        h(
          "span",
          { "data-testid": "set" },
          ids instanceof Set ? [...ids].join(",") : "bad"
        ),
      ]);
    }

    render(h(Stamp, null));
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
      return h("div", { "data-testid": "nan" }, Number.isNaN(v) ? "nan" : String(v));
    }

    render(h(NanView, null));
    expect(screen.getByTestId("nan").textContent).toBe("nan");
    const mounted = renders.mock.calls.length;
    renders.mockClear();

    await act(async () => {
      app.other = 1;
    });
    expect(renders).not.toHaveBeenCalled();
    expect(screen.getByTestId("nan").textContent).toBe("nan");
    expect(mounted).toBe(1);
  });
});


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
  items: { id: number; label: string }[];
}

describe("useJodsPreact selector", () => {
  beforeEach(() => {
    resetBatchState();
  });

  afterEach(() => {
    cleanup();
    resetBatchState();
  });

  it("skips re-renders when an unrelated key changes", async () => {
    const app = store<AppState>({
      count: 0,
      name: "Ada",
      items: [],
    });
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
      count: 1,
      name: "Ada",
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
      count: 0,
      name: "Ada",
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
    const app = store<AppState>({
      count: 0,
      name: "Ada",
      items: [],
    });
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
    const app = store<AppState>({
      count: 0,
      name: "Ada",
      items: [],
    });

    function TypeProbe() {
      // Assignability is checked by `pnpm type-check`.
      const full: AppState = useJods(app);
      const count: number = useJods(app, (s) => s.count);
      return h("div", {}, `${full.name}:${count}`);
    }

    render(h(TypeProbe, null));
  });
});


/// <reference types="react/jsx-runtime" />
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  render,
  screen,
  cleanup,
  act,
  renderHook,
} from "@testing-library/react";
import { useJods } from "../../../frameworks/react/useJods";
import { store } from "../../../core/store";
import { computed, ComputedValue } from "../../../core/computed";
import * as React from "react";
import { Store } from "../../../core/store";

describe("useJods fine-grained tracking", () => {
  beforeEach(() => {
    cleanup();
  });

  afterEach(() => {
    cleanup();
  });

  it("does not re-render on unrelated top-level key mutation", async () => {
    const appStore = store({ name: "Burt", age: 42, title: "Agent" });
    let renders = 0;

    function NameOnly() {
      const state = useJods(appStore);
      renders++;
      return <div data-testid="name">{state.name}</div>;
    }

    render(<NameOnly />);
    expect(screen.getByTestId("name").textContent).toBe("Burt");
    const afterMount = renders;

    await act(async () => {
      appStore.age = 43;
    });
    expect(renders).toBe(afterMount);

    await act(async () => {
      appStore.name = "Michael";
    });
    expect(renders).toBeGreaterThan(afterMount);
    expect(screen.getByTestId("name").textContent).toBe("Michael");
  });

  it("tracks nested keys: unrelated nested mutation skips re-render", async () => {
    const appStore = store({
      user: { name: "Burt", age: 42 },
      meta: { version: 1 },
    });
    let renders = 0;

    function UserName() {
      const state = useJods(appStore);
      renders++;
      return <div data-testid="name">{state.user.name}</div>;
    }

    render(<UserName />);
    const afterMount = renders;

    await act(async () => {
      appStore.user.age = 43;
    });
    expect(renders).toBe(afterMount);

    await act(async () => {
      appStore.meta.version = 2;
    });
    expect(renders).toBe(afterMount);

    await act(async () => {
      appStore.user.name = "Michael";
    });
    expect(renders).toBeGreaterThan(afterMount);
    expect(screen.getByTestId("name").textContent).toBe("Michael");
  });

  it("computed: unrelated mutation skips; dependency mutation re-renders", async () => {
    interface Profile {
      firstName: string;
      lastName: string;
      age: number;
      fullName?: ComputedValue<string>;
    }

    const appStore = store<Profile>({
      firstName: "Burt",
      lastName: "Macklin",
      age: 42,
      fullName: computed(function (this: Profile) {
        return `${this.firstName} ${this.lastName}`;
      }),
    });

    let renders = 0;

    function FullNameView() {
      const state = useJods(appStore);
      renders++;
      return <div data-testid="full">{String(state.fullName)}</div>;
    }

    render(<FullNameView />);
    expect(screen.getByTestId("full").textContent).toBe("Burt Macklin");
    const afterMount = renders;

    await act(async () => {
      appStore.age = 99;
    });
    expect(renders).toBe(afterMount);

    await act(async () => {
      appStore.firstName = "Michael";
    });
    expect(renders).toBeGreaterThan(afterMount);
    expect(screen.getByTestId("full").textContent).toBe("Michael Macklin");
  });

  it("array .map() reading item.title ignores completed mutations", async () => {
    interface Todo {
      id: number;
      title: string;
      completed: boolean;
    }
    const appStore = store({
      todos: [
        { id: 1, title: "Write reports", completed: false },
        { id: 2, title: "Stakeout", completed: false },
      ] as Todo[],
    });

    let renders = 0;

    function TodoTitles() {
      const state = useJods(appStore);
      renders++;
      return (
        <ul data-testid="list">
          {state.todos.map((t) => (
            <li key={t.id} data-testid={`t-${t.id}`}>
              {t.title}
            </li>
          ))}
        </ul>
      );
    }

    render(<TodoTitles />);
    const afterMount = renders;

    await act(async () => {
      appStore.todos[0].completed = true;
    });
    expect(renders).toBe(afterMount);

    await act(async () => {
      appStore.todos[0].title = "Write better reports";
    });
    expect(renders).toBeGreaterThan(afterMount);
    expect(screen.getByTestId("t-1").textContent).toBe("Write better reports");

    const afterTitle = renders;
    await act(async () => {
      appStore.todos = [
        ...appStore.todos,
        { id: 3, title: "Coffee", completed: false },
      ];
    });
    expect(renders).toBeGreaterThan(afterTitle);
    expect(screen.getByTestId("t-3").textContent).toBe("Coffee");

    const afterPush = renders;
    await act(async () => {
      appStore.todos = appStore.todos.filter((t) => t.id !== 2);
    });
    expect(renders).toBeGreaterThan(afterPush);
    expect(screen.queryByTestId("t-2")).toBeNull();
  });

  it("Object.keys / spread re-renders when keys are added or deleted", async () => {
    const appStore = store<Record<string, number>>({ a: 1, b: 2 });
    let keyRenders = 0;
    let spreadRenders = 0;

    function KeysView() {
      const state = useJods(appStore);
      keyRenders++;
      return <div data-testid="keys">{Object.keys(state).sort().join(",")}</div>;
    }

    function SpreadView() {
      const state = useJods(appStore);
      spreadRenders++;
      const copy = { ...state };
      return (
        <div data-testid="spread">{Object.keys(copy).sort().join(",")}</div>
      );
    }

    render(
      <>
        <KeysView />
        <SpreadView />
      </>
    );
    expect(screen.getByTestId("keys").textContent).toBe("a,b");
    const afterMountKeys = keyRenders;
    const afterMountSpread = spreadRenders;

    await act(async () => {
      appStore.a = 99;
    });
    // Value change of existing key: Object.keys unchanged → no keys re-render.
    // Spread also reads values via get, so value change SHOULD re-render spread.
    expect(keyRenders).toBe(afterMountKeys);
    expect(spreadRenders).toBeGreaterThan(afterMountSpread);

    const afterValueSpread = spreadRenders;
    await act(async () => {
      appStore.c = 3;
    });
    expect(keyRenders).toBeGreaterThan(afterMountKeys);
    expect(spreadRenders).toBeGreaterThan(afterValueSpread);
    expect(screen.getByTestId("keys").textContent).toBe("a,b,c");

    const afterAddKeys = keyRenders;
    await act(async () => {
      delete (appStore as { b?: number }).b;
    });
    expect(keyRenders).toBeGreaterThan(afterAddKeys);
    expect(screen.getByTestId("keys").textContent).toBe("a,c");
  });

  it("re-tracks dynamic conditional dependencies each render", async () => {
    const appStore = store({ show: false, detail: "secret", other: 0 });
    let renders = 0;

    function Conditional() {
      const state = useJods(appStore);
      renders++;
      return (
        <div data-testid="out">
          {state.show ? state.detail : "hidden"}
        </div>
      );
    }

    render(<Conditional />);
    const afterMount = renders;

    // detail is not read while show is false
    await act(async () => {
      appStore.detail = "updated";
    });
    expect(renders).toBe(afterMount);
    expect(screen.getByTestId("out").textContent).toBe("hidden");

    await act(async () => {
      appStore.show = true;
    });
    expect(screen.getByTestId("out").textContent).toBe("updated");
    const afterShow = renders;

    await act(async () => {
      appStore.other = 1;
    });
    expect(renders).toBe(afterShow);

    await act(async () => {
      appStore.detail = "visible now";
    });
    expect(renders).toBeGreaterThan(afterShow);
    expect(screen.getByTestId("out").textContent).toBe("visible now");
  });

  it("switches cleanly when the store prop changes", async () => {
    const storeA = store({ label: "A" });
    const storeB = store({ label: "B" });

    function Viewer({
      s,
    }: {
      s: { label: string } & Store<{ label: string }>;
    }) {
      const state = useJods(s);
      return <div data-testid="label">{state.label}</div>;
    }

    const { rerender } = render(<Viewer s={storeA} />);
    expect(screen.getByTestId("label").textContent).toBe("A");

    rerender(<Viewer s={storeB} />);
    expect(screen.getByTestId("label").textContent).toBe("B");

    await act(async () => {
      storeA.label = "A2";
    });
    expect(screen.getByTestId("label").textContent).toBe("B");

    await act(async () => {
      storeB.label = "B2";
    });
    expect(screen.getByTestId("label").textContent).toBe("B2");
  });

  it("is safe under React StrictMode double-render", async () => {
    const appStore = store({ count: 0, other: 0 });
    let renders = 0;

    function Counter() {
      const state = useJods(appStore);
      renders++;
      return <div data-testid="count">{state.count}</div>;
    }

    render(
      <React.StrictMode>
        <Counter />
      </React.StrictMode>
    );

    expect(screen.getByTestId("count").textContent).toBe("0");
    // StrictMode may double-invoke render in development
    expect(renders).toBeGreaterThanOrEqual(1);
    const afterMount = renders;

    await act(async () => {
      appStore.other = 1;
    });
    expect(renders).toBe(afterMount);

    await act(async () => {
      appStore.count = 1;
    });
    expect(renders).toBeGreaterThan(afterMount);
    expect(screen.getByTestId("count").textContent).toBe("1");
  });

  it("does not miss mutations between render and subscribe commit", async () => {
    const appStore = store({ count: 0 });

    const { result } = renderHook(() => useJods(appStore));
    expect(result.current.count).toBe(0);

    await act(async () => {
      appStore.count = 5;
    });
    expect(result.current.count).toBe(5);

    // Synchronous mutation inside act still visible
    await act(async () => {
      appStore.count = 7;
      appStore.count = 9;
    });
    expect(result.current.count).toBe(9);
  });

  it("zero-read fallback: still re-renders on any store change", async () => {
    const appStore = store({ a: 1, b: 2 });
    let renders = 0;

    function TriggerOnly() {
      useJods(appStore);
      renders++;
      return <div data-testid="tick">{renders}</div>;
    }

    render(<TriggerOnly />);
    const afterMount = renders;

    await act(async () => {
      appStore.a = 2;
    });
    expect(renders).toBeGreaterThan(afterMount);

    const afterA = renders;
    await act(async () => {
      appStore.b = 3;
    });
    expect(renders).toBeGreaterThan(afterA);
  });

  it("50 siblings × 100 updates to one slice only re-renders that slice", async () => {
    const N = 50;
    const UPDATES = 100;
    const appStore = store({
      slices: Object.fromEntries(
        Array.from({ length: N }, (_, i) => [String(i), 0])
      ),
    });

    const renders: Record<number, number> = {};
    for (let i = 0; i < N; i++) renders[i] = 0;

    function Slice({ id }: { id: number }) {
      const state = useJods(appStore);
      renders[id]++;
      return (
        <div data-testid={`s-${id}`}>
          {(state.slices as Record<string, number>)[String(id)]}
        </div>
      );
    }

    function App() {
      return (
        <>
          {Array.from({ length: N }, (_, i) => (
            <Slice key={i} id={i} />
          ))}
        </>
      );
    }

    render(<App />);
    const afterMount = { ...renders };

    for (let u = 0; u < UPDATES; u++) {
      await act(async () => {
        const slices = appStore.slices as Record<string, number>;
        appStore.slices = {
          ...slices,
          "0": slices["0"] + 1,
        };
      });
    }

    expect(renders[0] - afterMount[0]).toBe(UPDATES);
    expect(renders[1] - afterMount[1]).toBe(0);
    expect(renders[49] - afterMount[49]).toBe(0);

    const sum = (o: Record<number, number>) =>
      Object.values(o).reduce((a, b) => a + b, 0);
    const during = sum(renders) - sum(afterMount);
    // Keep the comparison number visible in test output for the dream report.
    expect({
      mode: "per-update-act",
      phase: "after",
      siblings: N,
      updates: UPDATES,
      rendersDuringUpdates: during,
      slice0During: renders[0] - afterMount[0],
      slice1During: renders[1] - afterMount[1],
      beforePerUpdateTotal: 5000,
    }).toMatchObject({
      rendersDuringUpdates: UPDATES,
      slice0During: UPDATES,
      slice1During: 0,
    });
  });
});

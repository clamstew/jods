/// <reference types="react/jsx-runtime" />
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, act, fireEvent } from "@testing-library/react";
import { useJods } from "../../../frameworks/react/useJods";
import { store } from "../../../core/store";
import * as React from "react";

describe("useJods critic regressions", () => {
  beforeEach(() => cleanup());
  afterEach(() => cleanup());

  it("1: held nested object re-renders when nested field changes in place", async () => {
    const s: any = store({ user: { name: "Ann" }, t: 0 });
    function P() {
      const st: any = useJods(s);
      const [held, setHeld] = React.useState<any>(null);
      return (
        <div>
          {st.t}
          <button data-testid="b" onClick={() => setHeld(st.user)}>
            x
          </button>
          {held ? <div data-testid="h">{held.name}</div> : null}
        </div>
      );
    }
    render(<P />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("b"));
    });
    expect(screen.getByTestId("h").textContent).toBe("Ann");

    await act(async () => {
      s.user.name = "Bob";
    });
    expect(screen.getByTestId("h").textContent).toBe("Bob");
  });

  it("2: Date/Map in-place mutation then unread-key bump updates display", async () => {
    const s: any = store({
      d: new Date(1000),
      m: new Map([["a", 1]]),
      tick: 0,
    });
    function P() {
      const st: any = useJods(s);
      return (
        <div data-testid="d">
          {st.d.getTime() + "/" + st.m.get("a")}
        </div>
      );
    }
    render(<P />);
    expect(screen.getByTestId("d").textContent).toBe("1000/1");

    await act(async () => {
      s.d = new Date(5000);
    });
    expect(screen.getByTestId("d").textContent).toBe("5000/1");

    await act(async () => {
      s.d.setTime(7000);
      s.tick = 1;
    });
    expect(screen.getByTestId("d").textContent).toBe("7000/1");

    await act(async () => {
      s.m.set("a", 2);
      s.tick = 2;
    });
    expect(screen.getByTestId("d").textContent).toBe("7000/2");
  });

  it("3: effect-only reads of store fields stay reactive", async () => {
    const s: any = store({ count: 0, label: "L" });
    function C() {
      const st = useJods(s);
      const [local, setLocal] = React.useState(-1);
      React.useEffect(() => {
        setLocal(st.count);
      });
      return (
        <span data-testid="v">
          {st.label}|{local}
        </span>
      );
    }
    render(<C />);
    expect(screen.getByTestId("v").textContent).toBe("L|0");

    await act(async () => {
      s.count = 5;
    });
    expect(screen.getByTestId("v").textContent).toBe("L|5");

    await act(async () => {
      s.label = "M";
    });
    expect(screen.getByTestId("v").textContent).toBe("M|5");

    await act(async () => {
      s.count = 6;
    });
    expect(screen.getByTestId("v").textContent).toBe("M|6");
  });

  it("3b: useLayoutEffect-only reads stay reactive", async () => {
    const s: any = store({ count: 0, label: "L" });
    function C() {
      const st = useJods(s);
      const [local, setLocal] = React.useState(-1);
      React.useLayoutEffect(() => {
        setLocal(st.count);
      });
      return (
        <span data-testid="v">
          {st.label}|{local}
        </span>
      );
    }
    render(<C />);
    await act(async () => {
      s.count = 5;
    });
    expect(screen.getByTestId("v").textContent).toBe("L|5");
  });

  it("4: nested object is structuredClone-able and identity-stable across renders", async () => {
    const s: any = store({ user: { name: "Ann" }, t: 0 });
    const identities: any[] = [];
    function P() {
      const st: any = useJods(s);
      identities.push(st.user);
      const cloned = structuredClone(st.user);
      return (
        <div>
          <span data-testid="n">{st.user.name}</span>
          <span data-testid="c">{cloned.name}</span>
          <span data-testid="t">{st.t}</span>
        </div>
      );
    }
    const { rerender } = render(<P />);
    expect(screen.getByTestId("n").textContent).toBe("Ann");
    expect(screen.getByTestId("c").textContent).toBe("Ann");

    await act(async () => {
      s.t = 1;
    });
    rerender(<P />);
    expect(identities.length).toBeGreaterThanOrEqual(2);
    expect(identities[identities.length - 1]).toBe(identities[0]);
  });

  it("5a: click handler reads current top-level value after skipped notification", async () => {
    const s: any = store({ count: 0, label: "L" });
    function C() {
      const st: any = useJods(s);
      const [local, setLocal] = React.useState(-1);
      return (
        <span>
          <span data-testid="v">
            {st.label}|{local}
          </span>
          <button
            data-testid="b"
            onClick={() => setLocal(st.count)}
          >
            go
          </button>
        </span>
      );
    }
    render(<C />);
    await act(async () => {
      s.count = 5;
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId("b"));
    });
    expect(screen.getByTestId("v").textContent).toBe("L|5");
  });

  it("5b: click handler sees replaced nested object field", async () => {
    const s: any = store({ obj: { k: 2 }, label: "L" });
    function C() {
      const st: any = useJods(s);
      const [local, setLocal] = React.useState(-1);
      return (
        <span>
          <span data-testid="v">
            {st.label}|{local}
          </span>
          <button
            data-testid="b"
            onClick={() => setLocal(st.obj.k)}
          >
            go
          </button>
        </span>
      );
    }
    render(<C />);
    await act(async () => {
      s.obj = { k: 3 };
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId("b"));
    });
    expect(screen.getByTestId("v").textContent).toBe("L|3");
  });

  it("5c: form onSubmit reads current draft after skipped notification", async () => {
    const s: any = store({ draft: "hello", label: "L" });
    let submitted = "";
    function Form() {
      const st: any = useJods(s);
      return (
        <form
          data-testid="f"
          onSubmit={(e) => {
            e.preventDefault();
            submitted = st.draft;
          }}
        >
          <span data-testid="l">{st.label}</span>
          <button type="submit">send</button>
        </form>
      );
    }
    render(<Form />);
    await act(async () => {
      s.draft = "world";
    });
    await act(async () => {
      fireEvent.submit(screen.getByTestId("f"));
    });
    expect(submitted).toBe("world");
  });
});

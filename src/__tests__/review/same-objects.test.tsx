// useJods() gives the same objects until something that was read has changed
import { act, render } from "@testing-library/react";
import { h as el, render as draw } from "preact";
import { useEffect as effect, useState as state } from "preact/hooks";
import { act as flushPreact } from "preact/test-utils";
import React, { memo, startTransition, StrictMode, Suspense, useEffect, useMemo, useState } from "react";
import { describe, expect, it } from "vitest";
import { useJods as usePreact } from "../../frameworks/preact/useJodsPreact";
import { useJods } from "../../frameworks/react/useJods";
import { store } from "../../index";

const data = (): any => store({ rows: [{ id: 1, t: "a", done: false }, { id: 2, t: "b", done: false }], user: { name: "x" }, n: 0 });

describe("useJods() and [rows]", () => {
  it.each([false, true])("an effect that sets state runs once for each change (StrictMode: %s)", async (strict) => {
    const s = data(), W = strict ? StrictMode : React.Fragment;
    let renders = 0, memos = 0;
    const List = () => {
      renders++;
      const { rows } = useJods(s) as any, [open, set] = useState<any[]>([]);
      useEffect(() => { if (renders < 50) set(rows.filter((r: any) => !r.done)); }, [rows]);
      const text = useMemo(() => (memos++, rows.map((r: any) => r.t + r.done).join()), [rows]);
      return <p>{open.length} {text}</p>;
    };
    const { container } = render(<W><List /></W>);
    expect(renders).toBeLessThan(9);
    await act(async () => { s.rows[0].done = true; });
    expect(container.textContent).toBe("1 atrue,bfalse");
    const before = memos;
    await act(async () => { s.user.name = "y"; });
    expect([renders < 20, memos]).toEqual([true, before]);
  });

  it("a child in memo that did not draw again with its parent still follows what it has read", async () => {
    const s = data();
    let set: any, draws = 0;
    const Child = memo(({ rows }: any) => (draws++, <b>{rows.map((r: any) => r.t).join()}</b>));
    const App = () => { const [n, go] = useState(0); set = go; const { rows } = useJods(s) as any; return <>{n}<Child rows={rows} /></>; };
    const { container } = render(<App />);
    for (let i = 1; i < 4; i++) await act(async () => { set(i); });
    expect([draws, container.textContent]).toEqual([1, "3a,b"]);
    await act(async () => { s.rows[1].t = "new"; });
    expect([draws, container.textContent]).toEqual([2, "3a,new"]);
    await act(async () => { set(9); });
    await act(async () => { s.rows.push({ id: 3, t: "c" }); });
    expect([draws, container.textContent]).toEqual([3, "9a,new,c"]);
  });

  it("what is written between two drawings, or while one waits, is seen", async () => {
    const s = data();
    let set: any, ready: any;
    const wait = new Promise<void>((done) => (ready = done));
    let open = false;
    const Late = ({ on }: any) => { if (on && !open) throw wait; return <i>{on ? "late" : ""}</i>; };
    const Child = memo(({ user }: any) => <b>{user.name}</b>);
    const App = () => { const [on, go] = useState(false); set = go; const st = useJods(s) as any; return <>{st.n}<Child user={st.user} /><Late on={on} /></>; };
    const { container } = render(<Suspense fallback="…"><App /></Suspense>);
    await act(async () => { startTransition(() => set(true)); });
    await act(async () => { s.user.name = "y"; });
    expect(container.textContent).toBe("0y");
    await act(async () => { open = true; ready(); await wait; });
    expect(container.textContent).toBe("0ylate");
    await act(async () => { s.user.name = "z"; s.n++; });
    expect(container.textContent).toBe("1zlate");
  });

  it("what was read does not grow with each drawing", async () => {
    const s = data();
    for (let i = 3; i < 400; i++) s.rows.push({ id: i, t: "r" + i, done: false });
    let set: any, first: any;
    const App = () => { const [n, go] = useState(0); set = go; const st = useJods(s) as any; first ||= st.rows; return <p>{n}{st.rows === first ? "same" : "new"}{st.rows.map((r: any) => r.t).length}</p>; };
    const { container } = render(<App />);
    const list: any[][] = [], push = Array.prototype.push;
    Array.prototype.push = function (...a: any[]) { if (a.length === 3 && a[0]?.o && !list.includes(this)) push.call(list, this); return push.apply(this, a); };
    try { for (let i = 1; i < 30; i++) act(() => { set(i); }); } finally { Array.prototype.push = push; }
    expect(container.textContent).toBe("29same399");
    expect(Math.max(...list.map((l) => l.length))).toBeLessThan(6000);
  });

  it("what only an effect reads: with a selector it runs after a change of that", async () => {
    const s = data();
    const App = () => {
      const rows = useJods(s, (x: any) => x.rows) as any[], [open, set] = useState(0);
      useEffect(() => set(rows.filter((r) => !r.done).length), [rows]);
      return <p>{open}</p>;
    };
    const { container } = render(<App />);
    await act(async () => { s.rows[0].done = true; });
    expect(container.textContent).toBe("1");
  });

  it("an effect that changes what its component reads: with a selector it runs once for each change", async () => {
    const s = data();
    let runs = 0;
    const App = () => {
      const { n } = useJods(s) as any, rows = useJods(s, (x: any) => x.rows) as any[];
      useEffect(() => { if (runs++ < 20) s.n++; }, [rows]);
      return <p>{n} {rows.length}</p>;
    };
    const { container } = render(<App />);
    await act(async () => {});
    expect([runs, container.textContent]).toEqual([1, "1 2"]);
    await act(async () => { s.rows.pop(); });
    expect([runs, container.textContent]).toEqual([2, "2 1"]);
  });

  it("Preact: an effect that sets state runs once for each change", async () => {
    const s = data(), root = document.createElement("div");
    let renders = 0;
    const List = () => {
      renders++;
      const { rows } = usePreact(s) as any, [open, set] = state<any[]>([]);
      effect(() => { if (renders < 50) set(rows.filter((r: any) => !r.done)); }, [rows]);
      return el("p", null, open.length, rows.map((r: any) => r.t + (r.done ? "!" : "")).join());
    };
    // Preact runs useEffect after paint: rAF, or a 35 ms timeout, then another turn. A 50 ms wait lost that race under load.
    await flushPreact(() => { draw(el(List, null), root); });
    expect([renders, root.textContent]).toEqual([2, "2a,b"]);
    await flushPreact(() => { s.rows[0].done = true; });
    expect([renders, root.textContent]).toEqual([4, "1a!,b"]);
    draw(null, root);
  });
});

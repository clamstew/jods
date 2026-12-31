// Review of 7.0: probes for React
import React, { act, memo, startTransition, useEffect, useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { computed, store } from "../../index";
import { useJods } from "../../frameworks/react/useJods";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const roots: (() => void)[] = [];
afterEach(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true; roots.splice(0).forEach((end) => end()); });
async function show(ui: React.ReactElement) {
  const el = document.body.appendChild(document.createElement("div"));
  const root = createRoot(el);
  roots.push(() => (act(() => root.unmount()), el.remove()));
  await act(async () => root.render(ui));
  return el;
}
const soon = (ms = 30) => new Promise((done) => setTimeout(done, ms));
const busy = (ms: number) => { const end = performance.now() + ms; while (performance.now() < end); };

describe("React", () => {
  it("H3: a key that is read for the first time in a transition, and written before it is on the page", async () => {
    const s = store({ a: "a1", b: "b1" });
    let drawn = 0, go!: (x: string) => void;
    const View = ({ k }: { k: string }) => { const st: any = useJods(s); drawn = k === "b" ? 1 : 0; return <b>{st[k]}</b>; };
    const Slow = ({ k }: { k: string }) => { busy(k === "b" ? 8 : 0); return null; };
    function App() {
      const [k, set] = useState("a");
      go = set;
      return <><View k={k} />{Array.from({ length: 12 }, (_, i) => <Slow key={i} k={k} />)}</>;
    }
    const el = await show(<App />);
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = false;
    let wrote = "";
    startTransition(() => go("b"));
    for (let i = 0; i < 200 && !wrote; i++) {
      await soon(0);
      if (drawn && el.textContent === "a1") { s.b = "b2"; wrote = "between"; }
      else if (el.textContent !== "a1") wrote = "late";
    }
    expect(wrote).toBe("between");
    await soon(300);
    expect(el.textContent).toBe("b2");
  });

  it("H4: two that appear in a transition, and a write between them: no moment with two different values on the page", async () => {
    const s = store({ n: 1 });
    let drawn = 0, go!: (x: boolean) => void;
    const seen: string[] = [];
    const View = () => { const st = useJods(s); drawn++; busy(8); return <b>{st.n} </b>; };
    function App() {
      const [on, set] = useState(false);
      go = set;
      useLayoutEffect(() => { seen.push(el?.textContent ?? ""); });
      return <>{on && Array.from({ length: 12 }, (_, i) => <View key={i} />)}</>;
    }
    let el: any;
    el = await show(<App />);
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = false;
    let wrote = "";
    startTransition(() => go(true));
    for (let i = 0; i < 400 && !wrote; i++) {
      await soon(0);
      if (drawn > 1 && drawn < 11 && !el.textContent) { s.n = 2; wrote = "between"; }
      else if (el.textContent) wrote = "late";
    }
    expect(wrote).toBe("between");
    await soon(300);
    expect(el.textContent.trim().split(" ").every((x: string) => x === "2")).toBe(true);
    expect(seen.filter((x) => new Set(x.trim().split(" ")).size > 1)).toEqual([]);
  });

  it("H7: a selector with a computed value that reads another store", async () => {
    const prices = store({ nut: 2 });
    const cart = store({ n: 3, total: computed((): number => cart.n * prices.nut) });
    const View = () => <b>{useJods(cart, (s) => s.total)}</b>;
    const All = () => <i>{useJods(cart).total}</i>;
    const el = await show(<><View /> <All /></>);
    expect(el.textContent).toBe("6 6");
    await act(async () => { prices.nut = 5; });
    expect(el.querySelector("i")!.textContent).toBe("15");
    expect(el.querySelector("b")!.textContent).toBe("15");
  });

  it("H8: a selector with a computed value inside of an object", async () => {
    const s = store({ user: { first: "Pip", hi: computed((): string => "Hi " + s.user.first) } });
    const seen: any[] = [];
    const View = () => { const v = useJods(s, (x) => x.user.hi); seen.push(typeof v); return <b>{String(v)}</b>; };
    const Whole = () => { const v = useJods(s, (x) => x.user); return <i>{String(v.hi)}</i>; };
    const Plain = () => <u>{useJods(s).user.hi}</u>;
    const el = await show(<><View /><Whole /><Plain /></>);
    expect([el.querySelector("b")!.textContent, el.querySelector("i")!.textContent, el.querySelector("u")!.textContent]).toEqual(["Hi Pip", "Hi Pip", "Hi Pip"]);
  });

  it("H9: a child draws alone and reads another key of a part of the store that it got from its parent", async () => {
    const s = store({ rows: [{ id: 1, title: "one", details: "d1" }] });
    const Row = ({ row }: { row: any }) => {
      const [open, set] = useState(false);
      return <li onClick={() => set(true)}>{row.title}{open && <p>{row.details}</p>}</li>;
    };
    const List = () => <ul>{useJods(s).rows.map((row) => <Row key={row.id} row={row} />)}</ul>;
    const el = await show(<List />);
    await act(async () => { el.querySelector("li")!.click(); });
    expect(el.textContent).toBe("oned1");
    await act(async () => { s.rows[0].details = "d2"; });
    expect(el.textContent).toBe("oned2");
  });

  it("H10: the row that a button got from useJods() is removed, and not another one", async () => {
    const s = store({ rows: [{ id: 1, t: "one" }, { id: 2, t: "two" }, { id: 3, t: "three" }] });
    const List = () => <ul>{useJods(s).rows.map((row) => <li key={row.id} onClick={() => s.rows.splice(s.rows.indexOf(row), 1)}>{row.t} </li>)}</ul>;
    const el = await show(<List />);
    await act(async () => { el.querySelector("li")!.click(); });
    expect(el.textContent).toBe("two three ");
  });

  it("H11: writing to what useJods() returned (the docs: does not update the page)", async () => {
    const s = store({ n: 1, user: { name: "Pip" }, tags: ["a"] });
    const View = () => { const st = useJods(s); return <b onClick={() => { st.n++; st.user.name = "Ash"; st.tags.push("b"); }}>{st.n}{st.user.name}{st.tags.join()}</b>; };
    const el = await show(<View />);
    await act(async () => { el.querySelector("b")!.click(); });
    expect([el.textContent, s.n]).toEqual(["1Pipa", 1]);
  });

  it("H12: a memo child that gets a list which was changed in place (the docs: does not render)", async () => {
    const s = store({ tags: ["a"], other: 1 });
    let child = 0;
    const Tags = memo(({ tags }: { tags: string[] }) => { child++; return <i>{tags.join()}</i>; });
    const View = () => { const st = useJods(s); return <><Tags tags={st.tags} /><u>{st.other}</u></>; };
    const el = await show(<View />);
    const first = child;
    await act(async () => { s.other = 2; });
    const afterOther = child - first;
    await act(async () => { s.tags.push("b"); });
    expect({ text: el.textContent, afterOther, afterPush: child - first - afterOther }).toEqual({ text: "a2", afterOther: 0, afterPush: 0 });
  });

  it("H14: a part of a store in the hook", async () => {
    const s = store({ user: { name: "Pip" } });
    const View = () => <b>{useJods(s.user as any as typeof s).user?.name ?? "x"}</b>;
    let error: any;
    const log = console.error; console.error = () => {};
    try { await show(<View />); } catch (e) { error = e; }
    console.error = log;
    expect(String(error)).toMatch(/store/);
  });
});
void useEffect;

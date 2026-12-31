/** @vitest-environment jsdom */
import React, { Activity, StrictMode, Suspense, act, createContext, memo, startTransition, useContext, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { createPortal } from "react-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { computed, flush, json, onUpdate, store } from "../../index";
import { history } from "../../history";
import { batch } from "../../batch";
import { useJods } from "../../frameworks/react/useJods";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const undo: (() => void)[] = [];
afterEach(() => { for (const f of undo.splice(0)) f(); document.body.innerHTML = ""; });
const show = async (el: React.ReactNode) => {
  const box = document.createElement("div"); document.body.append(box); const root = createRoot(box);
  undo.push(() => act(() => root.unmount()));
  await act(async () => root.render(el));
  return { box, root, text: () => box.textContent, render: (el: React.ReactNode) => act(async () => root.render(el)) };
};
const later = (f: () => unknown) => act(async () => { await f(); });
const listeners = (s: any) => { const e = s[Symbol.for("jods.n")]?.s; return e ? (e.e?.size ?? 0) : 0; };

describe("React, the rest", () => {
  it("StrictMode: one drawing pair for each write, nothing left after it is gone", async () => {
    const s = store({ n: 1, other: 0 }); let draws = 0;
    const C = () => { draws++; return <b>{useJods(s).n}</b>; };
    const p = await show(<StrictMode><C /></StrictMode>); draws = 0;
    await later(() => { s.n = 2; }); expect([p.text(), draws]).toEqual(["2", 2]);
    await later(() => { s.other = 2; }); expect(draws).toBe(2);
    await p.render(<StrictMode>{null}</StrictMode>); await later(() => { s.n = 3; }); expect(draws).toBe(2); expect(listeners(s)).toBe(0);
    await p.render(<StrictMode><C /></StrictMode>); expect(p.text()).toBe("3"); await later(() => { s.n = 4; }); expect(p.text()).toBe("4");
  });
  it("1,000 rows with a selector or an own useJods: only one draws", async () => {
    const s = store({ rows: Array.from({ length: 1000 }, (_, i) => ({ id: "r" + i, text: "t" + i, n: 0 })) }); let draws = 0, lists = 0;
    const Row = memo(({ i }: { i: number }) => { draws++; const { rows } = useJods(s); return <li>{rows[i]!.text}</li>; });
    const List = () => { lists++; const { rows } = useJods(s); return <ul>{Array.from({ length: rows.length }, (_, i) => <Row key={i} i={i} />)}</ul>; };
    const p = await show(<List />); draws = lists = 0;
    await later(() => { s.rows[500]!.text = "new"; }); expect(p.box.querySelectorAll("li")[500]!.textContent).toBe("new"); expect([lists, draws]).toEqual([0, 1]);
  });
  it("parent and child read the same row; the row goes away", async () => {
    const s = store({ rows: [{ id: "a", t: "A" }, { id: "b", t: "B" }] as { id: string; t: string }[] }); const errors: string[] = [];
    const Row = ({ id }: { id: string }) => { const { rows } = useJods(s); const row = rows.find((r) => r.id === id); if (!row) errors.push("gone " + id); return <li>{row?.t}</li>; };
    const List = () => { const { rows } = useJods(s); return <ul>{rows.map((r) => <Row key={r.id} id={r.id} />)}</ul>; };
    const p = await show(<List />); await later(() => { s.rows.splice(0, 1); }); expect(p.text()).toBe("B"); expect(errors).toEqual([]);
    await later(() => { s.rows.length = 0; }); expect(p.text()).toBe(""); expect(errors).toEqual([]);
  });
  it("the same, child first (deeper) and with a selector", async () => {
    const s = store({ rows: [{ id: "a", t: "A" }, { id: "b", t: "B" }] as { id: string; t: string }[] }); const errors: string[] = [];
    const Row = memo(({ id }: { id: string }) => { const t = useJods(s, (x) => { const row = x.rows.find((r) => r.id === id); if (!row) return "gone"; return row.t; }); if (t === "gone") errors.push(id); return <li>{t}</li>; });
    const List = () => { const { rows } = useJods(s); return <ul>{rows.map((r) => <Row key={r.id} id={r.id} />)}</ul>; };
    const p = await show(<List />); await later(() => { s.rows.splice(0, 1); }); expect(p.text()).toBe("B"); expect(errors).toEqual([]);
  });
  it("reads nothing, or only in an effect or handler: no more drawing", async () => {
    const s = store({ n: 1, m: 1 }); let draws = 0; const seen: number[] = [];
    const C = () => { draws++; const st = useJods(s); useEffect(() => { seen.push(st.n); }); return <button onClick={() => seen.push(st.m)}>x</button>; };
    const p = await show(<C />); expect(draws).toBe(1); await later(() => { s.n = 2; }); await later(() => { s.m = 2; }); expect(draws).toBe(1);
    await later(() => p.box.querySelector("button")!.click()); expect(seen).toEqual([1, 2]); await later(() => { s.m = 3; s.n = 3; }); expect(draws).toBe(1);
  });
  it("reads other keys at each drawing", async () => {
    const s = store({ which: "a" as "a" | "b", a: 1, b: 1 }); let draws = 0;
    const C = () => { draws++; const st = useJods(s); return <b>{st[st.which]}</b>; };
    const p = await show(<C />); await later(() => { s.b = 5; }); expect(draws).toBe(1); await later(() => { s.which = "b"; }); expect(p.text()).toBe("5"); draws = 0; await later(() => { s.a = 9; }); expect(draws).toBe(0); await later(() => { s.b = 6; }); expect(p.text()).toBe("6");
  });
  it("own state with keys of the store: it follows the new ones", async () => {
    const s = store({ a: 1, b: 1 }); let set!: (k: "a" | "b") => void;
    const C = () => { const [k, setK] = useState<"a" | "b">("a"); set = setK; return <b>{useJods(s)[k]}</b>; };
    const p = await show(<C />); await later(() => set("b")); await later(() => { s.b = 7; }); expect(p.text()).toBe("7"); await later(() => { s.a = 8; }); expect(p.text()).toBe("7");
  });
  it("writes while it draws, once (as a counter of views)", async () => {
    const s = store({ n: 0, shown: false }); const warn = vi.spyOn(console, "error").mockImplementation(() => {});
    const C = () => { const st = useJods(s); if (!st.shown) s.shown = true; return <b>{String(st.shown)}</b>; };
    const p = await show(<C />); expect(p.text()).toBe("true"); warn.mockRestore();
  });
  it("a store made in useState and in useMemo", async () => {
    const C = () => { const [s] = useState(() => store({ n: 1 })); const t = useMemo(() => store({ n: 10 }), []); const a = useJods(s), b = useJods(t); return <button onClick={() => { s.n++; t.n++; }}>{a.n}/{b.n}</button>; };
    const p = await show(<StrictMode><C /></StrictMode>); await later(() => p.box.querySelector("button")!.click()); expect(p.text()).toBe("2/11");
  });
  it("a store made at each drawing: no endless loop", async () => {
    let draws = 0; const C = () => { draws++; const s = store({ n: 1 }); return <b>{useJods(s).n}</b>; };
    const p = await show(<C />); expect(p.text()).toBe("1"); expect(draws).toBeLessThan(4);
  });
  it("two stores in one component, written in one handler: one drawing", async () => {
    const a = store({ n: 1 }), b = store({ n: 1 }); let draws = 0; const C = () => { draws++; return <b>{useJods(a).n + useJods(b).n}</b>; };
    const p = await show(<C />); draws = 0; await later(() => { a.n = 2; b.n = 2; }); expect([p.text(), draws]).toEqual(["4", 1]);
  });
  it("the same store twice in one component", async () => {
    const a = store({ n: 1, m: 1 }); let draws = 0; const C = () => { draws++; return <b>{useJods(a).n}{useJods(a).m}</b>; };
    const p = await show(<C />); draws = 0; await later(() => { a.n = 2; }); await later(() => { a.m = 3; }); expect([p.text(), draws]).toEqual(["23", 2]);
  });
  it("history: undo, redo, travelTo in the page", async () => {
    const s = store({ n: 0, rows: [] as string[] }); const h = history(s); const C = () => { const st = useJods(s); return <b>{st.n}:{st.rows.join("")}<i>{String(h.canUndo)}</i></b>; };
    const p = await show(<C />); await later(() => { s.n = 1; }); await later(() => { s.rows.push("x"); }); expect(p.text()).toBe("1:xtrue");
    await later(() => h.undo()); expect(p.text()).toBe("1:true"); await later(() => h.undo()); expect(p.text()).toBe("0:false"); await later(() => h.travelTo(2)); expect(p.text()).toBe("1:xtrue"); h.destroy();
  });
  it("Activity: hidden and shown again", async () => {
    if (!Activity) return; const s = store({ n: 1 }); const C = () => <b>{useJods(s).n}</b>;
    const App = ({ mode }: { mode: "hidden" | "visible" }) => <Activity mode={mode}><C /></Activity>;
    const p = await show(<App mode="visible" />); await p.render(<App mode="hidden" />); await later(() => { s.n = 2; }); await p.render(<App mode="visible" />); expect(p.text()).toBe("2"); await later(() => { s.n = 3; }); expect(p.text()).toBe("3");
    await p.render(<App mode="hidden" />); await later(() => { s.n = 4; }); await later(() => { s.n = 5; }); await p.render(<App mode="visible" />); expect(p.text()).toBe("5");
  });
  it("useDeferredValue of a value and of a list from the store", async () => {
    const s = store({ q: "a", rows: ["a", "ab", "b"] }); const Slow = memo(({ q }: { q: string }) => { const { rows } = useJods(s); return <i>{rows.filter((r) => r.includes(q)).join()}</i>; });
    const C = () => { const { q } = useJods(s); return <><b>{q}</b><Slow q={useDeferredValue(q)} /></>; };
    const p = await show(<C />); expect(p.text()).toBe("aa,ab"); await later(() => { s.q = "b"; }); expect(p.text()).toBe("bab,b"); await later(() => { s.rows.push("bb"); }); expect(p.text()).toBe("bab,b,bb");
  });
  it("a deferred list (a view of an earlier drawing) shows what was there", async () => {
    const s = store({ rows: ["a"] }); const List = memo(({ rows }: { rows: string[] }) => <i>{rows.join()}</i>);
    const C = () => { const { rows } = useJods(s); return <><b>{rows.length}</b><List rows={useDeferredValue(rows)} /></>; };
    const p = await show(<C />); await later(() => { s.rows.push("b"); }); expect(p.text()).toBe("2a,b"); await later(() => { s.rows[0] = "z"; }); expect(p.text()).toBe("2z,b");
  });
  it("a write in useLayoutEffect and in useEffect of a child", async () => {
    const s = store({ n: 0, m: 0 }); const Child = () => { useLayoutEffect(() => { s.n = 5; }, []); useEffect(() => { s.m = 6; }, []); return null; };
    const C = () => { const st = useJods(s); return <><b>{st.n}/{st.m}</b><Child /></>; };
    const p = await show(<StrictMode><C /></StrictMode>); expect(p.text()).toBe("5/6");
  });
  it("removed and added again in one drawing (another key)", async () => {
    const s = store({ k: 0, n: 1 }); const C = () => <b>{useJods(s).n}</b>; const App = () => { const { k } = useJods(s); return <C key={k} />; };
    const p = await show(<App />); await later(() => { s.k++; s.n++; }); expect(p.text()).toBe("2"); await later(() => { s.n++; }); expect(p.text()).toBe("3"); expect(listeners(s)).toBe(2);
  });
  it("a part of the store as a prop, drawn with the parent", async () => {
    const s = store({ user: { name: "A", age: 1 }, other: 1 }); const Name = ({ user }: { user: { name: string } }) => <b>{user.name}</b>; let draws = 0;
    const C = () => { draws++; const { user } = useJods(s); return <Name user={user} />; };
    const p = await show(<C />); await later(() => { s.user.name = "B"; }); expect(p.text()).toBe("B"); draws = 0; await later(() => { s.user.age = 2; }); await later(() => { s.other = 2; }); expect(draws).toBe(0); await later(() => { s.user = { name: "C", age: 1 }; }); expect(p.text()).toBe("C");
  });
  it("through a context and through a portal", async () => {
    const s = store({ user: { name: "A" } }); const Ctx = createContext<any>(null); const Deep = () => <b>{useContext(Ctx).user.name}</b>; const place = document.createElement("div"); document.body.append(place);
    const C = () => { const st = useJods(s); return <Ctx.Provider value={st}><Deep />{createPortal(<Deep />, place)}</Ctx.Provider>; };
    const p = await show(<C />); await later(() => { s.user.name = "B"; }); expect([p.text(), place.textContent]).toEqual(["B", "B"]);
  });
  it("json(state), spread, keys, in, delete, JSON.stringify", async () => {
    const s = store({ user: { a: 1 } as Record<string, number>, x: 1 });
    const C = () => { const st = useJods(s); return <b>{JSON.stringify(json(st))}|{Object.keys(st.user).join()}|{String("b" in st.user)}|{JSON.stringify({ ...st.user })}</b>; };
    const p = await show(<C />); await later(() => { s.user.b = 2; }); expect(p.text()).toBe('{"user":{"a":1,"b":2},"x":1}|a,b|true|{"a":1,"b":2}'); await later(() => { delete s.user.a; }); expect(p.text()).toBe('{"user":{"b":2},"x":1}|b|true|{"b":2}'); await later(() => { s.x = 3; }); expect(p.text()).toContain('"x":3');
  });
  it("a computed that throws goes to the error boundary, and comes back", async () => {
    const s = store({ n: 1, c: computed((): number => { if (s.n === 2) throw new Error("two"); return s.n * 10; }) }); const err = vi.spyOn(console, "error").mockImplementation(() => {});
    class B extends React.Component<{ children: any }, { e?: Error }> { state: { e?: Error } = {}; static getDerivedStateFromError(e: Error) { return { e }; } render() { return this.state.e ? <button onClick={() => this.setState({ e: undefined })}>{this.state.e.message}</button> : this.props.children; } }
    const C = () => <b>{useJods(s).c}</b>; const p = await show(<B><C /></B>); expect(p.text()).toBe("10"); await later(() => { s.n = 2; }); expect(p.text()).toBe("two"); await later(() => { s.n = 3; }); await later(() => p.box.querySelector("button")!.click()); expect(p.text()).toBe("30"); await later(() => { s.n = 4; }); expect(p.text()).toBe("40"); err.mockRestore();
  });
  it("a selector: undefined, NaN, null, a list, an object in place, a key added", async () => {
    const s = store({ v: undefined as any, user: { name: "A" } as any, n: 1 }); let draws = 0; const C = ({ pick }: { pick: (x: any) => any }) => { draws++; const v = useJods(s, pick); return <b>{String(typeof v === "object" ? JSON.stringify(v) : v)}</b>; };
    const pv = (x: any) => x.v, pu = (x: any) => x.user; const p = await show(<C pick={pv} />); await later(() => { s.v = NaN; }); expect(p.text()).toBe("NaN"); draws = 0; await later(() => { s.n++; }); await later(() => { s.v = NaN; }); expect(draws).toBe(0); await later(() => { s.v = null; }); expect(p.text()).toBe("null");
    await p.render(<C pick={pu} />); expect(p.text()).toBe('{"name":"A"}'); await later(() => { s.user.age = 5; }); expect(p.text()).toBe('{"name":"A","age":5}'); draws = 0; await later(() => { s.n++; }); expect(draws).toBe(0); await later(() => { delete s.user.age; }); expect(p.text()).toBe('{"name":"A"}');
  });
  it("a selector that closes over props", async () => {
    const s = store({ byId: { a: 1, b: 2 } as Record<string, number> }); const C = ({ id }: { id: string }) => <b>{useJods(s, (x) => x.byId[id])}</b>;
    const p = await show(<C id="a" />); await p.render(<C id="b" />); expect(p.text()).toBe("2"); await later(() => { s.byId.b = 3; }); expect(p.text()).toBe("3"); await later(() => { s.byId.a = 9; }); expect(p.text()).toBe("3");
  });
  it("the selected object can be kept: a snapshot that does not change", async () => {
    const s = store({ user: { name: "A" } }); const kept: any[] = []; const C = () => { const u = useJods(s, (x) => x.user); kept.push(u); return <b>{u.name}</b>; };
    const p = await show(<C />); await later(() => { s.user.name = "B"; }); expect(p.text()).toBe("B"); expect([kept[0].name, kept.at(-1).name]).toEqual(["A", "B"]);
  });
  it("batch and several writes in one task: one drawing", async () => {
    const s = store({ n: 0, m: 0 }); let draws = 0; const C = () => { draws++; const st = useJods(s); return <b>{st.n}{st.m}</b>; }; const p = await show(<C />); draws = 0;
    await later(() => { for (let i = 0; i < 50; i++) { s.n++; s.m++; } }); expect([p.text(), draws]).toEqual(["5050", 1]); await later(() => batch(s, () => { s.n = 1; s.m = 1; })); expect([p.text(), draws]).toEqual(["11", 2]);
  });
  it("written from outside of React (timer, promise), without act: it is on the page after a moment", async () => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = false; try { const s = store({ n: 0 }); const box = document.createElement("div"); document.body.append(box); const root = createRoot(box); const C = () => <b>{useJods(s).n}</b>; root.render(<C />); await new Promise((r) => setTimeout(r, 30)); s.n = 1; await new Promise((r) => setTimeout(r, 30)); expect(box.textContent).toBe("1"); root.unmount(); s.n = 2; await new Promise((r) => setTimeout(r, 10)); expect(listeners(s)).toBe(0); } finally { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true; }
  });
  it("a store in a store: both follow", async () => {
    const inner = store({ n: 1 }); const outer = store({ inner, m: 1 }); const A = () => <b>{useJods(outer).inner.n}</b>, B = () => <i>{useJods(inner).n}</i>;
    const p = await show(<><A /><B /></>); await later(() => { inner.n = 2; }); expect(p.text()).toBe("22"); await later(() => { outer.inner.n = 3; }); expect(p.text()).toBe("33");
  });
  it("Map, Set and Date replaced", async () => {
    const s = store({ set: new Set(["a"]), d: new Date(0) }); const C = () => { const st = useJods(s); return <b>{[...st.set].join()}{st.d.getTime()}</b>; };
    const p = await show(<C />); expect(p.text()).toBe("a0"); await later(() => { s.set = new Set([...s.set, "b"]); }); expect(p.text()).toBe("a,b0"); await later(() => { s.d = new Date(5); }); expect(p.text()).toBe("a,b5");
  });
  it("a ref of the state in an effect sees what is there now", async () => {
    const s = store({ n: 1 }); const seen: number[] = []; const C = () => { const st = useJods(s); const r = useRef(st); r.current = st; useEffect(() => { const id = setTimeout(() => seen.push(r.current.n), 5); return () => clearTimeout(id); }, []); return null; };
    await show(<C />); await later(() => { s.n = 2; }); await later(() => new Promise((r) => setTimeout(r, 20))); expect(seen).toEqual([2]);
  });
  it("Suspense: a store write brings the data", async () => {
    let done!: () => void; const wait = new Promise<void>((r) => { done = r; }); const s = store({ data: null as string | null });
    const C = () => { const { data } = useJods(s); if (!data) throw wait; return <b>{data}</b>; };
    const p = await show(<Suspense fallback="…"><C /></Suspense>); expect(p.text()).toBe("…"); await later(() => { s.data = "here"; done(); }); expect(p.text()).toBe("here"); await later(() => { s.data = "more"; }); expect(p.text()).toBe("more");
  });
  it("startTransition around a write", async () => {
    const s = store({ n: 1 }); const C = () => <b>{useJods(s).n}</b>; const p = await show(<C />); await later(() => startTransition(() => { s.n = 2; })); expect(p.text()).toBe("2");
  });
  void flush; void onUpdate;
});

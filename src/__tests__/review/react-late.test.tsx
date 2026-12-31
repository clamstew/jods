import React, { act, Activity, lazy, StrictMode, Suspense, useState, memo } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it } from "vitest";
import * as NOW from "../../index";
import { useJods as useNow } from "../../frameworks/react/useJods";
const store: any = NOW.store, useJods: any = useNow;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const roots: (() => void)[] = [];
afterEach(() => roots.splice(0).forEach((end) => end()));
async function show(ui: any) {
  const el = document.body.appendChild(document.createElement("div"));
  const root = createRoot(el, { onUncaughtError() {}, onCaughtError() {} } as any);
  roots.push(() => (act(() => root.unmount()), el.remove()));
  await act(async () => root.render(ui));
  return el;
}
class Boundary extends React.Component<any, any> {
  state = { e: null as any };
  static getDerivedStateFromError(e: any) { return { e }; }
  render() { return this.state.e ? <i>{String(this.state.e.message)}</i> : this.props.children; }
}
it("a selector that throws: the error boundary gets that error", async () => {
  const s = store({ a: 1 });
  const V = () => <b>{useJods(s, () => { throw new Error("mine"); })}</b>;
  const el = await show(<Boundary><V /></Boundary>);
  expect(el.textContent).toBe("mine");
});
it("a selector that throws a promise waits", async () => {
  const s = store({ user: null as any });
  let go!: () => void; const p = new Promise<void>((r) => (go = r));
  const V = () => <b>{useJods(s, (x: any) => { if (!x.user) throw p; return x.user.name; })}</b>;
  const el = await show(<Suspense fallback="wait"><V /></Suspense>);
  expect(el.textContent).toBe("wait");
  await act(async () => { s.user = { name: "Pip" }; go(); await p; });
  expect(el.textContent).toBe("Pip");
});
it("a selector that throws later", async () => {
  const s = store({ user: { name: "Pip" } as any });
  const V = () => <b>{useJods(s, (x: any) => { if (!x.user) throw new Error("no user"); return x.user.name; })}</b>;
  const el = await show(<Boundary><V /></Boundary>);
  expect(el.textContent).toBe("Pip");
  await act(async () => { s.user = null; });
  expect(el.textContent).toBe("no user");
});
it("a lazy child with its own useJods()", async () => {
  const s = store({ user: { name: "Pip" } });
  let go!: (m: any) => void;
  const Detail = lazy(() => new Promise<any>((r) => (go = r)));
  const App = () => <Suspense fallback="wait"><Detail /></Suspense>;
  const el = await show(<App />);
  expect(el.textContent).toBe("wait");
  await act(async () => go({ default: () => <b>{useJods(s).user.name}</b> }));
  expect(el.textContent).toBe("Pip");
  await act(async () => { s.user.name = "Ash"; });
  expect(el.textContent).toBe("Ash");
});
it("a child that opens details later, with its own useJods()", async () => {
  const s = store({ rows: [{ name: "a", more: "x" }] });
  const Row = ({ i }: any) => { const row = useJods(s).rows[i], [open, set] = useState(false); return <p onClick={() => set(true)}>{row.name}{open && row.more}</p>; };
  const App = () => <>{useJods(s).rows.map((_: any, i: number) => <Row key={i} i={i} />)}</>;
  const el = await show(<App />);
  await act(async () => el.querySelector("p")!.click());
  expect(el.textContent).toBe("ax");
  await act(async () => { s.rows[0].more = "y"; });
  expect(el.textContent).toBe("ay");
});
it("a chosen row: its place in useState", async () => {
  const s = store({ rows: [{ name: "a", more: "x" }] });
  const App = () => { const st = useJods(s), [at, set] = useState(-1), row = st.rows[at]; return <>{st.rows.map((r: any, i: number) => <p key={i} onClick={() => set(i)}>{r.name}</p>)}<i>{row?.more}</i></>; };
  const el = await show(<App />);
  await act(async () => el.querySelector("p")!.click());
  expect(el.textContent).toBe("ax");
  await act(async () => { s.rows[0].more = "y"; });
  expect(el.textContent).toBe("ay");
});
it("a children in a hidden Activity", async () => {
  const s = store({ user: { name: "Pip" } });
  const D = ({ user }: any) => <b>{user.name}</b>;
  let set: any;
  const App = () => { const st = useJods(s), [on, x] = useState(false); set = x; return <Activity mode={on ? "visible" : "hidden"}><D user={st.user} /></Activity>; };
  const el = await show(<App />);
  await act(async () => { s.user.name = "Ash"; });
  await act(async () => { set(true); });
  expect(el.textContent).toBe("Ash");
  await act(async () => { s.user.name = "Bo"; });
  expect(el.textContent).toBe("Bo");
});
it("Activity hidden, written, shown", async () => {
  const s = store({ user: { name: "Pip" }, z: 0 });
  const D = () => <b>{useJods(s).user.name}</b>, E = () => <i>{useJods(s, (x: any) => x.user.name)}</i>;
  let set: any;
  const App = () => { const [on, x] = useState(true); set = x; return <Activity mode={on ? "visible" : "hidden"}><D /><E /></Activity>; };
  const el = await show(<App />);
  await act(async () => { set(false); });
  await act(async () => { s.user.name = "Ash"; });
  await act(async () => { set(true); });
  expect(el.textContent).toBe("AshAsh");
  await act(async () => { s.user.name = "Bo"; });
  expect(el.textContent).toBe("BoBo");
});
const shallow = (a: any, b: any) => a.length === b.length && a.every((x: any, i: number) => Object.is(x, b[i]));
it.each([["without isEqual", undefined], ["with a shallow isEqual", shallow]])("a write to something else does not draw a filtered list again, %s", async (_, eq) => {
  const s = store({ rows: [{ t: 1, on: true }, { t: 2, on: false }], other: 0 }); let runs = 0;
  const V = () => { runs++; return <b>{useJods(s, (x: any) => x.rows.filter((r: any) => r.on), eq).length}</b>; };
  await show(<V />); expect(runs).toBe(1);
  await act(async () => { s.other++; });
  expect(runs).toBe(1);
});
it("a list that draws only the rows in view (as react-window does)", async () => {
  const s = store({ rows: Array.from({ length: 20 }, (_, i) => ({ t: "row" + i })) }); let scroll!: (n: number) => void;
  const Row = ({ i }: any) => <li>{useJods(s).rows[i].t}</li>;
  const List = memo(({ rowProps, Row }: any) => { const [top, set] = useState(0); scroll = set; return <ul>{[0, 1, 2].map((n) => <Row key={top + n} i={top + n} {...rowProps} />)}</ul>; });
  const App = () => <List rowProps={{}} Row={Row} />;
  const el = await show(<App />);
  await act(async () => scroll(10));
  expect(el.textContent).toBe("row10row11row12");
  await act(async () => { s.rows[11].t = "new"; });
  expect(el.textContent).toBe("row10newrow12");
});
it("server and browser with the same data: nothing to complain about, and it goes on", async () => {
  const s = store({ n: 1, user: { name: "Pip" }, rows: [{ t: "a" }] }), said: any[] = [], ce = console.error; console.error = (...a) => said.push(a);
  const A = () => { const st = useJods(s); return <b className={st.user.name}>{st.n}{st.rows.map((r: any) => <i key={r.t}>{r.t}</i>)}</b>; }, B = () => <u>{useJods(s, (x: any) => x.rows).map((r: any) => r.t).join()}{useJods(s, (x: any) => ({ n: x.n })).n}</u>;
  const App = () => <StrictMode><div><A /><B /></div></StrictMode>, el = document.body.appendChild(document.createElement("div")); el.innerHTML = renderToString(<App />);
  const was = Array.from(el.querySelectorAll("*")); let root: any;
  await act(async () => { root = hydrateRoot(el, <App />, { onRecoverableError: (e) => said.push(e) }); });
  roots.push(() => (act(() => root.unmount()), el.remove())); console.error = ce;
  expect(said).toEqual([]); expect(was.every((e) => el.contains(e))).toBe(true);
  await act(async () => { s.rows.push({ t: "b" }); s.n++; });
  expect(el.textContent).toBe("2aba,b2");
});

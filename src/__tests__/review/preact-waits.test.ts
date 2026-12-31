/** @vitest-environment jsdom */
import { h, render } from "preact";
import { useState, useLayoutEffect } from "preact/hooks";
import { Suspense } from "preact/compat";
import { expect, it } from "vitest";
import * as NOW from "../../index";
import { useJods as useNow } from "../../frameworks/preact/useJodsPreact";
const store: any = NOW.store, useJods: any = useNow;
const wait = (ms = 5) => new Promise((r) => setTimeout(r, ms));
const left = (s: any) => { const x = s[Symbol.for("jods.n")].s; return [x.w.size, x.e?.size ?? 0]; };
const box = () => document.body.appendChild(document.createElement("div"));

function setup(waits: boolean) {
  const s = store({ page: 0, a: "a" }), el = box(), ready = new Map<number, any>();
  const V = () => { const st = useJods(s), p = st.page; if (waits && p) { let w = ready.get(p); if (!w) ready.set(p, (w = { p: new Promise<void>((r) => (w0.go = () => { w.done = 1; r(); })) })); if (!w.done) throw w.p; } return h("b", null, p + st.a); };
  const w0: any = {};
  return { s, el, V, w0 };
}
it("plain mount and unmount", async () => {
  const { s, el, V } = setup(false);
  render(h(V, null), el); await wait();
  s.page = 1; await wait();
  expect(el.textContent).toBe("1a");
  render(null, el); await wait();
  expect(left(s)).toEqual([0, 0]);
});
it("suspended by a change, shown again, unmounted", async () => {
  const { s, el, V, w0 } = setup(true);
  render(h(Suspense, { fallback: "wait" }, h(V, null)), el); await wait();
  s.page = 1; await wait();
  expect(el.textContent).toBe("wait");
  w0.go(); await wait(20);
  expect(el.textContent).toBe("1a");
  s.a = "b"; await wait();
  expect(el.textContent).toBe("1b");
  expect(left(s)).toEqual([1, 1]);
  render(null, el); await wait();
  expect(left(s)).toEqual([0, 0]);
});
it("suspended by a change, then unmounted", async () => {
  const { s, el, V, w0 } = setup(true);
  render(h(Suspense, { fallback: "wait" }, h(V, null)), el); await wait();
  s.page = 1; await wait();
  render(null, el); await wait();
  expect(left(s)).toEqual([0, 0]);
  w0.go(); await wait(20);
  expect(left(s)).toEqual([0, 0]);
});
it("neighbour of one that waits", async () => {
  const { s, el, V, w0 } = setup(true);
  const N = () => h("i", null, useJods(s).a);
  render(h(Suspense, { fallback: "wait" }, h(V, null), h(N, null)), el); await wait();
  s.page = 1; await wait();
  s.a = "b"; await wait();
  w0.go(); await wait(20);
  expect(el.textContent).toBe("1bb");
  s.a = "c"; await wait();
  expect(el.textContent).toBe("1cc");
  expect(left(s)).toEqual([2, 2]);
  render(null, el); await wait();
  expect(left(s)).toEqual([0, 0]);
});
it("a neighbour written while it waits and unmounted", async () => {
  const { s, el, V } = setup(true);
  const N = () => h("i", null, useJods(s).a);
  render(h(Suspense, { fallback: "wait" }, h(V, null), h(N, null)), el); await wait();
  s.page = 1; await wait();
  s.a = "b"; await wait();
  render(null, el); await wait();
  expect(left(s)).toEqual([0, 0]);
});
const slow = (s: any, own: any, asks: any = null) => { const ready = new Map<number, any>(); return ({ k }: any) => {
  const st = useJods(s), p = st.page; useLayoutEffect(() => { own.n++; return () => { own.n--; }; }, []);
  let w = ready.get(p); if (!w) ready.set(p, (w = { p: new Promise<void>((r) => setTimeout(() => (w.done = 1, r()), 3)) })); if (!w.done) { asks?.(k); throw w.p; } return h("b", null, p + st.a); }; };
it.each([[1, 0], [1, 1], [2, 0], [2, 1]])("%i that wait at the start, %i beside", async (many, beside) => {
  const s = store({ page: 0, a: "a" }), el = box(), own = { n: 0 }, V = slow(s, own), N = () => { useLayoutEffect(() => { own.n++; return () => { own.n--; }; }, []); return h("i", null, useJods(s).a); };
  render(h(Suspense, { fallback: "wait" }, h("div", null, Array.from({ length: beside }, (_, i) => h(N, { key: "n" + i })), Array.from({ length: many }, (_, i) => h(V, { key: i, k: i })))), el); await wait(30);
  expect(el.textContent).toBe("a".repeat(beside) + "0a".repeat(many));
  render(null, el); await wait(20);
  expect(left(s)).toEqual([own.n, own.n]);
});
it("a child that opens details later, with its own useJods()", async () => {
  const s = store({ rows: [{ name: "a", more: "x" }] }), el = box();
  const Row = ({ i }: any) => { const row = useJods(s).rows[i], [open, set] = useState(false); return h("p", { onClick: () => set(true) }, row.name, open && row.more); };
  const App = () => h("div", null, useJods(s).rows.map((_: any, i: number) => h(Row, { key: i, i })));
  render(h(App, null), el); await wait();
  el.querySelector("p")!.click(); await wait();
  expect(el.textContent).toBe("ax");
  s.rows[0].more = "y"; await wait();
  expect(el.textContent).toBe("ay");
});

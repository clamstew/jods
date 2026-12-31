// Review of 7.0: probes for Preact
import { h, render, Component } from "preact";
import { useEffect, useLayoutEffect, useState } from "preact/hooks";
import { Suspense } from "preact/compat";
import { afterEach, describe, expect, it } from "vitest";
import { store } from "../../index";
import { useJods } from "../../frameworks/preact/useJodsPreact";

const ends: (() => void)[] = [];
afterEach(() => ends.splice(0).forEach((end) => end()));
const soon = (ms = 30) => new Promise((done) => setTimeout(done, ms));
async function show(ui: any) {
  const el = document.body.appendChild(document.createElement("div"));
  ends.push(() => (render(null, el), el.remove()));
  render(ui, el);
  await soon();
  return el;
}

describe("Preact", () => {
  it("P1: a child measures itself in a layout effect, and the parent shows it (read for the first time in this drawing)", async () => {
    const s = store({ open: false, height: 0 });
    const Panel = () => { useLayoutEffect(() => { s.height = 120; }, []); return h("p", null, "panel "); };
    const View = () => { const st = useJods(s); return h("div", null, st.open ? [h(Panel, null), h("b", null, st.height)] : "closed"); };
    const el = await show(h(View, null));
    s.open = true;
    await soon();
    expect(el.textContent).toBe("panel 120");
  });

  it("P1b: a child writes while it draws, and the parent has read that for the first time", async () => {
    const s = store({ open: false, count: 0 });
    const Child = () => { s.count = 5; return h("p", null, "child "); };
    const View = () => { const st = useJods(s); return h("div", null, st.open ? [h("b", null, st.count), h(Child, null)] : "closed"); };
    const el = await show(h(View, null));
    s.open = true;
    await soon();
    expect(el.textContent).toBe("5child ");
  });

  it("P2: another store while something waits, and back: the page still follows the first one", async () => {
    const a = store({ n: 1 }), b = store({ n: 100 });
    let go!: (x: any) => void, ready!: () => void;
    const wait = new Promise<void>((done) => (ready = done));
    const View = ({ s }: any) => { const n = (useJods(s) as any).n; if (s === b) throw wait; return h("b", null, n); };
    const App = () => { const [s, set] = useState<any>(a); go = (x) => set(() => x); return h(Suspense, { fallback: h("i", null, "wait") } as any, h(View, { s })); };
    const el = await show(h(App, null));
    expect(el.textContent).toBe("1");
    go(b); await soon();
    expect(el.textContent).toContain("wait");
    go(a); await soon();
    ready(); await soon();
    expect(el.textContent).toBe("1");
    a.n = 2; await soon();
    expect(el.textContent).toBe("2");
    a.n = 3; await soon();
    expect(el.textContent).toBe("3");
  });
  it("P3: a drawing has to wait, and in the meantime something else changes", async () => {
    const nav = store({ page: 1, other: 1 });
    let ready!: () => void;
    const wait = new Promise<void>((done) => (ready = done));
    let done = false;
    const View = () => { const { page, other } = useJods(nav); if (page === 2 && !done) throw wait; return h("b", null, "page " + page + other); };
    const el = await show(h(Suspense, { fallback: h("i", null, "wait") } as any, h(View, null)));
    nav.page = 2; await soon();
    expect(el.querySelector("i")).not.toBe(null);
    nav.other = 3; await soon();
    done = true; ready(); await soon();
    expect(el.textContent).toBe("page 23");
    nav.other = 4; await soon();
    expect(el.textContent).toBe("page 24");
  });

  it("P4: an error in a drawing, caught by a parent that shows the child again after the next change", async () => {
    const s = store({ n: 1 });
    class Catch extends Component<any, any> {
      state = { bad: false };
      componentDidCatch() { this.setState({ bad: true }); }
      render() { return this.state.bad ? h("i", { onClick: () => this.setState({ bad: false }) }, "error") : this.props.children; }
    }
    const View = () => { const { n } = useJods(s); if (n === 2) throw new Error("two"); return h("b", null, n); };
    const el = await show(h(Catch, null, h(View, null)));
    s.n = 2; await soon();
    expect(el.textContent).toBe("error");
    s.n = 3; await soon();
    (el.querySelector("i") as any).click(); await soon();
    expect(el.textContent).toBe("3");
    s.n = 4; await soon();
    expect(el.textContent).toBe("4");
  });
  it("P5: the store is another one, without anything that waits", async () => {
    const a = store({ n: 1 }), b = store({ n: 100 });
    let go!: (x: any) => void;
    const View = ({ s }: any) => h("b", null, (useJods(s) as any).n);
    const App = () => { const [s, set] = useState<any>(a); go = (x) => set(() => x); return h(View, { s }); };
    const el = await show(h(App, null));
    go(b); await soon();
    expect(el.textContent).toBe("100");
    b.n = 101; await soon();
    expect(el.textContent).toBe("101");
    a.n = 2; await soon();
    go(a); await soon();
    expect(el.textContent).toBe("2");
    a.n = 3; await soon();
    expect(el.textContent).toBe("3");
  });
});
void useEffect;

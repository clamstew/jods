// An element that changes what it reads: it does not draw for ever, and it still works afterwards
import { expect, it, vi } from "vitest";
import { store } from "../../index";
import { JodsElement } from "../../element";
import { html } from "../../html";
let n = 0;
const make = (C: any) => { C.define("lo-op" + n++); const el = new C(); document.body.append(el); return el; };
const settle = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r)); };
const cases: Record<string, (s: any, seen: number[]) => any> = {
  "onrender writes what render reads": (s, seen) => class extends JodsElement { render() { seen.push(s.n); return html`<b>${s.n}</b>`; } onrender() { if (s.loop) s.n++; } },
  "render writes what it reads": (s, seen) => class extends JodsElement { render() { if (s.loop) s.n++; seen.push(s.n); return html`<b>${s.n}</b>`; } },
  "render sets its own observed attribute": (s, seen) => class extends JodsElement { static observedAttributes = ["data-n"]; render() { seen.push(s.n); this.setAttribute("data-n", String(s.n)); return html`<b>${s.n}</b>`; } },
  "render sets its own prop as attribute": (s, seen) => class extends JodsElement { static props = { size: 0 }; render() { seen.push(s.n); this.setAttribute("size", String(s.n)); return html`<b>${s.n}</b>`; } },
  "render sets its own prop": (s, seen) => class extends JodsElement { static props = { size: 0 }; render() { seen.push(s.n); (this as any).size = s.n; return html`<b>${s.n} ${(this as any).size}</b>`; } },
  "render calls update()": (s, seen) => class extends JodsElement { render() { seen.push(s.n); if (s.loop) this.update(); return html`<b>${s.n}</b>`; } },
  "two elements answer each other": (s, seen) => class extends JodsElement { render() { seen.push(s.n); void s.other; return html`<b>${s.n}</b>`; } onrender() { if (s.loop) s.other = s.n + 1; } },
};
for (const [name, C] of Object.entries(cases)) it(name, async () => {
  const says = [vi.spyOn(console, "error"), vi.spyOn(console, "warn")].map((spy) => spy.mockImplementation(() => {}));
  const s = store<any>({ n: 0, other: 0, loop: true }), seen: number[] = [], el = make(C(s, seen));
  await settle();
  const first = seen.length;
  s.n += 10;
  await settle();
  expect(first).toBeLessThanOrEqual(3);
  expect(seen.length - first).toBeLessThanOrEqual(2);
  s.loop = false;
  await settle();
  s.n = 100;
  await settle();
  expect(el.textContent).toMatch(/^10[01]/);
  expect(says.flatMap((spy) => spy.mock.calls)).toEqual([]);
  el.remove();
  vi.restoreAllMocks();
});

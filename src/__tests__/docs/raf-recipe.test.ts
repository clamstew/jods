import { expect, it } from "vitest";
import { store } from "../../index";
import { JodsElement } from "../../element";
const wait = () => new Promise<void>((r) => setTimeout(r, 60));
// The recipe in docs/docs/guides/web-components.md. It uses no private fields.
it("update() can wait for a frame", async () => {
  const s = store({ n: 1 });
  let paints = 0;
  class E extends JodsElement {
    frame = 0;
    update() { this.frame ||= requestAnimationFrame(() => { this.frame = 0; super.update(); }); }
    render() { paints++; this.textContent = String(s.n); }
  }
  E.define("x-raf-recipe");
  const el = new E(); document.body.append(el);
  await wait(); expect(paints).toBe(1);
  s.n = 2; s.n = 3; await wait();
  expect([paints, el.textContent]).toEqual([2, "3"]);
  s.n = 4; el.remove(); await wait(); expect(paints).toBe(2);
  document.body.append(el); await wait(); expect(el.textContent).toBe("4");
  s.n = 5; await wait(); expect(el.textContent).toBe("5");
});

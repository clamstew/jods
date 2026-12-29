import { describe, expect, it, vi } from "vitest";
import { html, render } from "../../html";
import { flush } from "../../index";

// Experiment for #447: IDEA=k npx vitest run src/__tests__/html/keyed-element.test.ts
describe(
  "a changed key replaces its element",
  () => {
    const box = () => document.body.appendChild(document.createElement("div"));

    it("inside a template, and leaves the rest alone", () => {
      const root = box();
      const click = vi.fn();
      const view = (id: number, rows: number[]) =>
        render(
          root,
          html`<input />
            <main>
              <section key=${id} class="s${id}">
                <button @click=${click}>${id}</button>
                <ul>
                  ${rows.map((row) => html`<li key=${row}>${row}</li>`)}
                </ul>
                <input />
              </section>
            </main>
            <p>${rows.length}</p>`,
        );
      view(1, [1, 2]);
      const [other, typed] = Array.from(root.querySelectorAll("input"));
      const [main, section] = [
        root.querySelector("main"),
        root.querySelector("section")!,
      ];
      other.value = typed.value = "typed";
      view(1, [2, 1]);
      flush();
      expect(root.querySelector("section")).toBe(section);
      view(2, [3]);
      const next = root.querySelector("section")!;
      flush();
      expect(next).not.toBe(section);
      expect(section.isConnected).toBe(false);
      expect(next.className).toBe("s2");
      expect(next.textContent!.replace(/\s/g, "")).toBe("23");
      expect(next.querySelector("input")!.value).toBe("");
      expect([root.querySelector("main"), root.querySelector("input")]).toEqual(
        [main, other],
      );
      expect(other.value).toBe("typed");
      next.querySelector("button")!.click();
      flush();
      expect(click).toHaveBeenCalledTimes(1);
      view(2, [4, 3]);
      flush();
      expect(root.querySelector("section")).toBe(next);
      expect(next.querySelectorAll("li")).toHaveLength(2);
      view(3, [5]);
      flush();
      expect(
        root.querySelector("section")!.textContent!.replace(/\s/g, ""),
      ).toBe("35");
    });

    it("at the root of a template, first or not", () => {
      const root = box();
      const view = (a: number, b: number) =>
        render(root, html`<i key=${a}>${a}</i><b key=${b}>${b}</b>`);
      view(1, 1);
      const [i, b] = Array.from(root.children);
      view(1, 2);
      flush();
      expect(root.children[0]).toBe(i);
      expect(root.children[1]).not.toBe(b);
      view(1, 2);
      view(2, 2);
      flush();
      expect(root.children[0]).not.toBe(i);
      expect(root.textContent).toBe("22");
    });

    it("gives a component its props before it renders, and disconnects the old one", () => {
      const seen: unknown[] = [];
      class KeyedEl extends HTMLElement {
        item: any;
        connectedCallback() {
          seen.push(this.item?.id);
        }
        disconnectedCallback() {
          seen.push(`-${this.item?.id}`);
        }
      }
      customElements.define("keyed-el", KeyedEl);
      const root = box();
      const view = (id: number) =>
        render(
          root,
          html`<main><keyed-el key=${id} .item=${{ id }}></keyed-el></main>`,
        );
      view(1);
      view(1);
      view(2);
      flush();
      expect(seen).toEqual([1, "-1", 2]);
    });

    it("with a component inside that has a property called `end`", () => {
      class EndEl extends HTMLElement {
        end = 5;
      }
      customElements.define("end-el", EndEl);
      const root = box();
      const view = (id: number) =>
        render(root, html`<main><p key=${id}><end-el .end=${id}></end-el>${id}</p></main>`);
      view(1);
      const p = root.querySelector("p");
      view(2);
      flush();
      expect(root.querySelector("p")).not.toBe(p);
      expect((root.querySelector("end-el") as EndEl).end).toBe(2);
      expect(root.textContent).toBe("2");
    });
  },
);

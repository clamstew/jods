/**
 * `jods/html` clones one parsed template per call site. These pin what a
 * clone must keep: independent instances, namespaces, table fragments, and
 * custom elements inside a template getting their values before they connect.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { JodsElement } from "../../element";
import { html, render } from "../../html";
import { flush } from "../../index";

let root: HTMLElement;
let uid = 0;

beforeEach(() => {
  document.body.innerHTML = "";
  root = document.createElement("div");
  document.body.appendChild(root);
});

afterEach(() => {
  document.body.innerHTML = "";
});

const SVG = "http://www.w3.org/2000/svg";
const XHTML = "http://www.w3.org/1999/xhtml";

describe("jods/html template clones", () => {
  it("gives every instance of one call site its own nodes", () => {
    const row = (id: string, label: string) =>
      html`<li id=${id} class="row"><b>${label}</b><i>static</i></li>`;
    const a = document.createElement("ul");
    const b = document.createElement("ul");
    render(a, row("a", "A"));
    // Change the first instance in ways a shared template would leak.
    a.querySelector("li")!.setAttribute("data-touched", "1");
    a.querySelector("i")!.textContent = "changed";
    render(b, row("b", "B"));

    flush();
    expect(b.querySelector("li")).not.toBe(a.querySelector("li"));
    expect(b.innerHTML.replace(/<!--.*?-->/g, "")).toBe(
      '<li class="row" id="b"><b>B</b><i>static</i></li>'
    );
    render(a, row("a", "A2"));
    flush();
    expect(a.querySelector("b")!.textContent).toBe("A2");
    expect(b.querySelector("b")!.textContent).toBe("B");
    expect(a.querySelector("li")!.getAttribute("data-touched")).toBe("1");
  });

  it("leaves no internal marker attribute on any instance", () => {
    const row = (n: number) => html`<p title=${"t" + n} ?hidden=${n > 1}>${n}</p>`;
    const view = (ns: number[]) => html`<div>${ns.map(row)}</div>`;
    render(root, view([1, 2, 3]));
    for (const p of Array.from(root.querySelectorAll("p"))) {
      expect(p.getAttributeNames().sort()).toEqual(
        p.textContent === "1" ? ["title"] : ["hidden", "title"]
      );
    }
  });

  it("mounts many rows of one template into a table body", () => {
    const row = (r: { id: number; label: string }) =>
      html`<tr class=${r.id % 2 ? "odd" : null}><td>${r.id}</td><td>${r.label}</td></tr>`;
    const view = (rows: { id: number; label: string }[]) =>
      html`<table><tbody>${rows.map(row)}</tbody></table>`;
    const rows = [1, 2, 3].map((id) => ({ id, label: "r" + id }));
    render(root, view(rows));
    const trs = Array.from(root.querySelectorAll("tr"));
    flush();
    expect(trs).toHaveLength(3);
    expect(trs.every((tr) => tr.parentNode === root.querySelector("tbody"))).toBe(true);
    expect(trs.map((tr) => tr.cells.length)).toEqual([2, 2, 2]);
    expect(trs.map((tr) => tr.textContent)).toEqual(["1r1", "2r2", "3r3"]);
    expect(trs.map((tr) => tr.className)).toEqual(["odd", "", "odd"]);

    render(root, view([rows[2], rows[0]]));
    const after = Array.from(root.querySelectorAll("tr"));
    flush();
    expect(after).toEqual(trs.slice(0, 2));
    expect(after.map((tr) => tr.textContent)).toEqual(["3r3", "1r1"]);
  });

  it("mounts bare table cells and option fragments from a cached template", () => {
    const cell = (v: string) => html`<td>${v}</td>`;
    const view = (vs: string[]) => html`<table><tr>${vs.map(cell)}</tr></table>`;
    render(root, view(["a", "b"]));
    render(root, view(["a", "b", "c"]));
    const tds = root.querySelectorAll("td");
    flush();
    expect(Array.from(tds, (td) => td.textContent)).toEqual(["a", "b", "c"]);
    expect(tds[2].parentNode).toBe(root.querySelector("tr"));
  });

  it("keeps the SVG namespace for every clone of a nested SVG template", () => {
    const dot = (x: number) => html`<circle cx=${x} r="2"></circle>`;
    const view = (xs: number[]) => html`<svg>${xs.map(dot)}</svg>`;
    render(root, view([1, 2]));
    render(root, view([1, 2, 3, 4]));
    const circles = Array.from(root.querySelectorAll("circle"));
    flush();
    expect(circles).toHaveLength(4);
    expect(circles.every((c) => c.namespaceURI === SVG)).toBe(true);
    expect(circles.map((c) => c.getAttribute("cx"))).toEqual(["1", "2", "3", "4"]);
    expect(circles.every((c) => c.parentNode === root.querySelector("svg"))).toBe(true);
  });

  it("parses one call site separately for HTML and SVG parents", () => {
    const link = (t: string) => html`<a>${t}</a>`;
    const view = (t: string) =>
      html`<div>${link(t)}</div><svg>${link(t)}</svg><p>${link(t)}</p>`;
    render(root, view("x"));
    const [inDiv, inSvg, inP] = Array.from(root.querySelectorAll("a"));
    flush();
    expect(inDiv.namespaceURI).toBe(XHTML);
    expect(inSvg.namespaceURI).toBe(SVG);
    expect(inP.namespaceURI).toBe(XHTML);
    render(root, view("y"));
    flush();
    expect(Array.from(root.querySelectorAll("a"))).toEqual([inDiv, inSvg, inP]);
    expect(Array.from(root.querySelectorAll("a"), (a) => a.textContent)).toEqual([
      "y",
      "y",
      "y",
    ]);
  });

  it("clones static form state, comments, and nested templates as written", () => {
    const view = (v: string) =>
      html`<!-- lead --><input value="seed" /><textarea>text</textarea
        ><select><option>a</option><option selected>b</option></select
        ><template><b>inert</b></template><span>${v}</span>`;
    const a = document.createElement("div");
    const b = document.createElement("div");
    render(a, view("1"));
    a.querySelector("input")!.value = "typed";
    render(b, view("2"));
    flush();
    expect(b.querySelector("input")!.value).toBe("seed");
    expect(b.querySelector("textarea")!.value).toBe("text");
    expect(b.querySelector("select")!.value).toBe("b");
    expect(b.querySelector("template")!.content.querySelector("b")!.textContent).toBe(
      "inert"
    );
    expect(b.firstChild!.nodeType).toBe(8);
    expect(b.querySelector("span")!.textContent).toBe("2");
  });

  it("binds the right nodes after inert, raw-text, and comment content", () => {
    const view = (a: string, b: string, c: string) =>
      html`<template><p></p><!-- inert --><i></i></template
        ><textarea>${a}</textarea><!-- c1 -->text<!-- c2 --><b title=${a}>${b}</b
        ><ul><li>x</li><li class=${c}>${c}<em @click=${() => {}}>e</em></li></ul>`;
    for (const args of [
      ["a1", "b1", "c1"],
      ["a2", "b2", "c2"],
    ] as const) {
      const host = document.createElement("div");
      render(host, view(args[0], args[1], args[2]));
      render(host, view(args[0], args[1], args[2]));
      const b = host.querySelector("b")!;
      flush();
      expect(b.title).toBe(args[0]);
      expect(b.textContent).toBe(args[1]);
      const li = host.querySelectorAll("li")[1];
      flush();
      expect(li.className).toBe(args[2]);
      expect(li.textContent).toBe(args[2] + "e");
      expect(host.querySelectorAll("li")[0].hasAttribute("class")).toBe(false);
      expect(host.querySelector("template")!.content.childNodes).toHaveLength(3);
    }
  });

  it("nested templates at the root of an SVG template are SVG", () => {
    const dot = (x: number) => html`<circle cx=${x}></circle>`;
    const group = (xs: number[]) => html`${xs.map(dot)}<g>${xs.map(dot)}</g>`;
    const view = (xs: number[]) => html`<svg>${group(xs)}</svg>`;
    render(root, view([1, 2]));
    render(root, view([1, 2, 3]));
    const circles = Array.from(root.querySelectorAll("circle"));
    flush();
    expect(circles.map((c) => c.namespaceURI)).toEqual(Array(6).fill(SVG));
  });

  it("a JodsElement renders once when it is added, with its props", () => {
    const seen: unknown[] = [];
    class Child extends JodsElement {
      static props = { user: null as null | { name: string }, size: 1 };
      declare user: { name: string };
      declare size: number;
      render() {
        seen.push([this.user.name, this.size]);
      }
    }
    Child.define("props-first-child");
    render(root, html`<props-first-child .user=${{ name: "Pip" }} size=${3}></props-first-child>`);
    flush();
    expect(seen).toEqual([["Pip", 3]]);
  });

  describe("custom elements inside a template", () => {
    function defineProbe() {
      const log: string[] = [];
      const tag = `x-probe-${++uid}`;
      class Probe extends HTMLElement {
        _v: unknown = "default";
        constructor() {
          super();
          log.push(
            `construct connected=${this.isConnected} own=${Object.prototype.hasOwnProperty.call(this, "v")} attr=${this.getAttribute("data-a")}`
          );
        }
        get v() {
          return this._v;
        }
        set v(next: unknown) {
          log.push(`set v=${next}`);
          this._v = next;
        }
        connectedCallback() {
          log.push(`connected attr=${this.getAttribute("data-a")}`);
        }
      }
      customElements.define(tag, Probe);
      return { log, tag };
    }

    // html`` needs literal tags, so build the template strings by hand.
    function probeView(tag: string) {
      const strings = Object.assign([`<${tag} data-a=`, ` .v=`, `></${tag}>`], {
        raw: [],
      }) as unknown as TemplateStringsArray;
      return (a: string, v: unknown) => html(strings, a, v);
    }

    it("sets attributes and properties before the element connects", () => {
      const { log, tag } = defineProbe();
      const view = probeView(tag);
      render(root, view("one", 1));
      flush();
      expect(log).toEqual([
        "construct connected=false own=false attr=null",
        "set v=1",
        "connected attr=one",
      ]);
      const el = root.firstElementChild as HTMLElement & { v: unknown };
      flush();
      expect(el.getAttribute("data-a")).toBe("one");
      expect(el.v).toBe(1);

      log.length = 0;
      render(root, view("two", 2));
      flush();
      expect(root.firstElementChild).toBe(el);
      expect(log).toEqual(["set v=2"]);
    });

    it("uses the element's own setter inside a detached container too", () => {
      const { log, tag } = defineProbe();
      const detached = document.createElement("div");
      render(detached, probeView(tag)("one", 1));
      flush();
      expect(log).toEqual(["construct connected=false own=false attr=null", "set v=1"]);
      root.appendChild(detached);
      flush();
      expect(log.slice(2)).toEqual(["connected attr=one"]);
    });

    it("sets each row of a nested list before that row connects", () => {
      const { log, tag } = defineProbe();
      const item = probeView(tag);
      const view = (ns: number[]) => html`<div>${ns.map((n) => item("a" + n, n))}</div>`;
      render(root, view([1, 2]));
      flush();
      expect(log).toEqual([
        "construct connected=false own=false attr=null",
        "set v=1",
        "construct connected=false own=false attr=null",
        "set v=2",
        "connected attr=a1",
        "connected attr=a2",
      ]);
    });

    it("binds the right nodes when an element fills itself during its upgrade", () => {
      let clicks = 0;
      customElements.define("fills-on-attr", class extends HTMLElement {
        static observedAttributes = ["name"];
        attributeChangedCallback() {
          this.innerHTML = "<svg><path></path></svg>";
        }
      });
      customElements.define("fills-on-new", class extends HTMLElement {
        constructor() {
          super();
          this.append(document.createElement("b"), document.createElement("i"));
        }
      });
      const view = (title: string, text: string) => html`
        <button><fills-on-attr name="check"></fills-on-attr> ${text}</button>
        <fills-on-new></fills-on-new>
        <p title=${title}>${text}</p><span @click=${() => clicks++}>x</span>`;
      for (const [title, text] of [["a", "one"], ["b", "two"]]) {
        render(root, view(title, text));
        flush();
        expect(root.querySelector("p")!.outerHTML.replace(/<!--.*?-->/g, "")).toBe(
          `<p title="${title}">${text}</p>`
        );
        expect(root.querySelector("button")!.textContent).toBe(" " + text);
        expect(root.querySelector("b")!.title).toBe("");
      }
      root.querySelector("span")!.click();
      flush();
      expect(clicks).toBe(1);
    });

    it("updates in place when a setter renders the same container again", () => {
      let draws = 0;
      let built = 0;
      let state = "no";
      customElements.define("draws-again", class extends HTMLElement {
        constructor() {
          super();
          built++;
        }
        set v(_: unknown) {
          if (state === "no") {
            state = "yes";
            draw();
          }
        }
      });
      const draw = () => {
        if (++draws > 5) throw new Error("loop");
        render(root, html`<draws-again .v=${1}></draws-again><p>${state}</p>`);
      };
      draw();
      flush();
      expect([draws, built]).toEqual([2, 1]);
      expect(root.children).toHaveLength(2);
    });

    it("mounts again after a setter threw during the first render", () => {
      let bad = true;
      customElements.define("throws-once", class extends HTMLElement {
        set v(_: unknown) {
          if (bad) throw new Error("bad");
        }
      });
      const view = () => html`<throws-once .v=${1}></throws-once><p>ok</p>`;
      flush();
      expect(() => render(root, view())).toThrow("bad");
      bad = false;
      render(root, view());
      flush();
      expect(root.querySelector("p")!.textContent).toBe("ok");
    });

    it("keeps the page that a setter switched to", () => {
      let page = "home";
      customElements.define("redirects-to-login", class extends HTMLElement {
        set user(_: unknown) {
          page = "login";
          draw();
        }
      });
      const draw = () =>
        render(
          root,
          page === "home"
            ? html`<redirects-to-login .user=${null}></redirects-to-login>`
            : html`<p>login</p>`
        );
      draw();
      flush();
      expect(root.innerHTML).toBe("<p>login</p>");
    });

    it("shows a hole at the root of an SVG template with a component", () => {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      const view = (rs: number[]) =>
        html`<foreignObject><x-in-svg .v=${1}></x-in-svg></foreignObject>${rs.map(
          (r) => html`<circle r=${r}></circle>`
        )}`;
      render(svg, view([1, 2]));
      flush();
      expect(svg.querySelectorAll("circle")).toHaveLength(2);
      render(svg, view([1, 2, 3]));
      flush();
      expect(svg.querySelectorAll("circle")).toHaveLength(3);
    });

    it("makes SVG nodes after an <svg> at the root", () => {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      render(svg, html`<svg></svg><circle r=${1}></circle>`);
      flush();
      expect(svg.querySelector("circle")!.namespaceURI).toBe(svg.namespaceURI);
    });
  });
});

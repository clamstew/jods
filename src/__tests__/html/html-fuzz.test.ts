/**
 * Seeded random check of `jods/html` against a small reference model:
 * the DOM a view should produce, and which nodes must survive an update.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { html, render, type HtmlResult } from "../../html";
import { flush } from "../../index";

/** Seeded PRNG (mulberry32) so a failure replays. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Prim = string | number | boolean | null | undefined;
type Spec =
  | { t: "p"; v: Prim }
  | { t: "arr"; items: Spec[] }
  | { t: "card"; cls: Prim; title: Prim; on: Prim; child: Spec }
  | { t: "list"; rows: { k: Prim; child: Spec }[] }
  | { t: "table"; rows: { id: number; label: string; sel: boolean }[] }
  | { t: "svg"; xs: number[]; child: Spec }
  | { t: "pair"; a: Spec; b: Spec }
  | { t: "bare"; a: Spec; b: Spec };

/** Canonical tree: [tag, sorted attributes, children] or merged text. */
type Canon = string | [string, string[], Canon[]];

const SVG = "http://www.w3.org/2000/svg";
const skip = (v: Prim) => v == null || v === true || v === false;
const attr = (name: string, v: Prim): string[] =>
  v == null || v === false ? [] : [`${name}=${v === true ? "" : String(v)}`];
const part = (v: Prim) => (v == null || v === false ? "" : String(v));

function merge(kids: Canon[]): Canon[] {
  const out: Canon[] = [];
  for (const k of kids) {
    if (k === "") continue;
    const last = out[out.length - 1];
    if (typeof k === "string" && typeof last === "string") out[out.length - 1] = last + k;
    else out.push(k);
  }
  return out;
}

const el = (tag: string, attrs: string[], kids: Canon[]): Canon => [
  tag,
  attrs.slice().sort(),
  merge(kids),
];

/** What the DOM should hold for a spec. `svg` is the parent's namespace. */
function model(s: Spec, svg = false): Canon[] {
  const ns = (tag: string) => (svg ? "svg:" : "") + tag;
  switch (s.t) {
    case "p":
      return skip(s.v) ? [] : [String(s.v)];
    case "arr":
      return s.items.flatMap((i) => model(i, svg));
    case "card":
      return [
        el(
          ns("div"),
          [...attr("class", s.cls), `title=t-${part(s.title)}-${part(s.cls)}`, ...(s.on ? ["hidden="] : [])],
          [el(ns("span"), [], model(s.child, svg)), el(ns("b"), [], ["end"])]
        ),
      ];
    case "list":
      return [
        el(
          ns("ul"),
          [`data-n=${s.rows.length}`],
          s.rows.map((r) =>
            el(ns("li"), [...attr("data-k", r.k), `data-s=${part(r.k)}!`], model(r.child, svg))
          )
        ),
      ];
    case "table":
      return [
        el(ns("table"), [], [
          el(
            ns("tbody"),
            [],
            s.rows.map((r) =>
              el(ns("tr"), attr("class", r.sel ? "danger" : null), [
                el(ns("td"), [], [String(r.id)]),
                el(ns("td"), [], [el(ns("a"), [], [r.label])]),
              ])
            )
          ),
        ]),
      ];
    case "svg":
      return [
        el("svg:svg", [], [
          el(
            "svg:g",
            [],
            s.xs.map((x) => el("svg:circle", [`cx=${x}`, "r=1"], []))
          ),
          el("svg:foreignObject", [], model(s.child, false)),
        ]),
      ];
    case "bare":
      return [...model(s.a, svg), el(ns("hr"), [], []), ...model(s.b, svg)];
    case "pair":
      return [
        el(ns("div"), ["class=pair"], [...model(s.a, svg), el(ns("hr"), [], []), ...model(s.b, svg)]),
      ];
  }
}

const noop = () => {};

/** The same spec as `html` results. One call site per template kind. */
function view(s: Spec): unknown {
  switch (s.t) {
    case "p":
      return s.v;
    case "arr":
      return s.items.map(view);
    case "card":
      return html`<div class=${s.cls} title="t-${s.title}-${s.cls}" ?hidden=${s.on}><span
          >${view(s.child)}</span
        ><b @click=${noop}>end</b></div>`;
    case "list":
      return html`<ul data-n=${s.rows.length}>${s.rows.map(
        (r) => html`<li data-k=${r.k} data-s="${r.k}!">${view(r.child)}</li>`
      )}</ul>`;
    case "table":
      return html`<table><tbody>${s.rows.map(
        (r) =>
          html`<tr class=${r.sel ? "danger" : null}><td>${r.id}</td><td><a @click=${() =>
            r.id}>${r.label}</a></td></tr>`
      )}</tbody></table>`;
    case "svg":
      return html`<svg><g>${s.xs.map(
        (x) => html`<circle cx=${x} r="1"></circle>`
      )}</g><foreignObject>${view(s.child)}</foreignObject></svg>`;
    case "bare":
      // Holes at the root of a nested template.
      return html`${view(s.a)}<hr />${view(s.b)}`;
    case "pair":
      return html`<div class="pair">${view(s.a)}<hr />${view(s.b)}</div>`;
  }
}

const rootView = (s: Spec): HtmlResult => html`<main>${view(s)}</main>`;

function canon(node: Node): Canon[] {
  const out: Canon[] = [];
  for (let c = node.firstChild; c; c = c.nextSibling) {
    if (c.nodeType === 3) out.push((c as Text).data);
    else if (c.nodeType === 1) {
      const e = c as Element;
      out.push(
        el(
          (e.namespaceURI === SVG ? "svg:" : "") + e.localName,
          e.getAttributeNames().map((n) => `${n}=${e.getAttribute(n)}`),
          canon(e)
        )
      );
    }
  }
  return merge(out);
}

function generator(rand: () => number) {
  const pick = (n: number) => Math.floor(rand() * n);
  const one = <T>(a: readonly T[]): T => a[pick(a.length)];
  const prim = (): Prim =>
    one(["a", "b c", "<i>&", "", 0, 7, 1.5, null, undefined, true, false]);
  const many = <T>(max: number, f: () => T) => Array.from({ length: pick(max + 1) }, f);
  const spec = (d: number): Spec => {
    const r = rand();
    if (d <= 0 || r < 0.25) return { t: "p", v: prim() };
    if (r < 0.37) return { t: "arr", items: many(3, () => spec(d - 1)) };
    if (r < 0.55)
      return { t: "card", cls: prim(), title: prim(), on: prim(), child: spec(d - 1) };
    if (r < 0.72)
      return { t: "list", rows: many(5, () => ({ k: prim(), child: spec(d - 1) })) };
    if (r < 0.84)
      return {
        t: "table",
        rows: many(5, () => ({ id: pick(50), label: String(prim()), sel: rand() < 0.3 })),
      };
    if (r < 0.92) return { t: "svg", xs: many(4, () => pick(9)), child: spec(d - 1) };
    return { t: r < 0.96 ? "pair" : "bare", a: spec(d - 1), b: spec(d - 1) };
  };
  /** New values in the same shape: every element must keep its node. */
  const retouch = (s: Spec): Spec => {
    switch (s.t) {
      case "p":
        return { t: "p", v: prim() };
      case "arr":
        return { t: "arr", items: s.items.map(retouch) };
      case "card":
        return { t: "card", cls: prim(), title: prim(), on: prim(), child: retouch(s.child) };
      case "list":
        return { t: "list", rows: s.rows.map((r) => ({ k: prim(), child: retouch(r.child) })) };
      case "table":
        return {
          t: "table",
          rows: s.rows.map(() => ({ id: pick(50), label: String(prim()), sel: rand() < 0.3 })),
        };
      case "svg":
        return { t: "svg", xs: s.xs.map(() => pick(9)), child: retouch(s.child) };
      case "pair":
      case "bare":
        return { t: s.t, a: retouch(s.a), b: retouch(s.b) };
    }
  };
  return { spec, retouch, rand };
}

/** A retouch keeps element count only when no primitive child sits where a template was. */
const elements = (root: Element) => Array.from(root.querySelectorAll("*"));

let root: HTMLElement;

beforeEach(() => {
  document.body.innerHTML = "";
  root = document.createElement("div");
  document.body.appendChild(root);
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("jods/html against a reference model", () => {
  it("renders random view sequences to the modelled DOM and keeps nodes in place", () => {
    const { spec, retouch, rand } = generator(rng(0x51ab1e));
    let steps = 0;
    for (let round = 0; round < 120; round++) {
      root.replaceChildren();
      let s = spec(4);
      for (let step = 0; step < 6; step++) {
        const same = step > 0 && rand() < 0.6;
        const before = elements(root);
        s = same ? retouch(s) : spec(4);
        render(root, rootView(s));
        steps++;
        flush();
        expect(canon(root)).toEqual([el("main", [], model(s))]);
        if (same) {
          // Same shape, new values: every element is the node it was.
          const after = elements(root);
          flush();
          expect(after).toHaveLength(before.length);
          for (let i = 0; i < after.length; i++) expect(after[i]).toBe(before[i]);
        } else if (step > 0) {
          // The root template is one call site, so <main> itself always stays.
          expect(root.firstElementChild).toBe(before[0]);
        }
      }
    }
    flush();
    expect(steps).toBe(720);
  });

  it("keeps a focused, edited input through list changes around it", () => {
    const view = (rows: string[], note: string) =>
      html`<p>${note}</p>
        <ul>
          ${rows.map((r) => html`<li class=${r}><input data-r=${r} /><b>${r}</b></li>`)}
        </ul>`;
    render(root, view(["a", "b", "c"], "n1"));
    const input = root.querySelectorAll("input")[1];
    input.value = "typed";
    input.focus();
    input.setSelectionRange(1, 3);
    let blurred = 0;
    input.addEventListener("blur", () => blurred++);

    for (const [rows, note] of [
      [["a", "b", "c", "d", "e"], "n2"],
      [["x", "y"], "n3"],
      [["x", "y", "z"], "n4"],
    ] as const) {
      render(root, view([...rows], note));
      flush();
      expect(root.querySelectorAll("input")[1]).toBe(input);
      expect(document.activeElement).toBe(input);
      expect(input.value).toBe("typed");
      expect([input.selectionStart, input.selectionEnd]).toEqual([1, 3]);
      expect(input.getAttribute("data-r")).toBe(rows[1]);
    }
    flush();
    expect(blurred).toBe(0);
  });

  it("updates three levels of nested templates in place and swaps one level", () => {
    const leaf = (v: string) => html`<i>${v}</i>`;
    const alt = (v: string) => html`<u>${v}</u>`;
    const mid = (vs: string[], useAlt: boolean) =>
      html`<span>${vs.map((v) => (useAlt ? alt(v) : leaf(v)))}</span>`;
    const top = (groups: string[][], useAlt = false) =>
      html`<div>${groups.map((g) => html`<section>${mid(g, useAlt)}</section>`)}</div>`;

    render(root, top([["a", "b"], ["c"]]));
    const sections = Array.from(root.querySelectorAll("section"));
    const spans = Array.from(root.querySelectorAll("span"));
    const leaves = Array.from(root.querySelectorAll("i"));

    render(root, top([["A", "B", "B2"], ["C"]]));
    flush();
    expect(Array.from(root.querySelectorAll("section"))).toEqual(sections);
    expect(Array.from(root.querySelectorAll("span"))).toEqual(spans);
    const after = Array.from(root.querySelectorAll("i"));
    flush();
    expect(after.map((n) => n.textContent)).toEqual(["A", "B", "B2", "C"]);
    expect([after[0], after[1], after[3]]).toEqual(leaves);

    // A different template at the leaf level replaces only the leaves.
    render(root, top([["A", "B", "B2"], ["C"]], true));
    flush();
    expect(Array.from(root.querySelectorAll("section"))).toEqual(sections);
    expect(Array.from(root.querySelectorAll("span"))).toEqual(spans);
    expect(root.querySelectorAll("i")).toHaveLength(0);
    expect(Array.from(root.querySelectorAll("u"), (n) => n.textContent)).toEqual([
      "A",
      "B",
      "B2",
      "C",
    ]);
    expect(leaves.every((n) => !n.isConnected)).toBe(true);
  });
});

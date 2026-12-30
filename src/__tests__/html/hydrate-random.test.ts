/**
 * @vitest-environment jsdom
 */
// Random templates with the HTML of a server. After jods took it over, the page has to be node for node what
// `jods/html` draws, whatever space and comments the server had, and each click has to reach its function.
// With the values of the server, all of its elements have to be there still. RUNS=20000 SEED=1 makes a long run.
import { expect, it } from "vitest";
import { html, render } from "../../html";
import { html as hydrating } from "../../html/hydrate";

const RUNS = +(process.env.RUNS ?? 400), SEED = +(process.env.SEED ?? Date.now() % 1e6);

function random(seed: number) {
  let a = seed;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const upTo = (n: number) => Math.floor(next() * n);
  return { upTo, one: <T,>(list: readonly T[]) => list[upTo(list.length)] };
}
type Random = ReturnType<typeof random>;

const TEXTS = [" ", " ", "\n  ", ": ", ", ", "a", "Name ", " items", "&nbsp;", "a b ", "…"];
const VALUES = ["", "a", "a b", " ", "b ", " b", 0, 1, 12, 1.5, null, undefined, true, false, "a: b", "\n", "Name", "…"];
// An attribute that only the server has stays. So each kind of element has the same ones in all templates.
const TAGS = ["b", "i", "span", "div"];
/** Gives values. node(): an element of the app for this place. The server has none, and each page has its own. */
type Pick = (() => any) & { node(place: number): Element | null };
type Make = (h: any, pick: Pick) => any;

let places = 0; // how many places for an element of the app this template has
let clicked: any[] = [];

/** A template with random texts, elements, comments, listeners and holes. */
function template(r: Random, deep: number): Make {
  const strings = [""], holes: Make[] = [];
  const add = (text: string) => void (strings[strings.length - 1] += text);
  const hole = (make: Make) => void (holes.push(make), strings.push(""));
  const fill = (inside: number) => {
    for (let n = r.upTo(5); n--; ) {
      const kind = r.upTo(inside > 2 ? 7 : 11);
      if (kind < 3) add(r.one(TEXTS));
      else if (kind < 6) hole((_, pick) => pick());
      else if (kind < 7 && deep < 2) {
        const one = template(r, deep + 1), other = template(r, deep + 1), what = r.upTo(5);
        const row = template(r, deep + 1), place = places++;
        if (what === 0) hole((h, pick) => one(h, pick));
        else if (what === 1) hole((h, pick) => (String(pick()).length % 2 ? one : other)(h, pick));
        else if (what === 2) hole((h, pick) => Array.from({ length: String(pick()).length % 4 }, () => one(h, pick)));
        else if (what === 3) hole((h, pick) => [one(h, pick), pick.node(place), other(h, pick)].slice(String(pick()).length % 3));
        // Rows with a key, in another order each time
        else hole((h, pick) => ["x", "y", "z"].sort(() => (String(pick()).length % 2 ? 1 : -1)).slice(String(pick()).length % 3).map((k) => h`<span key=${k}>${k}</span>${row(h, pick)}`));
      } else if (kind < 8) add("<!-- note -->");
      else if (kind > 9) add("<x-part></x-part>"); // another component: it drew itself already
      else {
        const tag = r.one(TAGS);
        add(`<${tag}`);
        // A new key further inside makes the element again.
        if (!r.upTo(4)) {
          add(" key=");
          hole((_, pick) => pick());
        }
        if (tag === "i") {
          add(" title=");
          hole((_, pick) => pick());
        }
        if (tag === "b") {
          add(" @click=");
          hole((_, pick) => ((v) => () => void clicked.push(v))(pick()));
        }
        add(">");
        fill(inside + 1);
        add(`</${tag}>`);
      }
    }
  };
  fill(deep);
  const texts: any = Object.assign(strings, { raw: strings });
  return (h, pick) => h(texts, ...holes.map((make) => make(h, pick)));
}

/** Values in an order that can be repeated. own: the elements of this page. */
function values(seed: number, own?: Map<string, Element>): Pick {
  const r = random(seed), times = new Map<number, number>();
  const node = (place: number) => {
    const n = (times.get(place) ?? 0) + 1, name = `${place}/${n}`; // each row has its own
    times.set(place, n);
    if (own && !own.has(name)) own.set(name, Object.assign(document.createElement("u"), { textContent: name }));
    return own?.get(name) ?? null;
  };
  return Object.assign(() => r.one(VALUES), { node });
}
function fresh(make: Make, seed: number, own?: Map<string, Element>): HTMLElement {
  const root = document.createElement("main");
  render(root, make(html, values(seed, own)));
  return root;
}
const everything = (root: Element) => [root, ...Array.from(root.querySelectorAll("*"))];

const WAYS: Record<string, (root: Element, r: Random) => void> = {
  "as it is": () => {},
  "with comments": (root, r) => {
    // Also those of jods 4, which stood around what a hole shows
    for (const el of everything(root)) for (const child of Array.from(el.childNodes)) if (!r.upTo(3)) {
      child.before(document.createComment(r.one(["jt#1", " by the server "])));
      child.after(document.createComment("/jt#1"));
    }
  },
  "on lines of their own": (root, r) => {
    for (const el of everything(root)) {
      for (const child of Array.from(el.childNodes)) {
        if (child.nodeType === 3) (child as Text).data = (child as Text).data.replace(/[ \n]+/g, () => r.one([" ", "\n    ", "\n\t"]));
        else if (child.nodeType === 1) {
          if (child.previousSibling?.nodeType !== 3) child.before("\n  ");
          if (child.nextSibling?.nodeType !== 3) child.after("\n  ");
        }
      }
      el.prepend("\n  ");
      el.append("\n");
    }
  },
  "without the space that nobody sees": (root) => {
    for (const el of everything(root)) for (const child of Array.from(el.childNodes)) {
      if (child.nodeType === 8) child.remove();
      if (child.nodeType === 3) (child as Text).data = (child as Text).data.replace(/\s+/g, " ");
    }
    root.normalize();
    for (const el of everything(root)) for (const child of Array.from(el.childNodes)) if (child.nodeType === 3 && !(child as Text).data.trim()) child.remove();
  },
};
/** What the functions behind all clicks say. */
function clicks(root: Element): unknown[] {
  clicked = [];
  root.querySelectorAll("b").forEach((b) => b.dispatchEvent(new Event("click")));
  return clicked;
}
/** The same nodes in the same order, with the same texts and attributes. What is in another component is its own. */
function same(a: Element, b: Element): boolean {
  for (const root of [a, b]) {
    root.querySelectorAll("x-part").forEach((part) => part.replaceChildren());
    root.normalize();
  }
  return a.innerHTML === b.innerHTML || a.isEqualNode(b);
}

it(`shows what a fresh drawing shows (SEED=${SEED})`, () => {
  let stayed = 0;
  for (let i = 0; i < RUNS; i++) {
    places = 0;
    const seed = SEED + i, make = template(random(seed), 0), way = Object.keys(WAYS)[seed % 4];
    const from = fresh(make, seed);
    WAYS[way](from, random(seed));
    from.querySelectorAll("x-part").forEach((part, n) => (part.innerHTML = n % 2 ? "" : "\n<i>its own</i> text"));
    const server = from.innerHTML;
    for (const now of [seed, seed + 1e6]) {
      const root = document.createElement("main");
      root.innerHTML = server;
      const before = Array.from(root.querySelectorAll("*")), own = new Map<string, Element>();
      const say = `seed ${seed}, ${way}, ${now === seed ? "the values of the server" : "other values"}, from ${JSON.stringify(server)}`;
      make(hydrating, values(now, own))[Symbol.for("jods.render")](root, 1);
      if (now === seed) {
        expect(before.every((el) => root.contains(el)), `${say}: the elements stay. Now ${root.innerHTML}`).toBe(true);
        stayed += before.length;
      }
      // First as it was taken over. Then it goes on like any other.
      for (const [n, later] of [now, seed + 2e6, seed + 3e6, now].entries()) {
        if (n) render(root, make(hydrating, values(later, own)));
        const want = fresh(make, later, new Map()), is = root.cloneNode(true) as Element;
        expect(same(is, want.cloneNode(true) as Element), `${say}, then ${later}: is ${root.innerHTML}, right is ${want.innerHTML}`).toBe(true);
        expect(clicks(root), `${say}, then ${later}: clicks`).toEqual(clicks(want));
      }
    }
  }
  expect(stayed).toBeGreaterThan(RUNS / 2);
}, 600_000);

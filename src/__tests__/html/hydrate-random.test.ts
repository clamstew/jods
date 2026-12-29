/**
 * @vitest-environment jsdom
 */
// Random templates: what is taken over from a server must show the same as a fresh drawing, with the
// values of the server and with other ones. RUNS=20000 SEED=1 makes a long run.
// Fixed attributes are not compared, as in other libraries: scripts change them before jods starts.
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

const TEXTS = [" ", " ", "\n  ", ": ", ", ", "a", "Name ", " items", "&nbsp;", "a b "];
const VALUES = ["", "a", "a b", " ", "b ", " b", 0, 1, 12, null, undefined, true, false, "a: b", "\n", "Name"];
const TAGS = ["b", "i", "span", "div"];
/** Gives values. `pick.node(n)` is an element of the app: each page has its own, and a server has none. */
type Pick = (() => any) & { node(n: number): Element | null };
type Make = (h: any, pick: Pick) => any;

let nodes = 0; // how many places for a node of the app this template has

/** A template with random texts, elements, comments and holes. */
function template(r: ReturnType<typeof random>, deep: number): Make {
  const strings = [""], holes: Make[] = [];
  const add = (text: string) => void (strings[strings.length - 1] += text);
  const hole = (make: Make) => void (holes.push(make), strings.push(""));
  const fill = (inside: number) => {
    for (let n = r.upTo(5); n--; ) {
      const kind = r.upTo(inside > 2 ? 7 : 10);
      if (kind < 3) add(r.one(TEXTS));
      else if (kind < 6) hole((_, pick) => pick());
      else if (kind < 7 && deep < 2) {
        const one = template(r, deep + 1), other = template(r, deep + 1), what = r.upTo(4);
        if (what === 0) hole((h, pick) => one(h, pick));
        else if (what === 1) hole((h, pick) => (String(pick()).length % 2 ? one : other)(h, pick));
        else if (what === 2) hole((h, pick) => Array.from({ length: String(pick()).length % 4 }, () => one(h, pick)));
        else {
          const n = nodes++;
          hole((h, pick) => [one(h, pick), pick.node(n), other(h, pick)].slice(String(pick()).length % 3));
        }
      } else if (kind < 8) add("<!-- note -->");
      else {
        const tag = r.one(TAGS);
        // A new key further inside makes the element again.
        if (r.upTo(4)) add(`<${tag}>`);
        else {
          add(`<${tag} key=`);
          hole((_, pick) => pick());
          add(">");
        }
        fill(inside + 1);
        add(`</${tag}>`);
      }
    }
  };
  fill(deep);
  const texts: any = Object.assign(strings, { raw: strings });
  return (h, pick) => h(texts, ...holes.map((make) => make(h, pick)));
}

/** Values in an order that can be repeated. own: the nodes of this page. */
const values = (seed: number, own?: Map<number, Element>): Pick => {
  const r = random(seed);
  const node = (n: number) => {
    if (own && !own.has(n)) own.set(n, Object.assign(document.createElement("u"), { textContent: `node ${n}` }));
    return own ? own.get(n)! : null;
  };
  return Object.assign(() => r.one(VALUES), { node });
};
function fresh(make: Make, seed: number, own?: Map<number, Element>): HTMLElement {
  const root = document.createElement("main");
  render(root, make(html, values(seed, own)));
  return root;
}
const markup = (root: Element) => root.innerHTML;
/** The HTML of a server with jods 4: comments stand around what a hole shows. */
function marked(root: Element, r: ReturnType<typeof random>): string {
  for (const el of [root, ...Array.from(root.querySelectorAll("*"))])
    for (const child of Array.from(el.childNodes)) if (!r.upTo(3)) {
      child.before(document.createComment("jt#1"));
      child.after(document.createComment("/jt#1"));
    }
  return markup(root);
}
const words = (root: Element) => markup(root).replace(/<!--.*?-->/g, "").replace(/(\s|&nbsp;)+/g, " ").replace(/> </g, "><");
/** What `root` shows is what `want` shows. Space that the server had for other values can be left over, but none is missing. */
function shows(root: Element, want: Element): boolean {
  const is = words(root);
  let i = 0;
  for (const c of words(want)) {
    if (is[i] !== c && is[i] === " ") i++;
    if (is[i++] !== c) return false;
  }
  return !is.slice(i).trim();
}

it(`shows what a fresh drawing shows (SEED=${SEED})`, () => {
  let kept = 0;
  for (let i = 0; i < RUNS; i++) {
    nodes = 0;
    const seed = SEED + i, make = template(random(seed), 0);
    for (const now of [seed, seed + 1e6]) {
      const root = document.createElement("main"), server = markup(fresh(make, seed));
      root.innerHTML = seed % 4 ? server : marked(fresh(make, seed), random(seed));
      const before = Array.from(root.querySelectorAll("*")), own = new Map<number, Element>();
      const say = `seed ${seed}, ${now === seed ? "the values of the server" : "other values"}, from ${JSON.stringify(server)}`;
      make(hydrating, values(now, own))[Symbol.for("jods.render")](root, 1);
      if (now === seed && !own.size) {
        expect(markup(root), say).toBe(server);
        const after = Array.from(root.querySelectorAll("*"));
        expect(after.every((el, n) => el === before[n]), `${say}: the elements stay`).toBe(true);
        kept++;
      } else {
        const want = fresh(make, now, new Map());
        expect(shows(root, want), `${say}: shows ${markup(root)}, right is ${markup(want)}`).toBe(true);
      }
      // And it goes on like any other.
      for (const later of [seed + 2e6, seed + 3e6, now]) {
        render(root, make(hydrating, values(later, own)));
        const want = fresh(make, later, new Map());
        expect(shows(root, want), `${say}, then ${later}: shows ${markup(root)}, right is ${markup(want)}`).toBe(true);
      }
    }
  }
  expect(kept).toBeGreaterThan(RUNS / 2);
}, 600_000);

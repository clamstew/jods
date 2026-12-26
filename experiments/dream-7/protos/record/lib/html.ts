import { views } from "./state";
import { steady } from "./steady";

export type Template = { text: TemplateStringsArray; values: unknown[] };
/** One thing between two others: a template, a text, or a node. `at` is its place in the last drawing. */
type Block = { text?: TemplateStringsArray; first: any; last: any; fresh?: any; parts?: Part[]; at?: number };
type Hole = { at: number; value: number; name?: string; pieces: string[] };

const MARK = "\u0001";
const plans = new WeakMap<TemplateStringsArray, { content: DocumentFragment; holes: Hole[]; key?: number }>();

export const html = (text: TemplateStringsArray, ...values: unknown[]): Template => ({ text, values });

function plan(text: TemplateStringsArray) {
  let made = plans.get(text);
  if (made) return made;
  const names: string[] = [];
  let source = text[0];
  for (let i = 1; i < text.length; i++) {
    // Inside of a tag, also inside of quotes
    if (/<[\w-]+(?:[^>"']|"[^"]*"|'[^']*')*(?:"[^"]*|'[^']*)?$/.test(source)) {
      names[i - 1] = /([^\s"'<>=]+)\s*=\s*["']?$/.exec(source)?.[1]!;
      const mark = MARK + (i - 1) + MARK;
      source += source.endsWith("=") ? `"${mark}"` : mark;
    } else source += `<!--${MARK}${i - 1}-->`;
    source += text[i];
  }
  const template = document.createElement("template");
  template.innerHTML = source.trim();
  const { content } = template;
  // Something has to stay at the start, also when the first thing in it changes.
  if (content.firstChild?.nodeType == 8) content.prepend("");
  const holes: Hole[] = [];
  made = { content, holes };
  each(content, (node, at) => {
    if (node.nodeType == 8) {
      if (node.data[0] == MARK) holes.push({ at, value: +node.data.slice(1), pieces: [] });
    } else
      for (const { name, value } of [...node.attributes]) {
        const pieces = value.split(MARK);
        if (pieces.length < 2) continue;
        node.removeAttribute(name);
        if (name == "key") made!.key = +pieces[1];
        else holes.push({ at, value: +pieces[1], name: names[+pieces[1]] ?? name, pieces });
      }
  });
  if (process.env.NODE_ENV !== "production") {
    const found = holes.reduce((n, { pieces }) => n + (pieces.length >> 1 || 1), +(made.key != null));
    if (found != text.length - 1)
      throw new Error(`html: a \${} is at a place that cannot change, such as a tag name, a comment or the text of a <textarea>: ${source.replaceAll(MARK, "$")}`);
  }
  plans.set(text, made);
  return made;
}

function each(root: globalThis.Node, visit: (node: any, at: number) => void) {
  const walk = document.createTreeWalker(root, 129); // elements and comments
  for (let at = 0; walk.nextNode(); at++) visit(walk.currentNode, at);
}

class Part {
  was: any;
  fn?: (event: Event) => void;
  blocks = new Map<any, Block>();
  constructor(public node: any, public hole: Hole) {
    if (hole.name?.[0] == "@") node.addEventListener(hole.name.slice(1), this);
  }

  handleEvent(event: Event) {
    if (event.type == "submit") event.preventDefault();
    this.fn?.call(this.node, event);
  }

  set(values: any[]) {
    const { node, hole: { name, pieces, value } } = this;
    if (!name) return show(this, values[value]);
    let now = values[value];
    if (pieces.length > 3 || pieces[0] || pieces[2]) now = pieces.map((piece, i) => (i % 2 ? (values[+piece] ?? "") : piece)).join("");
    const rest = name.slice(1);
    if (name[0] == "@") this.fn = now;
    else if (name[0] == ".") {
      // Compared with the page, because people type into it.
      if (rest == "value") now = `${now ?? ""}`;
      if (node[rest] !== now) node[rest] = now;
    } else if (now !== this.was) {
      if (name[0] == "?") node.toggleAttribute(rest, !!now);
      else if (now == null || now === false) node.removeAttribute(name);
      else node.setAttribute(name, now === true ? "" : now);
    }
    this.was = now;
  }
}

function make(item: any): Block {
  if (!item.values) {
    const node = item.nodeType ? item : new Text(item);
    return { first: node, last: node, fresh: node };
  }
  const { content, holes } = plan(item.text);
  const fresh = document.importNode(content, true);
  const parts: Part[] = [];
  let i = 0;
  each(fresh, (node, at) => {
    while (holes[i]?.at == at) parts.push(new Part(node, holes[i++]));
  });
  return { text: item.text, first: fresh.firstChild, last: fresh.lastChild, fresh, parts };
}

/** Puts what is in one ${} on the page, in front of the comment that marks its end. */
function show(part: Part, value: any) {
  if (value === part.was && typeof value != "object") return;
  part.was = value;
  const old = part.blocks;
  const next = (part.blocks = new Map<any, Block>());
  const items = (Array.isArray(value) ? value.flat(9) : [value]).filter((item) => item != null && typeof item != "boolean");
  let moved = false;
  items.forEach((item, i) => {
    const { text, values } = item.values ? (item as Template) : ({} as any);
    let key = (values && values[plan(text).key!]) ?? i;
    if (next.has(key)) {
      if (process.env.NODE_ENV !== "production") console.error("html: two rows have the same key", key);
      key = {};
    }
    let block = old.get(key);
    // The same template, the same node, or a text for a text
    if (block && block.text === text && (text || block.first === item || (!item.nodeType && block.first.nodeType == 3))) old.delete(key);
    else block = make(item);
    if (text) for (let n = block.parts!.length; n--; ) block.parts![n].set(values);
    else if (!item.nodeType && block.first.data !== `${item}`) block.first.data = item;
    if (block.at !== i) moved = true;
    next.set(key, block);
  });
  for (const block of old.values()) through(block, (node) => node.remove());
  if (!moved) return;
  const blocks = [...next.values()];
  const stay = steady(blocks.map((block) => block.at));
  let end = part.node;
  for (let i = blocks.length; i--; ) {
    const block = blocks[i];
    if (block.fresh) end.before(block.fresh);
    else if (!stay.has(i)) through(block, (node) => end.parentNode[end.parentNode.moveBefore ? "moveBefore" : "insertBefore"](node, end));
    block.fresh = null;
    block.at = i;
    end = block.first;
  }
}

function through(block: Block, visit: (node: any) => void) {
  for (let node = block.first, next; ; node = next) {
    next = node.nextSibling;
    visit(node);
    if (node === block.last) return;
  }
}

/** Draws `view()` into `into` now, and again after each turn that changed a state. */
export function draw(view: () => unknown, into: Element | string = "#app"): () => void {
  const root = typeof into == "string" ? document.querySelector(into)! : into;
  const end = new Comment();
  root.append(end);
  const part = new Part(end, { at: 0, value: 0, pieces: [] });
  const run = () => {
    const focus = document.activeElement as HTMLElement | null;
    show(part, view());
    // A row that moved loses the focus in browsers without moveBefore().
    if (focus?.isConnected && focus != document.activeElement) focus.focus();
  };
  views.add(run);
  run();
  return () => views.delete(run);
}

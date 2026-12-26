import { PAINT } from "./paint";

export interface Result {
  strings: TemplateStringsArray;
  values: unknown[];
  [PAINT]: typeof draw;
}
type Part = { path: number[]; hole: number; name?: string; texts?: string[] };
type Template = { content: DocumentFragment; parts: Part[]; key?: number };
/** A drawn template. `last` stays its last node, whatever happens inside. */
type Drawn = { of: Template; key: unknown; all: any[]; old: unknown[]; nodes: ChildNode[] };
/** A place for a value. Its text node holds a text, or stands behind what is drawn before it. */
type Place = { end: Text; now: Drawn[]; node?: any };

const MARK = "\u0001";
const templates = new WeakMap<TemplateStringsArray, Template>();

function read(strings: TemplateStringsArray): Template {
  let text = "";
  let tag = false;
  let quote = "";
  const names: (string | undefined)[] = [];
  strings.forEach((string, i) => {
    string = string.replace(/<!--[^]*?-->/g, "");
    for (let at = 0; at < string.length; at++) {
      const sign = string[at];
      if (quote) quote = sign === quote ? "" : quote;
      else if (tag) (tag = sign !== ">"), (quote = /["']/.test(sign) ? sign : "");
      else tag = sign === "<" && /[a-z/]/i.test(string[at + 1]);
    }
    text += string;
    if (i === strings.length - 1) return;
    names.push(tag ? /([^\s"'>=]+)\s*=\s*("[^"]*|'[^']*|[^\s"'>]*)$/.exec(text)?.[1] : undefined);
    if (tag && !names[i]) throw new Error(`A value has no attribute: ${text.slice(-60)}\${…}`);
    text += tag ? MARK : `<!--${MARK}-->`;
  });
  const holder = document.createElement("template");
  // A line break between two tags, or between a tag and a value, is no text.
  holder.innerHTML = text.replace(/(^|>)\s*\n\s*(?=<|$)/g, "$1");
  const parts: Part[] = [];
  let hole = 0;
  let key: number | undefined;
  const walk = (node: any, path: number[]) => {
    for (const { name, value } of [...(node.attributes || [])]) {
      if (!value.includes(MARK)) continue;
      const texts = value.split(MARK);
      const real = names[hole]!;
      node.removeAttribute(name);
      if (real === "key") key = hole;
      else parts.push({ path, hole, name: real, texts });
      hole += texts.length - 1;
    }
    node.childNodes.forEach((child: any, i: number) => {
      if (child.nodeType === 8) {
        child.replaceWith("");
        node.insertBefore(document.createTextNode(""), node.childNodes[i] || null);
        parts.push({ path: [...path, i], hole: hole++ });
      } else walk(child, [...path, i]);
    });
  };
  walk(holder.content, []);
  // A <select> takes its value only after its options.
  parts.sort((a, b) => +(a.name === ".value") - +(b.name === ".value"));
  return { content: holder.content, parts, key };
}

const first = (one: Drawn): ChildNode => {
  const place = one.all.find((all) => all.end === one.nodes[0]) as Place | undefined;
  return place?.now[0] ? first(place.now[0]) : place?.node || one.nodes[0];
};
const last = (one: Drawn) => one.nodes[one.nodes.length - 1];
const each = (one: Drawn, fn: (node: any) => void) => {
  const end = last(one);
  for (let node: any = first(one), next; node; node = next) {
    next = node === end ? null : node.nextSibling;
    fn(node);
  }
};
const put = (one: Drawn, before: any) => {
  const parent = before.parentNode;
  each(one, (node) => (parent.moveBefore && node.isConnected && parent.isConnected ? parent.moveBefore(node, before) : parent.insertBefore(node, before)));
};

class Listener {
  fn: any;
  handleEvent(event: Event) {
    if (event.type === "submit") event.preventDefault();
    this.fn?.call(event.currentTarget, event);
  }
}

function make(of: Template, key: unknown): Drawn {
  const content = document.importNode(of.content, true);
  const all = of.parts.map(({ path, name }) => {
    const node: any = path.reduce<any>((node, i) => node.childNodes[i], content);
    if (!name) return { end: node, now: [] };
    if (name[0] !== "@") return node;
    const listener = new Listener();
    node.addEventListener(name.slice(1), listener);
    return listener;
  });
  const one = { of, key, all, old: [], nodes: [...content.childNodes] };
  return one;
}

function fill(one: Drawn, values: any[]) {
  one.of.parts.forEach(({ hole, name, texts }, i) => {
    const at = one.all[i];
    let value = values[hole];
    if (!name) return set(at, value);
    if (texts!.length > 2 || texts![0] || texts![1]) value = texts!.reduce((text, more, i) => text + (values[hole + i - 1] ?? "") + more);
    const sort = name[0];
    const real = name.slice(1);
    if (sort === "@") return (at.fn = value);
    // What a person typed or clicked is newer than what was drawn last.
    if (sort === "." && /^(value|checked)$/.test(real)) return at[real] !== value && (at[real] = value ?? "");
    if (Object.is(one.old[i], value) && i in one.old) return;
    one.old[i] = value;
    if (sort === ".") at[real] = value;
    else if (sort === "?") at.toggleAttribute(real, !!value);
    else if (value == null || value === false) at.removeAttribute(name);
    else at.setAttribute(name, value === true ? "" : value);
  });
}

function set(place: Place, value: any) {
  const list: Result[] = value?.strings ? [value] : Array.isArray(value) ? value.flat(9).filter((one) => one != null && typeof one !== "boolean") : [];
  if (place.node && place.node !== value) (place.node = place.node.remove()), 0;
  if (list.length || place.now.length) arrange(place, list);
  if (value instanceof Node) {
    if (place.node !== value) place.end.before((place.node = value));
    value = "";
  }
  const text = value == null || typeof value === "boolean" || Object(value) === value ? "" : "" + value;
  if (place.end.data !== text) place.end.data = text;
}

const plain = ((strings: any) => strings)`${0}`; // a text in a list
function arrange(place: Place, list: any[]) {
  const old = place.now;
  const known = new Map(old.map((one) => [one.key, one]));
  const now: Drawn[] = [];
  const more: Drawn[] = [];
  list.forEach((result, i) => {
    if (!result.strings) result = { strings: plain, values: [result] };
    let of = templates.get(result.strings);
    if (!of) templates.set(result.strings, (of = read(result.strings)));
    const key = of.key === undefined ? MARK + i : result.values[of.key];
    let one = known.get(key);
    if (one?.of === of) known.delete(key);
    else more.push((one = make(of, key)));
    fill(one, result.values);
    now.push(one);
  });
  known.forEach((one) => each(one, (node) => node.remove()));
  place.now = now;
  // From both ends: a swap, a sort upside down and a removed row move only what has to move.
  const gone = new Set(known.values());
  const was: (Drawn | null)[] = gone.size ? old.filter((one) => !gone.has(one)) : old.slice();
  const fresh = new Set(more);
  const focus: any = document.activeElement;
  let a = 0, b = was.length - 1, c = 0, d = now.length - 1;
  let end: any = place.end;
  while (c <= d) {
    if (a <= b && !was[a]) a++;
    else if (a <= b && !was[b]) b--;
    else if (a <= b && was[a] === now[c]) a++, c++;
    else if (a <= b && was[b] === now[d]) (end = first(now[d])), b--, d--;
    else if (a <= b && was[a] === now[d]) put(now[d], end), (end = first(now[d])), a++, d--;
    else {
      const one = now[c++];
      const at = a <= b ? first(was[a]!) : end;
      if (!fresh.has(one)) was[was.indexOf(one, a)] = null;
      put(one, at);
    }
  }
  if (focus !== document.activeElement && focus?.isConnected) focus.focus();
}

function draw(root: any, result: unknown) {
  if (!root[PAINT]) {
    root[PAINT] = draw;
    root.replaceChildren((root._place = { end: document.createTextNode(""), now: [] }).end);
  }
  set(root._place, result);
}
export const html = (strings: TemplateStringsArray, ...values: unknown[]): Result => ({ strings, values, [PAINT]: draw });
export const render = (root: ParentNode, result: Result) => {
  if (!result?.[PAINT]) throw new TypeError("html`...` result required");
  draw(root, result);
};

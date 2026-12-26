import { flush, now, pages, pure, read, state } from "./state";
import { node, type Child, type Node as VNode } from "./jsx-runtime";

const none: VNode[] = [];
/** Keys for elements without a key: their place. Objects, so that no key of an app is the same. */
const places: object[] = [];

/** The nodes for what stands in JSX: without gaps, and each with a key. */
function list(children: any[], isList: boolean): VNode[] {
  const nodes: VNode[] = [];
  for (let i = 0; i < children.length; i++) {
    let child = children[i];
    if (child == null || typeof child === "boolean") continue;
    if (typeof child === "function") throw new TypeError("A function is shown in the page. Call it: {total()} instead of {total}");
    if (Array.isArray(child)) child = node("", {}, undefined, child, true);
    else if (typeof child !== "object") child = node("#", none, undefined, String(child));
    else if (!("kids" in child)) throw new TypeError(`An object is shown in the page: ${JSON.stringify(child)}. Show one of its fields.`);
    else if (isList && child.key === undefined) throw new Error(`Each <${child.type}> in a list needs a key: <${child.type} key={item.id}>`);
    else if (child.at !== undefined) child = { ...child, dom: undefined }; // the same element object twice
    child.at = child.key ?? (places[i] ??= {});
    nodes.push(child);
  }
  return nodes;
}

const isText = (kids: any) => typeof kids === "string";

/** Takes a node away. What is inside goes with it, and only hears of it. */
function drop({ leave, kids, dom }: VNode, isInside?: unknown) {
  leave?.();
  if (!isText(kids)) for (const kid of kids) drop(kid, isInside || dom);
  if (!isInside) dom?.remove();
}

const sameKeys = (before: VNode[], after: VNode[]) => {
  if (before.length !== after.length) return false;
  for (let i = after.length; i--; ) if (before[i].at !== after[i].at) return false;
  return true;
};

/**
 * Makes the elements for `after` out of those for `before`. Goes from the last to the first. Gives the first one.
 * `moves`: they could be in another place than before.
 */
function patchAll(parent: Element, before: VNode[], after: VNode[], next: Node | null, moves: boolean): Node | null {
  let old: (VNode | undefined)[] = before;
  if (!sameKeys(before, after)) {
    moves = true;
    const byKey = new Map<unknown, VNode>();
    for (const one of before) byKey.set(one.at, one);
    const seen = new Set();
    old = after.map(({ at }) => (seen.add(at), byKey.get(at)));
    if (seen.size < after.length) throw new Error(`Two elements in one list have the same key: ${after.map((one) => one.key)}`);
    for (const one of before) if (!seen.has(one.at)) drop(one);
  }
  for (let i = after.length; i--; ) next = patch(parent, old[i], after[i], next, moves);
  return next;
}

function patch(parent: Element, before: VNode | undefined, after: VNode, next: Node | null, moves: boolean): Node | null {
  if (before && before.type !== after.type) {
    drop(before);
    before = undefined;
  }
  const { type, props } = after;
  if (!type) return patchAll(parent, before?.kids ?? none, (after.kids = list(after.kids, after.isList)), next, moves);

  let dom = before?.dom;
  if (type === "#") {
    if (!dom) dom = document.createTextNode(after.kids);
    else if (before!.kids !== after.kids) dom.data = after.kids;
  } else {
    dom ??=
      type === "svg" || (parent instanceof SVGElement && parent.localName !== "foreignObject")
        ? document.createElementNS("http://www.w3.org/2000/svg", type)
        : document.createElement(type);
    if (!before && props.bind) {
      dom.addEventListener("input", input); // before an onInput of the app, which sees the new state
      dom.addEventListener("change", leave);
      dom.addEventListener("blur", leave);
    }
    const old = before ? before.props : none as any;
    for (const name in props) if (props[name] !== old[name] && name !== "children") set(dom, name, props[name]);
    for (const name in old) if (!(name in props)) set(dom, name, undefined);
    inside(dom, before?.kids ?? none, after);
    if (type === "input" || type === "select" || type === "textarea") field(dom, props);
    else if (props.bind) throw new Error(`<${type}> has no value to bind`);
    after.leave = before ? before.leave : props.ref?.(dom);
  }
  after.dom = dom;
  if (moves || !before) {
    // Put it in front of `next`. If only one element is in between, that one is out of place and moves later.
    const here = next ? next.previousSibling : parent.lastChild;
    if (here !== dom && (!here || here.previousSibling !== dom))
      if (dom.parentNode === parent && "moveBefore" in parent) (parent as any).moveBefore(dom, next);
      else parent.insertBefore(dom, next);
  }
  return dom;
}

/** The children of an element. A single text needs no node of its own. */
function inside(dom: Element, before: any, after: VNode) {
  const { kids } = after;
  const only = isText(kids) ? kids : kids?.length === 1 && kids[0]; // a text if the same element was drawn before
  if (isText(only) || typeof only === "number") {
    after.kids = String(only);
    if (before === after.kids) return;
    if (!isText(before)) for (const one of before) drop(one, true);
    dom.textContent = after.kids;
    return;
  }
  after.kids = kids ? list(kids, false) : none;
  if (isText(before)) {
    dom.textContent = "";
    before = none;
  }
  patchAll(dom, before, after.kids, null, false);
}

const types: Record<string, string> = {};
const names: Record<string, string> = { className: "class", htmlFor: "for" };

function set(dom: any, name: string, value: any) {
  if (name === "bind" || name === "ref" || name === "children") return;
  if ((name === "value" || name === "checked") && /^(input|select|textarea)$/.test(dom.localName)) return;
  if (name.startsWith("on")) {
    if (value && typeof value !== "function") throw new TypeError(`${name} needs a function: ${name}={() => …}`);
    const type = (types[name] ??= name.slice(2).toLowerCase());
    dom.$on ??= {};
    if (!(type in dom.$on)) dom.addEventListener(type, handle);
    dom.$on[type] = value;
    return;
  }
  name = names[name] ?? name;
  const own = dom.localName.includes("-") && name in dom; // an element of your own takes any value
  if (own) dom[name] = value;
  else if ((typeof value === "object" && value) || typeof value === "function") throw new TypeError(`${name} needs a text or a number, not ${JSON.stringify(value) ?? "a function"}`);
  else if (value == null || (value === false && !name.includes("-"))) dom.removeAttribute(name);
  else dom.setAttribute(name, value === true && !name.includes("-") ? "" : value);
}

function handle(this: any, event: Event) {
  if (event.type === "submit") event.preventDefault(); // the page stays
  this.$on[event.type]?.call(this, event);
}

/** Fields need their value last: after `type`, `min` and the options are there. */
function field(dom: any, props: any) {
  const { type } = dom;
  const isBox = /^(checkbox|radio)$/.test(type);
  const isButton = /^(hidden|submit|button|reset|image)$/.test(type);
  if ((isBox || isButton) && "value" in props) dom.setAttribute("value", props.value);
  if (isButton) return;
  if (props.bind) return bind(dom, props.bind);
  const name = isBox ? "checked" : "value";
  if (!(name in props)) return;
  const sees = props.onInput || ((isBox || dom.localName === "select") && props.onChange); // a text only has "change" when it is left
  if (!(sees || props.readOnly || props.readonly || props.disabled))
    throw new Error(`A field with ${name} loses what people type. Use bind={() => item.name}, or add onInput.`);
  const value = isBox ? !!props[name] : String(props[name] ?? "");
  if (dom[name] !== value) dom[name] = value;
}

function bind(dom: any, get: () => any) {
  dom.$get = get;
  const value = find(dom);
  const { type } = dom;
  const wanted = type === "checkbox" ? "boolean" : numbers.test(type) ? "number" : "string";
  if (type === "file" || (typeof value !== wanted && (value != null || wanted === "boolean")))
    throw new TypeError(`bind: ${String(read.key)} is ${JSON.stringify(value)}, that does not fit a field of type ${type}`);
  if (type === "radio") dom.checked = dom.value === value;
  else if (wanted === "boolean") dom.checked = value;
  else if (typed(dom) !== (value ?? (wanted === "number" ? null : ""))) dom.value = value ?? "";
}

const numbers = /^(number|range)$/;

/** The value of a field as it is in the state. */
const typed = (dom: any) => {
  if (dom.type === "checkbox") return dom.checked;
  if (!numbers.test(dom.type)) return dom.value;
  return Number.isNaN(dom.valueAsNumber) ? null : dom.valueAsNumber;
};

/** Reads what the field is bound to. After it, `read` knows where that is. */
const find = (dom: any) => {
  read.count = 0;
  const value = typeof dom.$get === "function" ? dom.$get() : undefined;
  if (read.count !== 1 || (value !== read.value && read.value != null))
    throw new Error("bind needs a function that reads one property of a state: bind={() => item.name}");
  return value;
};

function input(this: any) {
  find(this);
  const { from, key } = read;
  now.step = this.$visit ??= {}; // everything typed until the field is left is one step for undo
  (state(from) as any)[key] = typed(this);
}

function leave(this: any) {
  this.$visit = undefined;
}

/** Shows `view` in an element, and again after each change. Gives a function that takes it away. */
export function mount(where: string | Element, view: () => Child) {
  const root = typeof where === "string" ? document.querySelector(where) : where;
  if (!root) throw new Error(`mount: there is no ${where} in the page`);
  let before: VNode[] = [];
  const show = (after: VNode[]) => {
    const active = document.activeElement as HTMLElement | null;
    patchAll(root, before, after, null, false);
    before = after;
    if (active !== document.activeElement && active?.isConnected) active.focus({ preventScroll: true });
  };
  const draw = () => show(list([pure(view)], false));
  root.textContent = "";
  draw();
  pages.add(draw);
  return () => {
    pages.delete(draw);
    show([]);
  };
}

/** Draws what has changed, and puts the focus on an element, also if it is new. */
export function focus(selector: string) {
  flush();
  const element = document.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`focus: there is no ${selector} in the page`);
  element.focus();
}

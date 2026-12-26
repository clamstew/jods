/**
 * The page is an HTML file. Its attributes hold names, paths and calls, never operators:
 *
 *   :attribute="path"         sets an attribute, `:text` the text
 *   @event="call(item, 1)"    calls a function, `event` is the event
 *   bind="item.name"          a field shows and changes a value. `bind.lazy` changes it when the field is left
 *   if="path"                 the element is only there while this is true
 *   <template each="item of list.items">   one copy of its element for each item. `item.id` is the key
 *   {path}                    text, only inside of a <template>
 *
 * State is plain data. The page is drawn after each event and after the promise that a handler returns.
 * Everywhere else (setInterval, a socket): change the data and call `draw()`.
 */
declare const process: { env: { NODE_ENV?: string } };

/** `$` has the names of the page or of the component, the rest are the variables of `each`. */
type Scope = Record<string, any>;
type Get = (scope: Scope) => any;
type Expression = { text: string; get: Get; put?: (scope: Scope, value: unknown) => void };
type Bind = Expression & {
  kind: typeof TEXT | typeof ATTRIBUTE | typeof EVENT | typeof FIELD | typeof IF | typeof EACH;
  /** How to get there from the root of the block: the index of the child on each level. */
  path: number[];
  /** Name of the attribute, the event or the variable of `each`. */
  name: string;
  block?: Block;
};
type Block = { root: Element; binds: Bind[] };
type Row = { el: Element; scope: Scope; block: Block; nodes: Node[]; last: any[]; index: number };

const TEXT = 0,
  ATTRIBUTE = 1,
  EVENT = 2,
  FIELD = 3,
  IF = 4,
  EACH = 5;
const rows = new Set<Row>();
const hooks = new Set<() => void>();
const components = new Map<string, unknown>();
let event: Event | undefined;
let waits = false;
let drawn = 0;

/** Draws the page soon. Events do this by themselves. */
export function draw() {
  if (waits) return;
  waits = true;
  queueMicrotask(flush);
}

function flush() {
  waits = false;
  drawn++;
  for (const hook of hooks) hook();
  for (const row of rows) drawRow(row);
}

/** Runs before the page is drawn, for example to save what changed. */
export function beforeDraw(hook: () => void) {
  hooks.add(hook);
}

/** Connects the HTML with these names. It throws when the HTML uses a name that is not there. */
export function page<T extends object>(names: T, root: Element = document.body): T {
  const row = mount(root, compile(root, names, []), { $: names }, true);
  for (const hook of hooks) hook();
  drawRow(row);
  rows.add(row);
  addEventListener("pagehide", flush);
  if (process.env.NODE_ENV !== "production") watchForgottenDraw(row);
  return names;
}

/** An element of your own: `<template id="tag-name">` has its content, and the fields and methods of the class are its names. */
export function component(tag: string, type: new () => HTMLElement) {
  const content = document.querySelector<HTMLTemplateElement>(`template#${tag}`)?.content;
  if (!content) throw Error(`<${tag}> needs a <template id="${tag}"> in the page`);
  components.set(tag, content);
  let block: Block | undefined;
  const root = document.createElement("div");
  root.append(document.importNode(content, true));
  customElements.define(
    tag,
    class extends (type as any) {
      connectedCallback() {
        this.row ??= (() => {
          block ??= compile(root, this, []);
          const filled = !!this.firstElementChild;
          if (!filled) this.append(...document.importNode(root, true).childNodes);
          return mount(this as any, block, { $: this }, filled);
        })();
        drawRow(this.row);
        rows.add(this.row);
        super.connectedCallback?.();
      }
      disconnectedCallback() {
        rows.delete(this.row);
        super.disconnectedCallback?.();
      }
    } as any
  );
}

// ---- Names, paths and calls. This is a small part of TypeScript, so check.mjs can give it to tsc as it is.

const words: Record<string, unknown> = { true: true, false: false, null: null };

function parse(text: string, names: object, variables: string[], where: () => string): Expression {
  const parts = text.match(/'[^']*'|-?\d+(\.\d+)?|[\w$]+|\?\.|\S/g) ?? [];
  let at = 0;
  let put: Expression["put"];
  const one = (): Get => {
    const part = parts[at++] ?? "";
    if (part === "!") {
      const get = one();
      return (scope) => !get(scope);
    }
    if (/^['\d-]./.test(part) || /^\d/.test(part)) {
      const value = part[0] === "'" ? part.slice(1, -1) : Number(part);
      return () => value;
    }
    if (part in words) return () => words[part];
    let get: Get;
    let owner: Get | undefined;
    let key = part;
    if (variables.includes(part)) get = (scope) => scope[part];
    else if (part === "event") get = () => event;
    else if (part in names) {
      get = (scope) => scope.$[part];
      owner = (scope) => scope.$;
    } else
      throw Error(
        process.env.NODE_ENV !== "production"
          ? `"${part}" is not a name of this page${hint(part, [...variables, ...Object.keys(names)])}, in ${where()}`
          : text
      );
    for (;;) {
      const next = parts[at];
      if (next === "." || next === "?.") {
        const from = (owner = get);
        const name = (key = parts[at + 1]!);
        at += 2;
        put = (scope, value) => (from(scope)[name] = value);
        get =
          next === "."
            ? (scope) => {
                const of = from(scope);
                const value = of[name];
                if (
                  process.env.NODE_ENV !== "production" &&
                  value === undefined &&
                  !(name in Object(of))
                )
                  throw Error(`"${name}" is not there${hint(name, Object.keys(of))}`);
                return value;
              }
            : (scope) => from(scope)?.[name];
      } else if (next === "(") {
        const args: Get[] = [];
        for (at++; parts[at] !== ")"; ) {
          args.push(one());
          if (parts[at] === ",") at++;
          else if (parts[at] !== ")")
            throw Error(
              process.env.NODE_ENV !== "production" ? `"${text}" needs a ")" in ${where()}` : text
            );
        }
        at++;
        const [from, name, fn] = [owner, key, get];
        put = owner = undefined;
        get = (scope) => {
          const self = from?.(scope);
          const values = args.map((arg) => arg(scope));
          return self ? self[name](...values) : fn(scope)(...values);
        };
      } else return get;
    }
  };
  const get = one();
  if (at < parts.length)
    throw Error(
      process.env.NODE_ENV !== "production"
        ? `"${text}" should be a name, a path or a call. Put "${parts[at]}" into a function of the script, in ${where()}`
        : text
    );
  return { text, get, put };
}

/** The names that are there, the closest one first. */
function hint(wrong: string, names: string[]) {
  const pairs = (word: string) =>
    [...word.toLowerCase()].map((letter, i, all) => letter + (all[i + 1] ?? ""));
  const score = (name: string) =>
    pairs(name).filter((pair) => pairs(wrong).includes(pair)).length / name.length;
  const all = names.sort((a, b) => score(b) - score(a)).slice(0, 12);
  return `. ${all[0] && score(all[0]) > 0.4 ? `Did you mean "${all[0]}"? ` : ""}There is: ${all.join(", ")}`;
}

const show = (el: Element) => (el.cloneNode() as Element).outerHTML.replace(/<\/.*/, "");

// ---- From the HTML to a list of what has to be done

function compile(root: Element, names: object, variables: string[], isIf = false): Block {
  const binds: Bind[] = [];
  const live = root.isConnected;
  const visit = (el: Element, path: number[]) => {
    const tag = () => show(el);
    const add = (kind: Bind["kind"], text: string, name = "", more: Partial<Bind> = {}) =>
      binds.push({ kind, path, name, ...parse(text, names, variables, tag), ...more });
    const condition = el.getAttribute("if");
    if (condition != null && !(isIf && el === root)) {
      if (el === root)
        throw Error(
          process.env.NODE_ENV !== "production"
            ? `"if" does not work here. Leave the item out of the list: ${tag()}`
            : "if"
        );
      return add(IF, condition, "", { block: compile(el, names, variables, true) });
    }
    if (el instanceof HTMLTemplateElement) {
      const each = el.getAttribute("each");
      if (each == null) return;
      const [, name, list] = /^\s*([\w$]+)\s+of\s+(.+)$/.exec(each) ?? [];
      const item = el.content.firstElementChild;
      if (!name || !item || item.nextElementSibling)
        throw Error(
          process.env.NODE_ENV !== "production"
            ? `${tag()} should be <template each="item of list"> with one element inside`
            : each
        );
      const block = compile(item, names, [...variables, name]);
      add(EACH, list!, name, { block });
      return el.replaceWith(document.createComment(each));
    }
    for (const { name, value } of [...el.attributes]) {
      if (name[0] === ":") add(name === ":text" ? TEXT : ATTRIBUTE, value, name.slice(1));
      else if (name[0] === "@") add(EVENT, value, name.slice(1));
      else if (name === "bind" || name === "bind.lazy") {
        add(FIELD, value, name === "bind" ? "input" : "change");
        if (!binds.at(-1)!.put)
          throw Error(
            process.env.NODE_ENV !== "production"
              ? `"${value}" should be a path such as "item.name" in ${tag()}`
              : value
          );
      } else continue;
      if (!live) el.removeAttribute(name);
    }
    if (components.has(el.localName)) return;
    el.childNodes.forEach((node, i) => {
      if (node instanceof Element) visit(node, [...path, i]);
      else if (!live && node instanceof Text && /\{.+\}/s.test(node.data)) {
        // Only in a <template>: elsewhere it could be a text that a person wrote and a server sent
        const text = node.data.trim();
        const parts = node.data
          .split(/\{([^}]*)\}/)
          .map((part, i) => (i % 2 ? parse(part, names, variables, tag).get : () => part));
        const get =
          parts.length === 3 && node.data === text && text[0] === "{" && text.at(-1) === "}"
            ? parts[1]!
            : (scope: Scope) => parts.map((part) => part(scope) ?? "").join("");
        binds.push({ kind: TEXT, path: [...path, i], name: "", text, get });
      }
    });
  };
  visit(root, []);
  return { root, binds };
}

// ---- One copy of a block in the page

function mount(el: Element, block: Block, scope: Scope, fromServer = false): Row {
  const nodes = block.binds.map(({ path, kind }) => {
    let node: Node = el;
    for (let i of path) {
      let child = node.firstChild;
      while (i-- && child) child = child.nextSibling;
      // HTML from a server has no node for an empty text
      node = child ?? node.appendChild(document.createTextNode(""));
    }
    // A list from a server starts with its first row where the template has its place
    return kind === EACH && node instanceof Element
      ? node.parentNode!.appendChild(document.createTextNode(""))
      : node;
  });
  const row: Row = { el, scope, block, nodes, last: [], index: 0 };
  block.binds.forEach((bind, i) => {
    if (bind.kind === EVENT) listen(nodes[i]!, bind.name, row, bind);
    if (bind.kind === FIELD) {
      const field = nodes[i] as HTMLInputElement;
      const store = () => bind.put!(row.scope, (row.last[i] = read(field)));
      // Before the @events of this element, so that they see the new value
      field.addEventListener(bind.name, () => (store(), draw()), true);
      // What is in the field and could not be read as a number is replaced when the field is left
      field.addEventListener("blur", () => write(field, row.last[i]));
      if (fromServer && typedBefore(field)) store();
    }
  });
  return row;
}

/** Someone used this field before the script ran. */
function typedBefore(field: HTMLInputElement | HTMLSelectElement) {
  if ("options" in field) {
    const { defaultSelected } = field.selectedOptions[0] ?? {};
    return !defaultSelected && !!field.querySelector("[selected]");
  }
  return /^(checkbox|radio)$/.test(field.type)
    ? field.checked !== field.defaultChecked
    : field.value !== field.defaultValue;
}

function listen(node: Node, name: string, row: Row, bind: Bind) {
  node.addEventListener(name, (now) => {
    if (name === "submit") now.preventDefault();
    draw();
    event = now;
    const result = bind.get(row.scope);
    event = undefined;
    if (process.env.NODE_ENV !== "production" && typeof result === "function")
      throw Error(`Write ${bind.text}() with brackets in ${show(node as Element)}`);
    if (typeof result?.finally === "function") result.finally(draw);
  });
}

function read(field: HTMLInputElement) {
  if (field.type === "checkbox") return field.checked;
  // An empty number is null, never 0 or NaN
  if (field.type === "number" || field.type === "range")
    return field.value ? field.valueAsNumber : null;
  return field.value;
}

function write(field: HTMLInputElement, value: any) {
  if (field.type === "checkbox") field.checked = value;
  else if (field.type === "radio") field.checked = field.value === String(value);
  else if (field.value !== (value = String(value ?? ""))) field.value = value;
}

function drawRow(row: Row) {
  const { binds } = row.block;
  for (let i = 0; i < binds.length; i++) {
    const bind = binds[i]!;
    if (bind.kind === EVENT) continue;
    const node = row.nodes[i]!;
    try {
      const value = bind.get(row.scope);
      if (bind.kind === EACH) drawList(row, i, node, value);
      else if (bind.kind === IF) drawIf(row, i, node as Element, !!value);
      else if (value !== row.last[i] || !(i in row.last)) set(row, i, node, value);
    } catch (cause) {
      // One wrong value does not stop the rest of the page
      reportError(
        Object.assign(
          Error(
            process.env.NODE_ENV !== "production"
              ? `"${bind.text}" in ${show(node.nodeType === 1 ? (node as Element) : node.parentElement!)}: ${(cause as Error).message}`
              : `${bind.text}: ${cause}`
          ),
          { cause }
        )
      );
    }
  }
}

function set(row: Row, i: number, node: any, value: any) {
  const { kind, name } = row.block.binds[i]!;
  if (kind === FIELD) {
    // Never over a text that someone is typing and that is not in the data yet
    if (node !== document.activeElement || read(node) === row.last[i]) write(node, value);
  } else if (kind === TEXT) {
    if (process.env.NODE_ENV !== "production" && value === undefined)
      throw Error("it is undefined. Use null for no text");
    const text = String(value ?? "");
    const target = node.nodeType === 1 && node.firstChild?.nodeType === 3 ? node.firstChild : node;
    if (target.textContent !== text) target.textContent = text;
  } else if (node.localName.includes("-") && !/^(aria|data)-|^class$/.test(name))
    node[name.replace(/-(.)/g, (_, letter) => letter.toUpperCase())] = value;
  else if (name === "value" || name === "checked") write(node, value);
  else if (value == null || (value === false && !name.startsWith("aria-")))
    node.removeAttribute(name);
  else node.setAttribute(name, value === true && !name.startsWith("aria-") ? "" : value);
  row.last[i] = value;
}

function drawIf(row: Row, i: number, el: Element, on: boolean) {
  // [the row of this block, the comment that stands in for it]
  const own: { row: Row; away: Comment } = (row.last[i] ??= {
    row: mount(el, row.block.binds[i]!.block!, row.scope, el.isConnected),
    away: document.createComment("if"),
  });
  own.row.scope = row.scope;
  if (on) {
    drawRow(own.row);
    el.removeAttribute("hidden");
    if (own.away.parentNode) own.away.replaceWith(el);
  } else if (!own.away.parentNode) el.replaceWith(own.away);
}

const keyOf = (item: any) => item?.id ?? item;

function drawList(row: Row, i: number, end: Node, items: any[]) {
  const { block, name } = row.block.binds[i]! as Bind & { block: Block };
  const parent = end.parentNode as ParentNode &
    Node & { moveBefore?: typeof Node.prototype.insertBefore };
  const old: Row[] = row.last[i] ?? adopt(row, end, block, name, items);
  const scopeOf = (item: any) => {
    const scope = Object.create(row.scope);
    scope[name] = item;
    return scope;
  };
  const byKey = old.length
    ? new Map(old.map((row, at) => ((row.index = at), [keyOf(row.scope[name]), row])))
    : undefined;
  const next: Row[] = [];
  const seen = new Set();
  let moved = false;
  let highest = -1;
  for (const item of items) {
    const key = keyOf(item);
    if (process.env.NODE_ENV !== "production" && seen.has(key))
      throw Error(`two items have the key ${JSON.stringify(key)}`);
    if (process.env.NODE_ENV !== "production") seen.add(key);
    let one = byKey?.get(key);
    if (one) {
      if (one.scope[name] !== item) one.scope[name] = item;
      byKey!.delete(key);
      if (one.index < highest) moved = true;
      else highest = one.index;
    } else {
      one = mount(document.importNode(block.root, true), block, scopeOf(item));
      one.index = -1;
    }
    drawRow(one);
    next.push(one);
  }
  byKey?.forEach((gone) => gone.el.remove());
  const stay = moved ? longest(next) : undefined;
  const focus = document.activeElement as HTMLElement | null;
  for (let at = next.length - 1; at >= 0; at--) {
    const { el, index } = next[at]!;
    if (index < 0) parent.insertBefore(el, end);
    else if (stay && !stay.has(at))
      (parent.moveBefore ?? parent.insertBefore).call(parent, el, end);
    end = el;
  }
  // Without moveBefore() a row loses the focus on its way
  if (focus !== document.activeElement && focus?.isConnected) focus.focus();
  row.last[i] = next;
}

/** Rows that came with the HTML: they follow the template, or are alone in their parent. */
function adopt(row: Row, end: Node, block: Block, name: string, items: any[]) {
  const found: Row[] = [];
  let el =
    end.nodeType === 8 ? (end as Comment).nextElementSibling : end.parentElement!.firstElementChild;
  for (
    ;
    el && el.localName === block.root.localName && found.length < items.length;
    el = el.nextElementSibling
  ) {
    const scope = Object.create(row.scope);
    scope[name] = items[found.length];
    found.push(mount(el, block, scope, true));
  }
  if (found.length) found.at(-1)!.el.after(end);
  return found;
}

/** The places of the rows that can stay: the longest rising row of old places. */
function longest(rows: Row[]) {
  const before: number[] = [];
  const ends: number[] = [];
  rows.forEach(({ index }, at) => {
    if (index < 0) return;
    let low = 0;
    let high = ends.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (rows[ends[middle]!]!.index < index) low = middle + 1;
      else high = middle;
    }
    before[at] = ends[low - 1] ?? -1;
    ends[low] = at;
  });
  const stay = new Set<number>();
  for (let at = ends.at(-1) ?? -1; at >= 0; at = before[at]!) stay.add(at);
  return stay;
}

/** While developing: data that changed without draw() is reported, with the element that shows the old value. */
function watchForgottenDraw(page: Row) {
  let draws = -1;
  const told = new Set<string>();
  const old = (row: Row): [Bind, any, any] | undefined => {
    for (const [i, bind] of row.block.binds.entries()) {
      if (bind.kind === EVENT) continue;
      const value = bind.get(row.scope);
      const last = row.last[i];
      if (bind.kind === EACH) {
        const shown = last.map((one: Row) => keyOf(one.scope[bind.name]));
        if (
          value.length !== shown.length ||
          value.some((item: any, at: number) => keyOf(item) !== shown[at])
        )
          return [bind, `${value.length} items`, `${shown.length} items`];
        for (const one of last) if (old(one)) return old(one);
      } else if (bind.kind === IF) {
        const on = !last.away.parentNode;
        if (on !== !!value) return [bind, !!value, on];
        if (on && old(last.row)) return old(last.row);
      } else if (value !== last) return [bind, value, last];
    }
    return undefined;
  };
  setInterval(() => {
    // Only when nothing was drawn for a second, so a clock that draws by itself is fine
    if (!waits && draws === drawn)
      try {
        const [bind, value, last] = old(page) ?? [];
        if (bind && !told.has(bind.text)) {
          told.add(bind.text);
          console.error(
            `"${bind.text}" is ${JSON.stringify(value)}, but the page still shows ${JSON.stringify(last)}. ` +
              "Call draw() after a change that no @event made, for example in setInterval or for a WebSocket."
          );
        }
      } catch {
        // The next draw() reports it
      }
    draws = drawn;
  }, 1000);
}
